#!/usr/bin/env python3
"""Live map of the Ashwick test sims (Uri, 23 Oct: "a picture of the test sims", an app like the text run watcher).

Every headless run, from any checkout (engine-world, engine-die, ...), writes where its villagers are to one shared folder
(~/.cache/ashwick-live, or $ASHWICK_LIVE) as it goes (births-headless.js). This draws any of them, the newest by default,
with the lab's own renderer. Read-only: no model calls, nothing written.
Usage: python3 livemap.py [port]   then open http://localhost:8791 (and the Tailscale address from your phone)
"""
import json, os, subprocess, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE_DIR = os.environ.get('ASHWICK_LIVE') or os.path.expanduser('~/.cache/ashwick-live')
FILES = {'/': ('live.html', 'text/html'), '/src/map.js': ('src/map.js', 'text/javascript'),
         '/src/render.js': ('src/render.js', 'text/javascript'), '/src/rng.js': ('src/rng.js', 'text/javascript')}

def runs():   # newest first, with whether the run is still going
    out = []
    for f in os.listdir(LIVE_DIR) if os.path.isdir(LIVE_DIR) else []:
        if not f.endswith('.json'): continue
        try:
            with open(os.path.join(LIVE_DIR, f)) as h: s = json.load(h)
        except (OSError, ValueError): continue
        try: os.kill(int(s.get('pid', 0)), 0); going = True
        except (OSError, ValueError): going = False
        out.append({'file': f, 'run': s.get('run'), 'where': s.get('where'), 'at': s.get('at', 0), 'day': s.get('day'),
                    'hour': s.get('hour'), 'minute': s.get('minute'), 'live': s.get('live'), 'going': going})
    return sorted(out, key=lambda r: -r['at'])[:20]

class H(BaseHTTPRequestHandler):
    def send(self, data, kind):
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split('?')[0]
        if path in FILES:
            name, kind = FILES[path]
            with open(os.path.join(HERE, name), 'rb') as h: return self.send(h.read(), kind)
        if path == '/runs':
            return self.send(json.dumps(runs()).encode(), 'application/json')
        if path.startswith('/run/'):
            f = path[5:]
            if '/' in f or '..' in f or not f.endswith('.json'): return self.send_error(404)
            try:
                with open(os.path.join(LIVE_DIR, f), 'rb') as h: return self.send(h.read(), 'application/json')
            except OSError: return self.send_error(404)
        self.send_error(404)

    def log_message(self, *a): pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
    hosts = ['127.0.0.1']
    try:   # Tailscale: your own devices only, from any network
        ts = (subprocess.run(['tailscale', 'ip', '-4'], capture_output=True, text=True, timeout=3).stdout.split() or [''])[0]
        if ts: hosts.append(ts)
    except (OSError, subprocess.TimeoutExpired): pass
    print('Ashwick live map → ' + ', '.join(f'http://{h}:{port}' for h in hosts), flush=True)
    for h in hosts[1:]: threading.Thread(target=ThreadingHTTPServer((h, port), H).serve_forever, daemon=True).start()
    ThreadingHTTPServer((hosts[0], port), H).serve_forever()
