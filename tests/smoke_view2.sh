#!/bin/sh
# Drives the rebuilt interface (view2) through its real controls, against the provider fixtures.
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT HUP INT TERM
mkdir "$scratch/a" "$scratch/b" "$scratch/bin" "$scratch/home"
export HOME="$scratch/home"
cp -rL "$root/view2" "$scratch/view"
cp "$root/tests/smoke_view2.js" "$scratch/view/smoke.js"
sed -i '/<script defer src="panels.js"/a\  <script defer src="smoke.js"></script>' "$scratch/view/index.html"
for agent in codex claude agy; do ln -s "$root/tests/provider.py" "$scratch/bin/$agent"; done
for project in a b; do
    folder="$scratch/$project"
    printf 'Original behavior.\n' > "$folder/main.txt"
    printf 'Old file that will be removed.\n' > "$folder/removed.txt"
    git -C "$folder" init -q
    git -C "$folder" config user.name Fixture
    git -C "$folder" config user.email fixture@example.invalid
    git -C "$folder" add .
    git -C "$folder" commit -qm base
done
export PATH="$scratch/bin:$PATH"
export BLOOD_WORKSPACE_SMOKE=1 BLOOD_WORKSPACE_STATE="$scratch/state" SHELL=/bin/sh
binary=${BLOOD_WORKSPACE_BINARY:-$root/build/blood-workspace}
timeout 60s "$binary" "$scratch/view" "$scratch/a" "$scratch/b" | tee "$scratch/first.log"
grep -qx VIEW2_OK "$scratch/first.log"
test "$(git -C "$scratch/a" log -1 --format=%s)" = "Keep drafts open"
timeout 30s "$binary" "$scratch/view" | tee "$scratch/restore.log"
grep -qx VIEW2_RESTORE_OK "$scratch/restore.log"
