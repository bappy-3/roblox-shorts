#!/usr/bin/env python3
"""Turns story.json into a 3D story video, vertical (shorts) or horizontal (normal).

  make.py story.json            check the story and write sheet.jpg (one frame per camera angle)
  make.py story.json --render   render video.mp4 and cover.jpg (safe to run again: it resumes)

Needs Python 3.9+ and Chrome, Edge, Brave or Chromium. It installs nothing and contacts no outside service:
headless Chrome draws the frames and sends them to a small web server that listens on this computer only.
"""
import argparse
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__))
ENGINE = os.path.realpath(os.path.join(HERE, '..', 'engine'))

BEATS = ['hook', 'hero', 'problem', 'suspense', 'twist', 'end']
STARTS = dict(zip(BEATS, (0, 0.04, 0.16, 0.40, 0.70, 0.90)))  # where each beat should begin, as a share of the film
PAD = {'hook': 0.12, 'hero': 0.16, 'problem': 0.16, 'suspense': 0.26, 'twist': 0.3, 'end': 0.3}
MIME = {'html': 'text/html', 'js': 'text/javascript', 'wav': 'audio/wav', 'woff2': 'font/woff2', 'jpg': 'image/jpeg'}


# ---------- programs on this computer ----------
def find_ffmpeg():
    """An ffmpeg that is already installed, or None. Without it, Chrome writes the MP4."""
    if shutil.which('ffmpeg'):
        return 'ffmpeg'
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def find_chrome():
    home = os.path.expanduser('~')
    patterns = [os.environ.get('CHROME_PATH', '')]
    patterns += [
        f'{root}/Applications/{app}.app/Contents/MacOS/{app}'
        for app in ('Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium') for root in ('', home)
    ]
    for root in (os.environ.get('PLAYWRIGHT_BROWSERS_PATH', ''), '/opt/pw-browsers', home + '/.cache/ms-playwright',
                 home + '/Library/Caches/ms-playwright', home + '/AppData/Local/ms-playwright'):
        if root:
            patterns += [
                root + '/chromium-*/chrome-linux*/chrome',
                root + '/chromium-*/chrome-mac*/*.app/Contents/MacOS/*',
                root + '/chromium-*/chrome-win*/chrome.exe',
                root + '/chromium_headless_shell-*/*/*headless*shell*',
            ]
    patterns += [
        'C:/Program Files*/Google/Chrome/Application/chrome.exe',
        'C:/Program Files*/Microsoft/Edge/Application/msedge.exe',
    ]
    for pattern in filter(None, patterns):
        for path in sorted(glob.glob(pattern), reverse=True):
            if os.path.isfile(path) and os.access(path, os.X_OK):
                return path
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'microsoft-edge'):
        if shutil.which(name):
            return shutil.which(name)
    sys.exit('Chrome was not found. Ask the user to install Google Chrome, or set CHROME_PATH to a Chromium program.')


# ---------- timing ----------
def read_lines(story):
    """Every caption line in order, with who says it and which shot it belongs to."""
    cast, lines, shots = story.get('cast', {}), [], story['shots']
    for number, shot in enumerate(shots, 1):
        if shot.get('b') not in BEATS:
            shot['b'] = shots[number - 2]['b'] if number > 1 else 'hook'
        said = shot.get('say') or []
        for part in [said] if isinstance(said, str) else said:
            match = re.match(r'^([\w#]+):\s+(.*)$', part, re.S)
            who, text = 'narrator', part
            if match and (match[1] in cast or match[1] == 'narrator'):
                who, text = match[1], match[2]
            lines.append({'shot': number, 'who': who, 'text': re.sub(r'\s*[—–]\s*', ', ', text).strip()})
    return lines


def pace(line, speed):
    """How long each word stays on screen, at a comfortable reading speed. Sets line['words'] and line['d']."""
    at, words = 0.0, []
    for word in line['text'].replace('*', '').split():
        end = at + (0.11 + 0.045 * len(word)) / speed
        words.append([word, at, end])
        at = end + (0.22 if word[-1] in '.!?,' else 0.02)
    line['words'], line['d'] = words, at


def plan(story, warnings):
    """Times the shots so the film lasts exactly story['length'] seconds."""
    length = float(story.get('length', 50))
    if not 8 <= length <= 300:
        sys.exit('length must be 8-300 seconds')
    lines, shots = read_lines(story), story['shots']
    in_shot = {i: [l for l in lines if l['shot'] == i] for i in range(1, len(shots) + 1)}

    def spoken():
        return sum(l['d'] for l in lines)

    def silence(number, shot):
        """Seconds without new words that this shot wants: pauses, or a hold set with "t"."""
        mine = in_shot[number]
        pauses = PAD[shot['b']] * 2 + 0.1 * max(0, len(mine) - 1)
        return max(pauses, float(shot.get('t', 0)) - sum(l['d'] for l in mine))

    def rest():
        return sum(silence(i, s) for i, s in enumerate(shots, 1))

    for line in lines:
        pace(line, 1.0)
    speed = spoken() / max(1, length - rest() * 0.75)
    speed = min(1.22, max(0.92, speed)) if lines and (speed > 1.0 or speed < 0.97) else 1.0
    for line in lines:
        pace(line, speed)

    text_time, rest_time = spoken(), rest()
    stretch = (length - text_time) / max(0.1, rest_time)
    count = sum(len(l['text'].split()) for l in lines)
    ideal = int(count * (length - rest_time) / max(0.1, text_time * speed / 1.06)) if lines else 0
    if stretch < 0.45:
        warnings.append(f'TOO LONG for {length:g}s: {count} words. Cut to about {ideal} words.')
        stretch = 0.45
    if stretch > 2.2 and lines:
        warnings.append(f'TOO SHORT for {length:g}s: {count} words, {length - text_time:.0f}s without text. '
                        f'Grow to about {ideal} words or add shots with "t".')

    start, timed = 0.0, []
    for number, shot in enumerate(shots, 1):
        mine = in_shot[number]
        gap = 0.1 * stretch
        gaps = gap * max(0, len(mine) - 1)
        pad = silence(number, shot) * stretch - gaps
        at, words = start + (pad * 0.3 if mine else 0), []
        for line in mine:
            words += caption_words(line, at)
            at += line['d'] + gap
        duration = sum(l['d'] for l in mine) + gaps + pad
        timed.append({**shot, 'i': number, 't0': start, 'd': duration, 'words': words})
        start += duration
    if stretch > 0.45:  # rounding: keep the promised length
        timed[-1]['d'] += length - start
        start = length
    return timed, start, count, speed


def caption_words(line, at):
    """[word, start, end, who, highlighted] for each word. *stars* mark the highlighted ones."""
    out, on = [], False
    for (_, begin, end), raw in zip(line['words'], line['text'].split()):
        if raw.startswith('*'):
            on = True
        out.append([raw, at + begin, at + end, line['who'], on])
        opened_only = raw.count('*') == 1 and raw.startswith('*')
        if re.search(r'\*\W*$', raw.lstrip('*') if opened_only else raw):
            on = False
    return out


def review(shots, total, warnings):
    """Compares the film with the story formula and prints the beat table."""
    order = [s['b'] for s in shots]
    changes = [b for i, b in enumerate(order) if i == 0 or order[i - 1] != b]
    warnings += [f'missing beat "{b}"' for b in BEATS if b not in order]
    if changes != [b for b in BEATS if b in order] and total <= 75:
        warnings.append('beats out of order: ' + ' > '.join(changes))
    print(f'{"beat":9}{"target":>13}{"actual":>13}')
    for index, beat in enumerate(BEATS):
        mine = [s for s in shots if s['b'] == beat]
        if not mine:
            continue
        target = STARTS[beat] * total
        target_end = (STARTS[BEATS[index + 1]] if index < 5 else 1) * total
        begin, end = mine[0]['t0'], mine[-1]['t0'] + mine[-1]['d']
        print(f'{beat:9}{target:6.1f}-{target_end:4.1f}s{begin:8.1f}-{end:4.1f}s')
        if index and abs(begin - target) > max(1.6, total * 0.09):
            warnings.append(f'"{beat}" starts at {begin:.1f}s, should be near {target:.1f}s: move words/shots between beats')
    hook = [s for s in shots if s['b'] == 'hook']
    if hook and hook[-1]['t0'] + hook[-1]['d'] > max(4.2, 0.09 * total):
        warnings.append('hook is too slow: one line, about 6-9 words')
    for shot in shots:
        cuts = len(str(shot.get('cam', '')).split('|'))
        if shot['d'] / cuts > 3.6:
            warnings.append(f"shot {shot['i']}: {shot['d'] / cuts:.1f}s without a cut; split \"cam\" with | or split the shot")
    cameras = [str(s.get('cam', '')) for s in shots]
    for i in range(1, len(cameras)):
        if cameras[i] == cameras[i - 1]:
            warnings.append(f'shots {i} and {i + 1} use the same camera')
    if not any('*' in str(s.get('say', '')) for s in shots):
        warnings.append('no *highlighted* caption words')


# ---------- local server that Chrome talks to ----------
class Studio:
    """Serves the engine to headless Chrome on 127.0.0.1 and saves the pictures and sound that it sends back."""

    def __init__(self, film, work, out):
        self.film, self.work, self.out = film, work, out
        self.done, self.warnings, self.failure = set(), [], None
        self.frames, self.beats, self.todo = 0, 0, {}
        self.http = ThreadingHTTPServer(('127.0.0.1', 0), self.handler())
        self.http.daemon_threads = True
        self.port = self.http.server_address[1]
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def handler(studio):
        class Handler(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *args):
                pass

            def answer(self, body=b'', kind='text/plain', code=200):
                self.send_response(code)
                self.send_header('Content-Type', kind)
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                path, _, query = self.path.partition('?')
                if path == '/film.json':
                    return self.answer(json.dumps(studio.film).encode(), 'application/json')
                if path == '/todo':
                    return self.answer(json.dumps(studio.todo.get(query, [])).encode(), 'application/json')
                root = ENGINE
                if path.startswith('/work/'):
                    root, path = os.path.realpath(studio.work), path[len('/work'):]
                file = os.path.realpath(os.path.join(root, unquote(path).lstrip('/')))
                if not file.startswith(root + os.sep) or not os.path.isfile(file):
                    return self.answer(code=404)
                with open(file, 'rb') as f:
                    self.answer(f.read(), MIME.get(file.rsplit('.', 1)[-1], 'application/octet-stream'))

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
                path, _, query = self.path.partition('?')
                studio.beats += 1
                if path == '/warn':
                    studio.warnings.append(body.decode())
                elif path == '/fail':
                    studio.failure = body.decode()
                elif path == '/done':
                    studio.done.add(query)
                else:
                    studio.save(path, query, body)
                self.answer()

        return Handler

    def save(self, path, query, body):
        if path == '/frame':
            file = os.path.join(self.work, 'f', '%06d.jpg' % int(query))
        elif path == '/audio':
            file = os.path.join(self.work, 'mix.wav')
        elif path == '/video':
            file = os.path.join(self.out, 'video.mp4')
        elif path == '/sheet':
            file = os.path.join(self.out, 'sheet%s.jpg' % ('' if query == '0' else int(query)))
        elif path == '/still':
            file = os.path.join(self.out, 'still_%s.jpg' % float(query))
        else:
            return
        with open(file + '.part', 'wb') as f:
            f.write(body)
        os.replace(file + '.part', file)
        self.frames += path == '/frame'

    def open(self, chrome, query, name, soft):
        """Starts one headless Chrome with its own throwaway profile."""
        args = [
            chrome, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
            '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-dev-shm-usage',
            '--hide-scrollbars', '--window-size=400,700', '--ignore-gpu-blocklist',
            '--user-data-dir=' + os.path.join(self.work, 'chrome-' + name),
        ]
        if 'headless' not in os.path.basename(chrome).lower():
            args.append('--headless=new')
        if soft:
            args += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-accelerated-2d-canvas']
        else:
            args.append('--enable-gpu')
        if hasattr(os, 'geteuid') and os.geteuid() == 0:
            args.append('--no-sandbox')  # Chrome refuses to start as root in containers without this; it only opens our page
        args.append(f'http://127.0.0.1:{self.port}/index.html?{query}' + ('&soft' if soft else ''))
        return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def wait(self, names, processes, limit, tick=None):
        """True when every page in `names` reports it is done; False on a time limit or a stall."""
        begin = last = time.time()
        beats = -1
        while not names <= self.done:
            time.sleep(0.1)
            if self.failure:
                return False
            if self.beats != beats:
                beats, last = self.beats, time.time()
            if tick:
                tick()
            if time.time() - begin > limit or time.time() - last > 240:
                return False
            if all(p.poll() is not None for p in processes):
                time.sleep(0.3)
                return names <= self.done
        return True

    def check(self):
        """Stops with a clear message if the page failed. Without a graphics chip, starts again on the CPU."""
        if not self.failure:
            return
        if 'WebGL context' in self.failure and '--soft' not in sys.argv:
            print('No GPU available, switching to CPU rendering', flush=True)
            sys.exit(subprocess.run([sys.executable, *sys.argv, '--soft']).returncode)
        sys.exit('Engine error: ' + self.failure)


def stop(processes):
    for p in processes:
        if p.poll() is None:
            p.terminate()
    for p in processes:
        try:
            p.wait(5)
        except subprocess.TimeoutExpired:
            p.kill()


# ---------- commands ----------
def preview(story, film, out, work, chrome, soft, stills, warnings):
    wide = film['W'] > film['H']
    if not stills:
        film.update(W=768 if wide else 432, H=432 if wide else 768)
    studio = Studio(film, work, out)
    mode = 'stills' if stills else 'sheet'
    processes = [studio.open(chrome, f'mode={mode}' + (f'&t={stills}' if stills else ''), 'preview', soft)]
    ok = studio.wait({mode}, processes, 500)
    stop(processes)
    studio.check()
    if not ok:
        sys.exit('Preview did not finish; run again with --soft')
    problems = list(dict.fromkeys(warnings + studio.warnings))
    for problem in problems:
        print('FIX:', problem)
    print(f'{"" if problems else "Checks passed. "}{mode.capitalize()}: {out}')


def draw(film, work, out, chrome, soft, workers, budget, begin):
    """Renders the missing frames and the sound mix. Exits with code 3 when the time budget runs out."""
    frames, mix, total = os.path.join(work, 'f'), os.path.join(work, 'mix.wav'), film['count']
    todo = [i for i in range(total) if not os.path.exists(f'{frames}/{i:06d}.jpg')]
    studio, processes, names = Studio(film, work, out), [], set()
    print(f'Rendering {film["W"]}x{film["H"]} @ {film["fps"]}fps: {len(todo)} of {total} frames, '
          f'{workers} workers, {"CPU" if soft else "GPU"}', flush=True)

    if not os.path.exists(mix):
        sound = [studio.open(chrome, 'mode=audio', 'audio', soft)]
        if soft:  # on the CPU the mix would compete with the frames, so do it first
            ok = studio.wait({'audio'}, sound, 400)
            stop(sound)
            studio.check()
            if not ok:
                sys.exit('Sound mix did not finish')
        else:
            processes += sound
            names.add('audio')

    size = 12  # neighbouring frames share scenery, so hand them out in small runs
    blocks = [todo[i:i + size] for i in range(0, len(todo), size)]
    share = -(-len(blocks) // workers)
    for w in range(workers):
        mine = [i for block in blocks[w * share:(w + 1) * share] for i in block]
        if mine:
            studio.todo[str(w)] = mine
            processes.append(studio.open(chrome, f'mode=render&w={w}', f'w{w}', soft))
            names.add(str(w))

    state = {'said': time.time(), 'first': None}

    def tick():
        if studio.frames and not state['first']:
            state['first'] = time.time()
        if state['first'] and time.time() - state['said'] > 15:
            state['said'] = time.time()
            rate = studio.frames / (time.time() - state['first'] + 0.1)
            print(f'  {total - len(todo) + studio.frames}/{total} frames, '
                  f'about {(len(todo) - studio.frames) / max(rate, 0.01):.0f}s left', flush=True)

    ok = studio.wait(names, processes, max(20, budget - (time.time() - begin)), tick) if names else True
    stop(processes)
    studio.check()
    if not ok:
        have = len(glob.glob(frames + '/*.jpg'))
        print(f'PAUSED at {have}/{total} frames. Run the same command again to continue.')
        sys.exit(3)


def encode(film, work, out, chrome, soft):
    """Joins frames and sound into video.mp4, with ffmpeg if there is one, otherwise with Chrome."""
    ffmpeg, target = find_ffmpeg(), os.path.join(out, 'video.mp4')
    if ffmpeg:
        look = (f'scale={film["OW"]}:{film["OH"]}:flags=lanczos:in_range=pc:out_range=tv:'
                'in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p')
        result = subprocess.run([
            ffmpeg, '-y', '-v', 'error', '-framerate', str(film['fps']), '-i', work + '/f/%06d.jpg', '-i', work + '/mix.wav',
            '-vf', look, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
            '-t', f'{film["total"]:.3f}', '-movflags', '+faststart', target,
        ], capture_output=True, text=True)
        if result.returncode == 0:
            return 'ffmpeg'
        print('ffmpeg failed, using Chrome instead: ' + result.stderr[-300:], flush=True)
    print('Writing the MP4 ...', flush=True)
    studio = Studio(film, work, out)
    processes = [studio.open(chrome, 'mode=encode', 'encode', soft)]
    ok = studio.wait({'encode'}, processes, 1800)
    stop(processes)
    if studio.failure and 'NO_ENCODER' in studio.failure:
        sys.exit('This browser cannot write MP4 files and ffmpeg was not found. The frames are kept: ask the user to install '
                 'Google Chrome or ffmpeg, then run the same command again.')
    studio.check()
    if not ok:
        sys.exit('Writing the MP4 did not finish. Run the same command again.')
    return 'Chrome'


def render(story, film, out, work, chrome, soft, workers, budget, begin):
    sources = b''
    for path in sorted(glob.glob(ENGINE + '/*.js')):
        with open(path, 'rb') as f:
            sources += f.read()
    signature = hashlib.md5(json.dumps(film, sort_keys=True).encode() + sources).hexdigest()
    mark, frames, mix = os.path.join(work, 'signature'), os.path.join(work, 'f'), os.path.join(work, 'mix.wav')
    old = ''
    if os.path.exists(mark):
        with open(mark) as f:
            old = f.read()
    if old != signature:  # the story changed: drop the old frames
        shutil.rmtree(frames)
        os.makedirs(frames)
        if os.path.exists(mix):
            os.remove(mix)
        with open(mark, 'w') as f:
            f.write(signature)

    draw(film, work, out, chrome, soft, workers, budget, begin)
    writer = encode(film, work, out, chrome, soft)

    shots, fps = film['shots'], film['fps']
    cover = next((s for s in shots if s['i'] == story.get('cover')), None)
    cover = cover or next((s for s in shots if s['b'] == 'twist'), shots[0])
    index = min(film['count'] - 1, int((cover['t0'] + cover['d'] * 0.6) * fps))
    shutil.copy(f'{frames}/{index:06d}.jpg', os.path.join(out, 'cover.jpg'))
    if story.get('post'):
        with open(os.path.join(out, 'post.txt'), 'w', encoding='utf-8') as f:
            f.write(story['post'])
    shutil.rmtree(work, ignore_errors=True)
    video = os.path.join(out, 'video.mp4')
    print(f'DONE {video}  {film["total"]:.1f}s {film["OW"]}x{film["OH"]}, {os.path.getsize(video) / 1e6:.1f} MB, '
          f'written by {writer}, took {time.time() - begin:.0f}s')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('story')
    parser.add_argument('--render', action='store_true', help='make the video')
    parser.add_argument('--out', help='output folder')
    parser.add_argument('--size', type=int, choices=(720, 1080), help='drawing size; the video is always 1080')
    parser.add_argument('--fps', type=int)
    parser.add_argument('--workers', type=int)
    parser.add_argument('--soft', action='store_true', help='draw with the CPU')
    parser.add_argument('--budget', type=float, default=1e9, help='pause after this many seconds; run again to resume')
    parser.add_argument('--stills', help='comma separated seconds to save as full-size pictures')
    options = parser.parse_args()
    begin = time.time()
    try:
        with open(options.story, encoding='utf-8') as f:
            story = json.load(f)
    except json.JSONDecodeError as error:
        sys.exit(f'{options.story} is not valid JSON: {error}')
    if not story.get('shots'):
        sys.exit('story needs "shots"')
    shape = str(story.get('format', 'shorts')).lower()
    if shape not in ('shorts', 'normal'):
        sys.exit('"format" must be "shorts" (9:16) or "normal" (16:9)')

    out = os.path.abspath(options.out or os.path.splitext(options.story)[0] + '_video')
    work = os.path.join(out, '.work')
    os.makedirs(os.path.join(work, 'f'), exist_ok=True)
    no_gpu = sys.platform.startswith('linux') and not glob.glob('/dev/dri/render*') and not shutil.which('nvidia-smi')
    soft = options.soft or no_gpu
    size, fps = options.size or (720 if soft else 1080), options.fps or (24 if soft else 30)
    workers = options.workers or max(1, min(4, (os.cpu_count() or 2) // (4 if soft else 2)))
    wide = shape == 'normal'

    warnings = []
    shots, total, words, speed = plan(story, warnings)
    long_side = size * 16 // 9
    film = {
        'story': {k: v for k, v in story.items() if k != 'shots'}, 'shots': shots, 'total': total, 'fps': fps,
        'count': round(total * fps), 'W': long_side if wide else size, 'H': size if wide else long_side,
        'OW': 1920 if wide else 1080, 'OH': 1080 if wide else 1920,
    }
    chrome = find_chrome()
    if options.render:
        render(story, film, out, work, chrome, soft, workers, options.budget, begin)
        return
    print(f'{story.get("title", "untitled")}: {total:.1f}s, {shape}, {len(shots)} shots, {words} words, '
          f'reading speed {speed:.2f}')
    review(shots, total, warnings)
    preview(story, film, out, work, chrome, soft, options.stills, warnings)


if __name__ == '__main__':
    main()
