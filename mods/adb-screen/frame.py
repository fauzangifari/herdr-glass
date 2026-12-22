"""One screen frame of an Android device, small and only when it changed.

    python frame.py OUT ADB SERIAL [--on MACHINE] [--width W] [--quality Q] [--force]

Takes the raw screen (`adb exec-out screencap`, no PNG work on the phone), scales it to W
pixels wide and saves a JPEG (Pillow) or, without Pillow, a quick PNG at about W wide. With
--on the picture is made on that machine through herdr-core (`hc exec --on`), so only the
small file crosses the network; there `python3` does the same work, and without it the phone's
own PNG is used. Writes OUT through OUT.part, so a reader never sees half a file.

Exit codes: 0 a new frame in OUT, 3 the screen hasn't changed since the last frame (nothing
written; --force always writes), 1 no picture. Prints the screen's size, as turned now, as WxH.
"""
import os
import re
import subprocess
import sys

# Runs here for a device on this computer, and through `python3 -c` on another machine.
# argv: width quality state-file force. Raw screencap on stdin, the picture on stdout.
ENCODE = r'''
import io, os, struct, sys, zlib, array
def encode(raw, width, quality, state, force):
    w, h, _ = struct.unpack_from("<III", raw)
    off = 16 if len(raw) - 16 == w * h * 4 else 12
    pix = raw[off:off + w * h * 4]
    if len(pix) != w * h * 4:
        return None, w, h
    crc = "%d %d %d" % (w, h, zlib.crc32(pix))
    try:
        with open(state) as f:
            same = f.read() == crc
    except OSError:
        same = False
    if same and not force:
        return b"", w, h
    try:
        with open(state, "w") as f:
            f.write(crc)
    except OSError:
        pass
    width = max(120, min(int(width), w))
    try:
        from PIL import Image
        im = Image.frombuffer("RGBA", (w, h), pix, "raw", "RGBA", 0, 1).convert("RGB")
        im = im.resize((width, max(1, round(h * width / w))), Image.BILINEAR)
        out = io.BytesIO()
        im.save(out, "JPEG", quality=int(quality))
        return out.getvalue(), w, h
    except ImportError:
        step = max(1, round(w / width))
        px = array.array("I")
        px.frombytes(pix)
        rows = [b"\x00" + px[y * w:(y + 1) * w:step].tobytes() for y in range(0, h, step)]
        def chunk(t, b):
            return struct.pack(">I", len(b)) + t + b + struct.pack(">I", zlib.crc32(t + b) & 0xFFFFFFFF)
        ihdr = struct.pack(">IIBBBBB", len(range(0, w, step)), len(rows), 8, 6, 0, 0, 0)
        return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
                + chunk(b"IDAT", zlib.compress(b"".join(rows), 1)) + chunk(b"IEND", b"")), w, h
'''

REMOTE_MAIN = ENCODE + r'''
out, w, h = encode(sys.stdin.buffer.read(), sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == "1")
sys.stderr.write("size %dx%d\n" % (w, h))
if out is None:
    sys.exit(1)
if not out:
    sys.exit(3)
sys.stdout.buffer.write(out)
'''

# On the other machine: the small picture when python3 is there, else the phone's own PNG.
REMOTE_SH = (
    'if command -v python3 >/dev/null 2>&1; then '
    '"$1" -s "$2" exec-out screencap | python3 -c "$7" "$3" "$4" "$5" "$6"; '
    'else "$1" -s "$2" exec-out screencap -p; fi'
)


def main():
    args = sys.argv[1:]
    opts = {"--on": "", "--width": "720", "--quality": "75"}
    force = "--force" in args
    args = [a for a in args if a != "--force"]
    pos = []
    i = 0
    while i < len(args):
        if args[i] in opts and i + 1 < len(args):
            opts[args[i]] = args[i + 1]
            i += 2
        else:
            pos.append(args[i])
            i += 1
    if len(pos) != 3:
        print(__doc__, file=sys.stderr)
        return 1
    out_path, adb, serial = pos
    machine, width, quality = opts["--on"], opts["--width"], opts["--quality"]
    safe = "".join(c if c.isalnum() else "_" for c in f"{machine}-{serial}")
    flags = {"creationflags": 0x08000000} if os.name == "nt" else {}  # no console window

    if machine:
        state = f"/tmp/adb-screen-{safe}.crc"
        argv = ["hc", "exec", "--on", machine, "--timeout", "20", "sh", "-c", REMOTE_SH, "sh",
                adb, serial, width, quality, state, "1" if force else "0", REMOTE_MAIN]
        r = subprocess.run(argv, capture_output=True, **flags)
        m = re.search(rb"size (\d+)x(\d+)", r.stderr)
        if m:
            print(f"{int(m[1])}x{int(m[2])}", flush=True)
        if r.returncode == 3:
            return 3
        data = r.stdout if r.returncode == 0 else b""
    else:
        state = os.path.join(os.path.dirname(os.path.abspath(out_path)), f"{safe}.crc")
        r = subprocess.run([adb, "-s", serial, "exec-out", "screencap"], capture_output=True, **flags)
        if r.returncode != 0:
            return 1
        scope = {}
        exec(ENCODE, scope)
        data, w, h = scope["encode"](r.stdout, width, quality, state, force)
        print(f"{w}x{h}", flush=True)
        if data is None:
            return 1
        if not data:
            return 3

    if len(data) < 100:
        return 1
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    part = out_path + ".part"
    with open(part, "wb") as f:
        f.write(data)
    os.replace(part, out_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
