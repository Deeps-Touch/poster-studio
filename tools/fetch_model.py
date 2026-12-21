"""Parallel ranged downloader for a single file (resume-safe)."""
import os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

URL = sys.argv[1]
OUT = sys.argv[2]
WORKERS = int(sys.argv[3]) if len(sys.argv) > 3 else 12
CHUNK = 4 * 1024 * 1024

def head():
    req = urllib.request.Request(URL, method="HEAD")
    with urllib.request.urlopen(req, timeout=30) as r:
        return int(r.headers["Content-Length"]), r.geturl()

total, final_url = head()
print(f"size={total/1048576:.1f}MB workers={WORKERS}", flush=True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
parts_dir = OUT + ".parts"
os.makedirs(parts_dir, exist_ok=True)

ranges = [(i, min(i + CHUNK - 1, total - 1)) for i in range(0, total, CHUNK)]

def fetch(rng):
    s, e = rng
    p = os.path.join(parts_dir, f"{s:012d}.part")
    need = e - s + 1
    if os.path.exists(p) and os.path.getsize(p) == need:
        return need
    for attempt in range(8):
        try:
            req = urllib.request.Request(final_url, headers={"Range": f"bytes={s}-{e}", "User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            if len(data) == need:
                with open(p, "wb") as f:
                    f.write(data)
                return need
        except Exception as ex:
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"failed range {s}-{e}")

t0 = time.time()
done = 0
with ThreadPoolExecutor(WORKERS) as ex:
    futs = [ex.submit(fetch, r) for r in ranges]
    for fut in as_completed(futs):
        done += fut.result()
        el = time.time() - t0
        print(f"{done/1048576:.0f}/{total/1048576:.0f}MB {done/el/1048576:.2f}MB/s", flush=True)

with open(OUT, "wb") as out:
    for s, e in ranges:
        with open(os.path.join(parts_dir, f"{s:012d}.part"), "rb") as f:
            out.write(f.read())
print("OK", OUT, os.path.getsize(OUT))
