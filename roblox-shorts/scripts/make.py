#!/usr/bin/env python3
"""story.json -> 3D story video, vertical (shorts) or horizontal (normal).
  make.py story.json            check the story + sheet.jpg (one frame per camera angle)
  make.py story.json --render   render video.mp4 + cover.jpg (safe to re-run: resumes)
Options: --out DIR  --size 720|1080  --fps N  --workers N  --soft (force CPU rendering)  --budget SECONDS (stop, resume on next run)"""
import argparse, glob, hashlib, json, os, platform, re, shutil, subprocess, sys, threading, time, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__)); ENGINE = os.path.join(HERE, '..', 'engine')
CACHE = os.path.join(os.path.expanduser('~'), '.cache', 'roblox-shorts')


def bootstrap():
    """numpy + onnxruntime (voice) and an ffmpeg: use what exists, else a private venv."""
    need = []
    try: import numpy  # noqa
    except ImportError: need.append('numpy')
    try: import onnxruntime  # noqa
    except ImportError: need.append('onnxruntime')
    if not shutil.which('ffmpeg'):
        try: import imageio_ffmpeg  # noqa
        except ImportError: need.append('imageio-ffmpeg')
    if not need: return
    if os.environ.get('RS_BOOT'): sys.exit('Setup failed, missing: ' + ', '.join(need))
    need = ['numpy', 'onnxruntime', 'imageio-ffmpeg']  # the venv may not see what this interpreter has
    venv = os.path.join(CACHE, 'venv'); py = os.path.join(venv, 'Scripts' if os.name == 'nt' else 'bin', 'python')
    if not os.path.exists(py): subprocess.run([sys.executable, '-m', 'venv', '--system-site-packages', venv], check=True)
    have = subprocess.run([py, '-c', 'import numpy, onnxruntime, imageio_ffmpeg'], capture_output=True).returncode == 0
    if not have: print('Setting up (first run only) ...', flush=True)
    r = subprocess.run([py, '-c', ''] if have else [py, '-m', 'pip', 'install', '-q', '--disable-pip-version-check', *need], capture_output=True, text=True)
    if r.returncode and shutil.which('ffmpeg'): print('WARNING: could not install the voice engine (no PyPI access). Continuing WITHOUT narration: captions, music and effects only.', flush=True); os.environ['RS_MUTE'] = '1'; return
    if r.returncode: sys.exit('pip could not install ' + ' '.join(need) + ' (is network access to PyPI enabled?)\n' + r.stderr[-600:])
    sys.exit(subprocess.run([py, *sys.argv], env={**os.environ, 'RS_BOOT': '1'}).returncode)


def ffmpeg():
    if shutil.which('ffmpeg'): return 'ffmpeg'
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def chrome():
    h = os.path.expanduser('~'); pats = [os.environ.get('CHROME_PATH', '')]
    for root in (os.environ.get('PLAYWRIGHT_BROWSERS_PATH', ''), '/opt/pw-browsers', h + '/.cache/ms-playwright', h + '/Library/Caches/ms-playwright', h + '/AppData/Local/ms-playwright'):
        if root: pats += [root + p for p in ('/chromium-*/chrome-linux*/chrome', '/chromium-*/chrome-mac*/*.app/Contents/MacOS/*', '/chromium-*/chrome-win*/chrome.exe', '/chromium_headless_shell-*/*/*headless*shell*')]
    mac = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    pats = pats[:1] + mac + pats[1:] + ['C:/Program Files*/Google/Chrome/Application/chrome.exe', 'C:/Program Files*/Microsoft/Edge/Application/msedge.exe']
    for p in pats:
        for f in sorted(glob.glob(p), reverse=True) if p else []:
            if os.path.isfile(f) and os.access(f, os.X_OK): return f
    for n in ('google-chrome', 'chromium', 'chromium-browser', 'chrome'):
        if shutil.which(n): return shutil.which(n)
    print('No Chrome found: installing Chromium ...', flush=True)
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'playwright'], check=False); subprocess.run([sys.executable, '-m', 'playwright', 'install', 'chromium'], check=False)
    for p in pats:
        for f in glob.glob(p) if p else []:
            if os.path.isfile(f): return f
    sys.exit('Need Google Chrome or Chromium. Install one, or set CHROME_PATH.')


BEATS = ['hook', 'hero', 'problem', 'suspense', 'twist', 'end']
SHARE = dict(zip(BEATS, (0, .04, .16, .40, .70, .90)))  # the 0-2-8-20-35-45-50 formula as fractions
PAD = {'hook': .12, 'hero': .16, 'problem': .16, 'suspense': .26, 'twist': .3, 'end': .3}


def plan(st, work, warns):
    """voice every line, then time the shots so the film lasts exactly st['length'] seconds"""
    mute = bool(os.environ.get('RS_MUTE')); SR, ROLES = 24000, None
    if not mute: import numpy as np; from voice import Voice, ROLES
    V, cast, lines = None, st.get('cast', {}), []; T = float(st.get('length', 50))
    if not 8 <= T <= 300: sys.exit('length must be 8-300 seconds')
    for i, s in enumerate(st['shots'], 1):
        if s.get('b') not in BEATS: s['b'] = st['shots'][i - 2].get('b', 'hook') if i > 1 else 'hook'
        for part in ([s['say']] if isinstance(s.get('say'), str) else s.get('say') or []):
            m = re.match(r'^([\w#]+):\s+(.*)$', part, re.S); who, text = (m[1], m[2]) if m and (m[1] in cast or m[1] == 'narrator') else ('narrator', part)
            kind = cast.get(who, '').split(' ')[0].split(':')[0]; mv = re.search(r'voice:(\w+)', cast.get(who, ''))
            role = mv[1] if mv else st.get('voice', 'narrator') if who == 'narrator' else {'pet': 'tiny', 'doll': 'girl', 'zombie': 'monster'}.get(kind, kind)
            if ROLES and role not in ROLES: warns.append(f'unknown voice "{role}" (use {" ".join(ROLES)})'); role = 'narrator'
            text = re.sub(r'\s*[—–]\s*', ', ', text).strip()
            lines.append(dict(shot=i, who=who, role=role, text=text))
    def speak(l, sp):
        nonlocal V
        key = hashlib.md5(f"{l['text']}|{l['role']}|{sp:.3f}|{st.get('pron')}|{mute}|{(ROLES or {}).get(l['role'])}".encode()).hexdigest()[:14]; f = os.path.join(work, 'v', key)
        if mute and not os.path.exists(f + '.json'):
            c, w = 0.0, []
            for x in l['text'].replace('*', '').split(): e = c + (.11 + .045 * len(x)) / sp; w.append([x, c, e]); c = e + (.22 if x[-1] in '.!?,' else .02)
            with wave.open(f + '.wav', 'wb') as o: o.setparams((1, 2, SR, 0, 'NONE', '')); o.writeframes(bytes(2 * int(c * SR)))
            json.dump([c, w], open(f + '.json', 'w'))
        if not os.path.exists(f + '.json'):
            V = V or Voice(st.get('pron')); a, w = V.say(l['text'].replace('*', ''), l['role'], sp)
            with wave.open(f + '.wav', 'wb') as o: o.setparams((1, 2, SR, 0, 'NONE', '')); o.writeframes((a * 32767).astype('<i2').tobytes())
            json.dump([len(a) / SR, [[x, float(p), float(q)] for x, p, q in w]], open(f + '.json', 'w'))
        l['d'], l['w'] = json.load(open(f + '.json')); l['file'] = f'v/{key}.wav'
    os.makedirs(os.path.join(work, 'v'), exist_ok=True)
    def total(): return sum(l['d'] for l in lines)
    def rest(): # silence the story wants: pads, plus holds ("t" = minimum seconds of a shot)
        return sum(max(PAD[s['b']] * 2 + .1 * max(0, sum(l['shot'] == i for l in lines) - 1), float(s.get('t', 0)) - sum(l['d'] for l in lines if l['shot'] == i)) for i, s in enumerate(st['shots'], 1))
    for l in lines: speak(l, 1.0)
    speed = total() / max(1, T - rest() * .75)
    if speed > 1.0 or (speed < .97 and lines):
        speed = min(1.22, max(.92, speed))
        for l in lines: speak(l, speed)
    S, R = total(), rest(); k = (T - S) / max(.1, R); words = sum(len(l['text'].split()) for l in lines)
    ideal = int(words * (T - R) / max(.1, S * speed / 1.06)) if lines else 0
    if k < .45: warns.append(f'TOO LONG for {T:g}s: {words} words. Cut to about {ideal} words.'); k = .45
    if k > 2.2 and lines: warns.append(f'TOO SHORT for {T:g}s: {words} words, {T - S:.0f}s of silence. Grow to about {ideal} words or add shots with "t".')
    t, shots, voiced = 0.0, [], []
    for i, s in enumerate(st['shots'], 1):
        mine = [l for l in lines if l['shot'] == i]; sp = sum(l['d'] for l in mine); gap = .1 * k; pad = max(PAD[s['b']] * 2 + .1 * max(0, len(mine) - 1), float(s.get('t', 0)) - sp) * k - gap * max(0, len(mine) - 1)
        c = t + pad * (.3 if mine else 0); ws = []
        for l in mine:
            voiced.append(dict(file=l['file'], t=c, d=l['d'], role=l['role'])); stars = l['text'].split()
            on = False
            for (w, a, b), raw in zip(l['w'], stars):
                if raw.startswith('*'): on = True
                ws.append([raw, c + a, c + b, l['who'], on])
                if re.search(r'\*\W*$', raw.lstrip('*') if raw.count('*') == 1 and raw.startswith('*') else raw): on = False
            c += l['d'] + gap
        shots.append({**s, 'i': i, 't0': t, 'd': sp + gap * max(0, len(mine) - 1) + pad, 'words': ws}); t = shots[-1]['t0'] + shots[-1]['d']
    if abs(t - T) > .02 and k > .45:  # numeric safety: keep the promised length
        shots[-1]['d'] += T - t; t = T
    return shots, voiced, t, words, speed


def review(st, shots, total, warns):
    order = [s['b'] for s in shots]; seen = [b for i, b in enumerate(order) if i == 0 or order[i - 1] != b]
    for b in BEATS:
        if b not in order: warns.append(f'missing beat "{b}"')
    if [b for b in seen if b in BEATS] != [b for b in BEATS if b in order] and total <= 75: warns.append('beats out of order: ' + ' > '.join(seen))
    print(f'{"beat":9}{"target":>13}{"actual":>13}')
    for j, b in enumerate(BEATS):
        mine = [s for s in shots if s['b'] == b]
        if not mine: continue
        a, e = SHARE[b] * total, (SHARE[BEATS[j + 1]] if j < 5 else 1) * total; x, y = mine[0]['t0'], mine[-1]['t0'] + mine[-1]['d']
        print(f'{b:9}{a:6.1f}-{e:4.1f}s{x:8.1f}-{y:4.1f}s'); tol = max(1.6, total * .09)
        if j and abs(x - a) > tol: warns.append(f'"{b}" starts at {x:.1f}s, should be near {a:.1f}s: move words/shots between beats')
    h = [s for s in shots if s['b'] == 'hook']
    if h and h[-1]['t0'] + h[-1]['d'] > max(4.2, .09 * total): warns.append('hook is too slow: one line, about 6-9 words')
    for s in shots:
        n = len(str(s.get('cam', '')).split('|')); s['cuts'] = n
        if s['d'] / n > 3.6: warns.append(f"shot {s['i']}: {s['d'] / n:.1f}s without a cut; split \"cam\" with | or split the shot")
    cams = [str(s.get('cam', '')) for s in shots]
    for i in range(1, len(cams)):
        if cams[i] == cams[i - 1]: warns.append(f'shots {i} and {i + 1} use the same camera')
    if not any('*' in str(s.get('say', '')) for s in shots): warns.append('no *highlighted* caption words')


class Server:
    def __init__(self, film, work, out):
        self.film, self.work, self.out, self.done, self.warn, self.fail, self.frames, self.todo = film, work, out, set(), [], None, 0, {}
        me = self
        class H(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            def log_message(self, *a): pass
            def send(self, b=b'', t='text/plain', c=200):
                self.send_response(c); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
            def do_GET(self):
                p, _, q = self.path.partition('?')
                if p == '/film.json': return self.send(json.dumps(me.film).encode(), 'application/json')
                if p == '/todo': return self.send(json.dumps(me.todo.get(q, [])).encode(), 'application/json')
                root = me.work if p.startswith('/v/') else ENGINE; f = os.path.realpath(os.path.join(root, unquote(p).lstrip('/')))
                if not f.startswith(os.path.realpath(root) + os.sep) or not os.path.isfile(f): return self.send(b'', c=404)
                self.send(open(f, 'rb').read(), {'html': 'text/html', 'js': 'text/javascript', 'wav': 'audio/wav', 'woff2': 'font/woff2'}.get(f.rsplit('.', 1)[-1], 'application/octet-stream'))
            def do_POST(self):
                b = self.rfile.read(int(self.headers.get('Content-Length', 0))); p, _, q = self.path.partition('?')
                if p == '/warn': me.warn.append(b.decode())
                elif p == '/fail': me.fail = b.decode()
                elif p == '/done': me.done.add(q)
                elif p in ('/frame', '/audio', '/sheet', '/still'):
                    f = {'/frame': os.path.join(me.work, 'f', '%06d.jpg' % int(float(q or 0))), '/audio': os.path.join(me.work, 'mix.wav'), '/sheet': os.path.join(me.out, 'sheet%s.jpg' % (q if q and q != '0' else '')), '/still': os.path.join(me.out, 'still_%s.jpg' % re.sub(r'[^\d.]', '', q))}[p]
                    open(f + '.part', 'wb').write(b); os.replace(f + '.part', f); me.frames += p == '/frame'
                self.send()
        self.h = ThreadingHTTPServer(('127.0.0.1', 0), H); self.h.daemon_threads = True; self.port = self.h.server_address[1]; threading.Thread(target=self.h.serve_forever, daemon=True).start()

    def open(self, exe, query, tag, soft):
        prof = os.path.join(self.work, 'chrome-' + tag); gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-accelerated-2d-canvas'] if soft else ['--ignore-gpu-blocklist', '--enable-gpu']
        a = [exe, '--headless=new', *gl, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-dev-shm-usage', '--hide-scrollbars', '--window-size=400,700', '--user-data-dir=' + prof, *os.environ.get('RS_FLAGS', '').split()]
        if 'headless' in os.path.basename(exe).lower(): a.remove('--headless=new')
        if hasattr(os, 'geteuid') and os.geteuid() == 0: a.append('--no-sandbox')
        return subprocess.Popen(a + [f'http://127.0.0.1:{self.port}/index.html?{query}' + ('&soft' if soft else '') + os.environ.get('RS_QUERY', '')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def wait(self, tags, procs, limit, tick=None):
        t0 = last = time.time(); n = -1
        while not tags <= self.done:
            time.sleep(.1)
            if self.fail:
                stop(procs)
                if 'WebGL context' in self.fail and '--soft' not in sys.argv: print('No GPU available, switching to CPU rendering', flush=True); sys.exit(subprocess.run([sys.executable, *sys.argv, '--soft']).returncode)
                sys.exit('Engine error: ' + self.fail)
            if self.frames != n: n, last = self.frames, time.time()
            if tick: tick()
            if time.time() - t0 > limit or time.time() - last > 240: return False
            if all(p.poll() is not None for p in procs): time.sleep(.3); return tags <= self.done
        return True


def stop(procs):
    for p in procs:
        if p.poll() is None: p.terminate()
    for p in procs:
        try: p.wait(5)
        except subprocess.TimeoutExpired: p.kill()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('story'); ap.add_argument('--render', action='store_true'); ap.add_argument('--out'); ap.add_argument('--size', type=int); ap.add_argument('--fps', type=int); ap.add_argument('--workers', type=int); ap.add_argument('--soft', action='store_true'); ap.add_argument('--budget', type=float, default=1e9); ap.add_argument('--stills', help='comma separated seconds')
    o = ap.parse_args(); bootstrap(); sys.path.insert(0, HERE); t0 = time.time()
    try: st = json.load(open(o.story, encoding='utf-8'))
    except json.JSONDecodeError as e: sys.exit(f'{o.story} is not valid JSON: {e}')
    if not st.get('shots'): sys.exit('story needs "shots"')
    out = os.path.abspath(o.out or os.path.splitext(o.story)[0] + '_video'); work = os.path.join(out, '.work'); os.makedirs(os.path.join(work, 'f'), exist_ok=True)
    soft = o.soft or (sys.platform.startswith('linux') and not glob.glob('/dev/dri/render*') and not shutil.which('nvidia-smi')); size = o.size or (720 if soft else 1080); fps = o.fps or (24 if soft else 30); fmt = str(st.get('format', 'shorts')).lower()
    if fmt not in ('shorts', 'normal'): sys.exit('"format" must be "shorts" (9:16) or "normal" (16:9)')
    long = size * 16 // 9; W, H = (long, size) if fmt == 'normal' else (size, long); OW, OH = (1920, 1080) if fmt == 'normal' else (1080, 1920)
    warns = []; shots, lines, total, words, speed = plan(st, work, warns); film = dict(story={k: v for k, v in st.items() if k != 'shots'}, shots=shots, lines=lines, W=W, H=H, fps=fps, total=total); exe = chrome()
    if not o.render:
        print(f'{st.get("title", "untitled")}: {total:.1f}s, {fmt} {W}x{H}, {len(shots)} shots, {words} words, voice speed {speed:.2f}'); review(st, shots, total, warns)
        film.update(W=768 if W > H else 432, H=432 if W > H else 768); srv = Server(film, work, out)
        q, tag = ('mode=stills&t=' + o.stills + ('&prof' if os.environ.get('RS_PROF') else ''), 'stills') if o.stills else ('mode=sheet', 'sheet'); 
        if o.stills: film.update(W=W, H=H)
        p = [srv.open(exe, q, 'p', soft)]; ok = srv.wait({tag}, p, 500); stop(p)
        if not ok: sys.exit('Preview did not finish; run again with --soft')
        for w in dict.fromkeys(warns + srv.warn): print('FIX:', w)
        print(f'{"Checks passed. " if not (warns or srv.warn) else ""}{"Stills" if o.stills else "Sheet"}: {out}  ({time.time() - t0:.0f}s)'); return
    N = round(total * fps); eng = b''.join(open(f, 'rb').read() for f in sorted(glob.glob(ENGINE + '/*.js'))); sig = hashlib.md5(json.dumps(film, sort_keys=True).encode() + eng).hexdigest(); sf, fd = os.path.join(work, 'sig'), os.path.join(work, 'f')
    if not os.path.exists(sf) or open(sf).read() != sig:
        shutil.rmtree(fd); os.makedirs(fd); open(sf, 'w').write(sig)
        if os.path.exists(work + '/mix.wav'): os.remove(work + '/mix.wav')
    todo = [i for i in range(N) if not os.path.exists(f'{fd}/{i:06d}.jpg')]; srv = Server(film, work, out); procs = []; tags = set(); n = o.workers or max(1, min(4, (os.cpu_count() or 2) // (4 if soft else 2)))
    print(f'Rendering {W}x{H} @ {fps}fps: {len(todo)} of {N} frames, {n} workers, {"CPU" if soft else "GPU"}', flush=True)
    if soft and not os.path.exists(work + '/mix.wav'):  # on CPU the mix would fight the frames for cores: do it first
        p = [srv.open(exe, 'mode=audio', 'a', soft)]; ok = srv.wait({'audio'}, p, 400); stop(p); print(f'  sound mixed ({time.time() - t0:.0f}s)', flush=True)
        if not ok: sys.exit('Sound mix did not finish')
    if todo:
        B = 12; blocks = [todo[i:i + B] for i in range(0, len(todo), B)]; per = -(-len(blocks) // n)
        for w in range(n):
            mine = [f for b in blocks[w * per:(w + 1) * per] for f in b]
            if mine: srv.todo[f'w={w}'] = mine
        # /todo?<w> is requested with the bare worker number
        srv.todo = {k[2:]: v for k, v in srv.todo.items()}
        for w in srv.todo: procs.append(srv.open(exe, f'mode=render&w={w}', 'w' + w, soft)); tags.add(w)
    if not os.path.exists(work + '/mix.wav'): procs.append(srv.open(exe, 'mode=audio', 'a', soft)); tags.add('audio')
    mark, first = [time.time()], []
    def tick():
        if srv.frames and not first: first.append(time.time())
        if first and time.time() - mark[0] > 15: mark[0] = time.time(); r = srv.frames / (time.time() - first[0] + .1); print(f'  {N - len(todo) + srv.frames}/{N} frames, about {(len(todo) - srv.frames) / max(r, .01):.0f}s left', flush=True)
    ok = srv.wait(tags, procs, max(20, o.budget - (time.time() - t0)), tick) if tags else True; stop(procs)
    if not ok: print(f'PAUSED at {len(os.listdir(fd))}/{N} frames. Run the same command again to continue.'); sys.exit(3)
    ff, mp4 = ffmpeg(), os.path.join(out, 'video.mp4'); vf = ['-vf', f'scale={OW}:{OH}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,' + ('' if size >= 1080 else 'unsharp=3:3:0.4,') + 'format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
    r = subprocess.run([ff, '-y', '-v', 'error', '-framerate', str(fps), '-i', fd + '/%06d.jpg', '-i', work + '/mix.wav', *vf, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', '48000', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-b:a', '192k', '-t', f'{total:.3f}', '-movflags', '+faststart', mp4], capture_output=True, text=True)
    if r.returncode: sys.exit('ffmpeg failed: ' + r.stderr[-800:])
    cs = next((s for s in shots if s['i'] == st.get('cover')), None) or next((s for s in shots if s['b'] == 'twist'), shots[0]); ci = min(N - 1, int((cs['t0'] + cs['d'] * .6) * fps)); shutil.copy(f'{fd}/{ci:06d}.jpg', os.path.join(out, 'cover.jpg'))
    if st.get('post'): open(os.path.join(out, 'post.txt'), 'w', encoding='utf-8').write(st['post'])
    shutil.rmtree(work, ignore_errors=True); print(f'DONE {mp4}  {total:.1f}s {OW}x{OH}, {os.path.getsize(mp4) / 1e6:.1f} MB, took {time.time() - t0:.0f}s')


if __name__ == '__main__': main()
