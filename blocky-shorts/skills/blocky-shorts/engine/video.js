// Turns the finished JPEG frames and the sound mix into video.mp4 inside the browser, using its built-in encoders
// (WebCodecs). Used when the computer has no ffmpeg. The second half is a small MP4 file writer.

const VIDEO_CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
const AUDIO_CODECS = ['mp4a.40.2', 'opus'];

async function firstSupported(Encoder, codecs, base) {
  if (!Encoder) return null;
  for (const codec of codecs) {
    const config = { ...base, codec };
    const result = await Encoder.isConfigSupported(config).catch(() => null);
    if (result && result.supported) return config;
  }
  return null;
}

/** Encodes `count` frames plus the WAV mix. Returns an MP4 Blob. */
export async function encodeVideo({ width, height, fps, count, seconds, frameUrl, audioUrl, onProgress }) {
  const videoConfig = await firstSupported(globalThis.VideoEncoder, VIDEO_CODECS, {
    width,
    height,
    framerate: fps,
    bitrate: 9_000_000,
    avc: { format: 'avc' },
  });
  if (!videoConfig) throw new Error('NO_ENCODER: this browser cannot write H.264 video');

  const audioContext = new OfflineAudioContext(2, 48000, 48000); // decodeAudioData resamples the mix to 48 kHz
  const pcm = await audioContext.decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
  const audioConfig = await firstSupported(globalThis.AudioEncoder, AUDIO_CODECS, {
    sampleRate: 48000,
    numberOfChannels: 2,
    bitrate: 192000,
  });
  if (!audioConfig) throw new Error('NO_ENCODER: this browser cannot write AAC or Opus sound');

  const video = await encodeFrames(videoConfig, { width, height, fps, count, frameUrl, onProgress });
  const audio = await encodeSound(audioConfig, pcm, Math.round(seconds * 48000));
  return writeMp4(video, audio, { width, height, fps });
}

function collector() {
  const track = { samples: [], config: null, error: null };
  track.output = (chunk, meta) => {
    if (meta && meta.decoderConfig) track.config = meta.decoderConfig;
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    track.samples.push({ data, key: chunk.type === 'key', timestamp: chunk.timestamp, duration: chunk.duration });
  };
  track.fail = (error) => (track.error = error);
  return track;
}

async function encodeFrames(config, { width, height, fps, count, frameUrl, onProgress }) {
  const track = collector();
  const encoder = new VideoEncoder({ output: track.output, error: track.fail });
  encoder.configure(config);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { alpha: false });
  context.imageSmoothingQuality = 'high';
  for (let i = 0; i < count; i++) {
    const response = await fetch(frameUrl(i));
    if (!response.ok) throw new Error(`frame ${i} is missing`);
    const image = await createImageBitmap(await response.blob());
    context.drawImage(image, 0, 0, width, height);
    image.close();
    const start = Math.round((i * 1e6) / fps);
    const frame = new VideoFrame(canvas, { timestamp: start, duration: Math.round(((i + 1) * 1e6) / fps) - start });
    encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    while (encoder.encodeQueueSize > 6 && !track.error) await new Promise((r) => setTimeout(r, 4));
    if (track.error) throw track.error;
    if (i % 60 === 0) await onProgress(i);
  }
  await encoder.flush();
  encoder.close();
  if (track.error) throw track.error;
  if (track.samples.length !== count) throw new Error(`encoder returned ${track.samples.length} of ${count} frames`);
  for (let i = 1; i < count; i++)
    if (track.samples[i].timestamp <= track.samples[i - 1].timestamp) throw new Error('encoder reordered the frames');
  return track;
}

async function encodeSound(config, pcm, length) {
  const track = collector();
  const encoder = new AudioEncoder({ output: track.output, error: track.fail });
  encoder.configure(config);
  const size = 4800;
  for (let at = 0; at < length; at += size) {
    const n = Math.min(size, length - at);
    const data = new Float32Array(n * 2);
    for (let c = 0; c < 2; c++) data.set(pcm.getChannelData(c).subarray(at, at + n), c * n);
    const timestamp = Math.round((at * 1e6) / 48000);
    const block = new AudioData({
      format: 'f32-planar',
      sampleRate: 48000,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp,
      data,
    });
    encoder.encode(block);
    block.close();
  }
  await encoder.flush();
  encoder.close();
  if (track.error) throw track.error;
  track.opus = config.codec === 'opus';
  track.frameSize = track.opus ? 960 : 1024;
  track.length = length;
  return track;
}

// ---------- MP4 writer ----------
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const u16 = (...values) => values.flatMap((v) => [(v >> 8) & 255, v & 255]);
const u32 = (...values) => values.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const zeros = (n) => new Array(n).fill(0);

function join(parts) {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function box(type, ...parts) {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
}

const fullBox = (type, version, flags, ...parts) => box(type, [version], u32(flags).slice(1), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const bytesOf = (source) =>
  ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source);

function videoEntry(track, width, height) {
  const space = track.config.colorSpace || {};
  const primaries = { bt709: 1, bt470bg: 5, smpte170m: 6 }[space.primaries] || 1;
  const transfer = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[space.transfer] || 1;
  const matrix = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }[space.matrix] ?? 1;
  return box(
    'avc1',
    zeros(6),
    u16(1),
    zeros(16),
    u16(width, height),
    u32(0x480000, 0x480000, 0),
    u16(1),
    zeros(32),
    u16(24, 0xffff),
    box('avcC', bytesOf(track.config.description)),
    box('colr', text('nclx'), u16(primaries, transfer, matrix), [space.fullRange ? 128 : 0]),
  );
}

function audioEntry(track) {
  const head = [...zeros(6), ...u16(1), ...zeros(8), ...u16(2, 16, 0, 0), ...u32(48000 * 65536)];
  if (track.opus) {
    const header = track.config.description ? bytesOf(track.config.description) : null; // "OpusHead", little endian
    const skip = header ? header[10] | (header[11] << 8) : 312;
    track.skip = skip;
    return box('Opus', head, box('dOps', [0, 2], u16(skip), u32(48000), u16(0), [0]));
  }
  // AAC encoders put a short silence first; tell players to skip it (Apple's encoder adds 2112 samples, most others 1024)
  track.skip = /Mac/.test(navigator.userAgent) ? 2112 : 1024;
  const info = bytesOf(track.config.description);
  const descriptor = (tag, ...parts) => {
    const body = join(parts);
    return join([[tag, body.length], body]);
  };
  const decoder = descriptor(4, [0x40, 0x15, 0, 0, 0], u32(192000, 192000), descriptor(5, info));
  return box('mp4a', head, fullBox('esds', 0, 0, descriptor(3, u16(2), [0], decoder, descriptor(6, [2]))));
}

function trackBox(track, id, { timescale, duration, movieDuration, width, height, entry, handler, header, offsets, perChunk }) {
  const samples = track.samples;
  const runs = [];
  for (const s of samples) {
    const last = runs[runs.length - 1];
    if (last && last[1] === s.ticks) last[0]++;
    else runs.push([1, s.ticks]);
  }
  const chunkRuns = [];
  perChunk.forEach((n, i) => {
    if (!i || perChunk[i - 1] !== n) chunkRuns.push([i + 1, n, 1]);
  });
  const table = [
    fullBox('stsd', 0, 0, u32(1), entry),
    fullBox('stts', 0, 0, u32(runs.length), u32(...runs.flat())),
    fullBox('stsc', 0, 0, u32(chunkRuns.length), u32(...chunkRuns.flat())),
    fullBox('stsz', 0, 0, u32(0, samples.length), join(samples.map((s) => u32(s.data.length)))),
    fullBox('stco', 0, 0, u32(offsets.length), u32(...offsets)),
  ];
  if (width) {
    const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
    table.push(fullBox('stss', 0, 0, u32(keys.length), u32(...keys)));
  }
  return box(
    'trak',
    fullBox(
      'tkhd',
      0,
      3,
      u32(0, 0, id, 0, movieDuration, 0, 0),
      u16(0, 0, width ? 0 : 0x100, 0),
      MATRIX,
      u32((width || 0) * 65536, (height || 0) * 65536),
    ),
    box('edts', fullBox('elst', 0, 0, u32(1, movieDuration, track.skip || 0, 0x10000))),
    box(
      'mdia',
      fullBox('mdhd', 0, 0, u32(0, 0, timescale, duration), u16(0x55c4, 0)),
      fullBox('hdlr', 0, 0, u32(0), text(handler), zeros(12), text('media\0')),
      box('minf', header, box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1))), box('stbl', ...table)),
    ),
  );
}

function writeMp4(video, audio, { width, height, fps }) {
  const videoScale = fps * 1000;
  for (const s of video.samples) s.ticks = 1000;
  for (const s of audio.samples) s.ticks = audio.frameSize;
  const videoSample = videoEntry(video, width, height);
  const audioSample = audioEntry(audio); // also sets audio.skip

  // one second of video, then one second of sound, and so on, so players can stream the file
  const chunks = [];
  const seconds = Math.ceil(video.samples.length / fps) + 1;
  const audioRate = 48000 / audio.frameSize;
  for (let s = 0; s < seconds; s++) {
    const last = s === seconds - 1;
    chunks.push([video, video.samples.slice(s * fps, (s + 1) * fps)]);
    chunks.push([audio, audio.samples.slice(Math.round(s * audioRate), last ? undefined : Math.round((s + 1) * audioRate))]);
  }
  const used = chunks.filter(([, samples]) => samples.length);
  const movieDuration = Math.round((video.samples.length / fps) * 1000);

  const build = (start) => {
    const offsets = new Map([
      [video, []],
      [audio, []],
    ]);
    const perChunk = new Map([
      [video, []],
      [audio, []],
    ]);
    let at = start;
    for (const [track, samples] of used) {
      offsets.get(track).push(at);
      perChunk.get(track).push(samples.length);
      for (const s of samples) at += s.data.length;
    }
    return box(
      'moov',
      fullBox('mvhd', 0, 0, u32(0, 0, 1000, movieDuration, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(3)),
      trackBox(video, 1, {
        timescale: videoScale,
        duration: video.samples.length * 1000,
        movieDuration,
        width,
        height,
        entry: videoSample,
        handler: 'vide',
        header: fullBox('vmhd', 0, 1, zeros(8)),
        offsets: offsets.get(video),
        perChunk: perChunk.get(video),
      }),
      trackBox(audio, 2, {
        timescale: 48000,
        duration: audio.samples.length * audio.frameSize,
        movieDuration,
        entry: audioSample,
        handler: 'soun',
        header: fullBox('smhd', 0, 0, zeros(4)),
        offsets: offsets.get(audio),
        perChunk: perChunk.get(audio),
      }),
    );
  };
  const type = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
  const headerSize = type.length + build(0).length + 8; // the size does not depend on the offsets
  const bodySize = used.reduce((sum, [, samples]) => sum + samples.reduce((n, s) => n + s.data.length, 0), 0);
  return new Blob(
    [
      type,
      build(headerSize),
      new Uint8Array([...u32(bodySize + 8), ...text('mdat')]),
      ...used.flatMap(([, samples]) => samples.map((s) => s.data)),
    ],
    {
      type: 'video/mp4',
    },
  );
}
