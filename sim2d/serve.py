# Static server that disables caching, so edits show up on a plain reload.
#   python3 serve.py [port]   → http://localhost:8765  (and http://<this machine's Tailscale address>:8765 from your phone)
#
# It also passes the lab's LLM requests through to Ollama, so your phone can run the village while this machine does
# the LLM work. Ollama itself stays reachable only from this machine; only its chat and embedding endpoints are passed
# through, nothing else.
# It listens on this machine and on Tailscale only, not the local network (Uri, 22 Oct: anyone on the same Wi-Fi could
# use the Claude key and the card through it); your phone reaches it over Tailscale from any network.
import http.server, json, os, subprocess, sys, threading, urllib.request

OLLAMA = os.environ.get('OLLAMA_URL', 'http://127.0.0.1:11434').rstrip('/') + '/api/'   # (12 Nov: OLLAMA_URL, for a server on another port: lab.sh)
PASSED = {'/ollama/api/chat', '/ollama/api/embed'}   # only these two Ollama endpoints are passed through
MAX_BODY = 1_000_000
# The lab in use: each model call it passes through stamps this file, and ashwick-gpu holds new GPU jobs while it's fresh
# (24 Oct, Uri: villagers answered slowly while a test ran beside the lab; the lock only knew about headless runs)
ALIVE = os.path.expanduser('~/.cache/ashwick-lab.alive')
def alive(port):
    try:
        with open(ALIVE, 'w') as f: f.write(str(port))
    except OSError: pass

# Talking to villagers through Claude (optional). The API key never reaches the browser: it's read here, from the
# ANTHROPIC_API_KEY environment variable or the file ~/.config/anthropic/key, and added to the request on its way out.
# The model and a reply-length cap are fixed here too, so nothing reaching this server can run up a bill on another model.
CLAUDE = 'https://api.anthropic.com/v1/messages'
CLAUDE_MODEL = 'claude-haiku-5-5'
CLAUDE_MAX_TOKENS = 300
def claude_key():
    k = os.environ.get('ANTHROPIC_API_KEY')
    if k: return k.strip()
    try:
        with open(os.path.expanduser('~/.config/anthropic/key')) as f: return f.read().strip()
    except OSError: return None

import livemap   # the live test sims (14 Dec, Uri: "open the lab and go to specific live sims from there"): read-only

class Lab(http.server.SimpleHTTPRequestHandler):
    # /runs and /run/<file>: the live headless runs, as livemap.py serves them, so live.html works from the lab's own address
    def do_GET(self):
        path = self.path.split('?')[0]
        if path in ('/runs', '/live/runs'):
            data = json.dumps(livemap.runs()).encode()
        elif path.startswith('/run/'):
            f = path[5:]
            if '/' in f or '..' in f or not f.endswith('.json'): return self.send_error(404)
            try:
                with open(os.path.join(livemap.LIVE_DIR, f), 'rb') as h: data = h.read()
            except OSError: return self.send_error(404)
        else:
            return super().do_GET()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    # A post another site's page sent through this browser (22 Oct sweep): any page open in it could otherwise reach this server
    # and spend the Claude key or the card. The lab's own page sends JSON from its own address; a JSON post from another site
    # must first ask leave (a CORS preflight), which this server never gives.
    def foreign(self):
        origin = self.headers.get('Origin')
        if origin and origin.split('://', 1)[-1] != self.headers.get('Host', ''):
            return True
        return not (self.headers.get('Content-Type') or '').startswith('application/json')

    def do_POST(self):
        if self.foreign():
            self.send_error(403, 'Only the lab page itself may post here')
            return
        if self.path == '/claude/messages':
            return self.claude()
        if self.path == '/small/save':
            return self.small_save()
        if self.path not in PASSED:
            self.send_error(404)
            return
        size = int(self.headers.get('Content-Length') or 0)
        if size <= 0 or size > MAX_BODY:
            self.send_error(413)
            return
        body = self.rfile.read(size)
        alive(port)
        try:
            req = urllib.request.Request(OLLAMA + self.path.rsplit('/', 1)[1], data=body, headers={'Content-Type': 'application/json'})
            with urllib.request.urlopen(req, timeout=300) as r:
                data = r.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            self.send_error(502, f'Ollama unreachable: {e}')

    # a lab test sim's run (main.js, ?name=), saved where tests/small/score.mjs reads it: runs/small/lab-<name>.json
    def small_save(self):
        size = int(self.headers.get('Content-Length') or 0)
        if size <= 0 or size > 50_000_000: return self.send_error(413)
        try:
            d = json.loads(self.rfile.read(size)); name = ''.join(c for c in str(d['name']) if c.isalnum() or c in '_.-')[:80]
            if not name: raise ValueError('no name')
            out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'runs', 'small', f'lab-{name}.json')
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with open(out + '.tmp', 'w') as f: json.dump(d['run'], f)
            os.replace(out + '.tmp', out)
        except Exception as e: return self.send_error(400, str(e))
        self.send_response(204); self.end_headers()

    def claude(self):
        key = claude_key()
        size = int(self.headers.get('Content-Length') or 0)
        if not key:
            self.send_error(503, 'No Anthropic API key: set ANTHROPIC_API_KEY or put it in ~/.config/anthropic/key')
            return
        if size <= 0 or size > MAX_BODY:
            self.send_error(413)
            return
        alive(port)
        try:
            req = json.loads(self.rfile.read(size))
            body = {'model': CLAUDE_MODEL, 'max_tokens': min(int(req.get('max_tokens', 200)), CLAUDE_MAX_TOKENS),
                    'system': req.get('system', ''), 'messages': req['messages']}
            if 'temperature' in req: body['temperature'] = float(req['temperature'])
            out = urllib.request.Request(CLAUDE, data=json.dumps(body).encode(), headers={
                'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01'})
            with urllib.request.urlopen(out, timeout=60) as r:
                data = r.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            self.send_error(502, f'Claude request failed: {type(e).__name__}')

    def log_message(self, fmt, *args):   # quiet, except errors and requests from other devices (e.g. a phone)
        if (args and str(args[1]).startswith(('4', '5'))) or self.client_address[0] not in ('127.0.0.1', '::1'):
            super().log_message(fmt, *args)

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
print(f'Ashwick Belief Lab → http://localhost:{port}', flush=True)
addresses = ['127.0.0.1']
try:   # Tailscale: reachable from your own devices on any network
    ts = (subprocess.run(['tailscale', 'ip', '-4'], capture_output=True, text=True, timeout=3).stdout.split() or [''])[0]
    if ts:
        addresses.append(ts)
        print(f'          from your devices anywhere (Tailscale) → http://{ts}:{port}', flush=True)
except (OSError, subprocess.TimeoutExpired):
    pass
servers = [http.server.ThreadingHTTPServer((a, port), Lab) for a in addresses]
for s in servers[1:]:
    threading.Thread(target=s.serve_forever, daemon=True).start()
servers[0].serve_forever()
