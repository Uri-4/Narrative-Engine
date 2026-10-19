# Lint: code hidden after a // comment on the same line (a comment appended mid-line swallows the rest of it).
#   python3 tests/lint.py   (exit 1 and the lines, if any)
import re, sys, glob
CODE = re.compile(r"(\breturn\b.*;|\};\s*$|=>\s*\{|\bconst \w+ =|\blet \w+ =|\bif \(.*\)\s*\{|\bfor \(|\}\s*else\s*\{|^\s*\)\s*;|\bawait \w+\(|\w+\([^)]*\);\s*$)")
def strip_strings(line):
    out, q, i = [], None, 0
    while i < len(line):
        c = line[i]
        if q:
            if c == '\\': i += 2; continue
            if c == q: q = None
            out.append(' '); i += 1; continue
        if c in '\'"`': q = c; out.append(' '); i += 1; continue
        if c == '/' and i + 1 < len(line) and line[i + 1] == '/': return ''.join(out), line[i + 2:]
        out.append(c); i += 1
    return ''.join(out), None
found = 0
for root in (sys.argv[1:] or ["src", "tests", "."]):
    for f in sorted(glob.glob(root + '/**/*.js', recursive=True) + glob.glob(root + '/*.js') + glob.glob(root + '/**/*.mjs', recursive=True)):
        if '/node_modules/' in f or '/runs/' in f: continue
        for n, line in enumerate(open(f, encoding='utf8', errors='replace'), 1):
            code, comment = strip_strings(line.rstrip('\n'))
            if comment is None or not code.strip(): continue
            if CODE.search(comment): found += 1; print(f"{f}:{n}: {line.strip()[:200]}")
sys.exit(1 if found else 0)
