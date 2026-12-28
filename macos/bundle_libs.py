"""Copies the Homebrew libraries an app links into the app, so it runs without Homebrew.

Usage: bundle_libs.py APP EXECUTABLE_NAME. Run before signing the app.
It also records the oldest macOS the result runs on, which is the newest one any library was built for.
"""
import os
import plistlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

SYSTEM = ("/usr/lib/", "/System/")
INSIDE = "@executable_path/../Frameworks/"


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def linked(path):
    return [line.split(" (")[0].strip() for line in run("otool", "-L", str(path)).splitlines()[1:]]


def minimum(path):
    found = re.findall(r"\bminos (\d+(?:\.\d+)*)", run("otool", "-l", str(path)))
    return max((tuple(map(int, v.split("."))) for v in found), default=(0,))


def locate(dependency, origin, prefix):
    """The file a load command names, as seen from the library that names it."""
    name = dependency.split("/", 1)[1] if dependency.startswith("@") else ""
    tries = [origin.parent / name, prefix / "lib" / name] if name else [Path(dependency)]
    for path in tries:
        if path.is_file():
            return path.resolve()
    sys.exit(f"Cannot find {dependency}, needed by {origin}")


def main(app, name):
    contents = Path(app) / "Contents"
    frameworks = contents / "Frameworks"
    frameworks.mkdir(exist_ok=True)
    prefix = Path(run("brew", "--prefix").strip())
    binary = contents / "MacOS" / name
    # (file inside the app, where it came from)
    queue = [(binary, binary)]
    copied = {}
    oldest = minimum(binary)
    while queue:
        target, origin = queue.pop()
        for dependency in linked(target):
            if dependency.startswith(SYSTEM) or dependency.startswith(INSIDE):
                continue
            source = locate(dependency, origin, prefix)
            base = Path(dependency).name
            if copied.setdefault(base, source) != source:
                sys.exit(f"Two different libraries are both called {base}")
            library = frameworks / base
            if not library.exists():
                shutil.copy(source, library)
                os.chmod(library, 0o755)
                run("install_name_tool", "-id", INSIDE + base, str(library))
                oldest = max(oldest, minimum(library))
                queue.append((library, source))
            if target != library:
                run("install_name_tool", "-change", dependency, INSIDE + base, str(target))
    for library in frameworks.iterdir():
        run("codesign", "--force", "-s", "-", str(library))
    plist = contents / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    info["LSMinimumSystemVersion"] = ".".join(map(str, oldest))
    plist.write_bytes(plistlib.dumps(info))
    print(f"Bundled {len(copied)} libraries. Needs macOS {info['LSMinimumSystemVersion']} or newer.")


if __name__ == "__main__":
    main(*sys.argv[1:])
