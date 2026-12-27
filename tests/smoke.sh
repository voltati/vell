#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT HUP INT TERM
mkdir "$scratch/a" "$scratch/b" "$scratch/bin" "$scratch/home"
export HOME="$scratch/home"
cp -r "$root/view" "$scratch/view"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
printf 'const smokePort = %s;\n' "$port" > "$scratch/view/smoke.js"
cat "$root/tests/smoke.js" >> "$scratch/view/smoke.js"
sed -i '/<script defer src="workspace.js"/a\  <script defer src="smoke.js"></script>' "$scratch/view/index.html"
for agent in codex claude agy; do
    ln -s "$root/tests/provider.py" "$scratch/bin/$agent"
done
for project in a b; do
    folder="$scratch/$project"
    printf 'Original behavior.\n' > "$folder/main.txt"
    printf 'Old file that will be removed.\n' > "$folder/removed.txt"
    printf 'Base version.\n' > "$folder/preexisting.txt"
    printf '<!doctype html><title>Workspace fixture</title><p>Preview is live.</p>\n' > "$folder/index.html"
    git -C "$folder" init -q
    git -C "$folder" add .
    git -C "$folder" -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm base
    printf 'User edit before the agent run.\n' > "$folder/preexisting.txt"
done
mkdir "$scratch/a/folder-skill" "$scratch/a/file-skill"
for skill in folder-skill file-skill; do
    printf -- '---\nname: %s\ndescription: Check draft behavior.\n---\nCheck it.\n' "$skill" > "$scratch/a/$skill/SKILL.md"
done
printf 'Reference material.\n' > "$scratch/a/folder-skill/reference.txt"
export PATH="$scratch/bin:$PATH"
export BLOOD_WORKSPACE_SMOKE=1 BLOOD_WORKSPACE_STATE="$scratch/state" SHELL=/bin/sh
binary="$root/build/blood-workspace"
timeout 70s "$binary" "$scratch/view" "$scratch/a" "$scratch/b" | tee "$scratch/first.log"
grep -qx WORKSPACE_OK "$scratch/first.log"
test -f "$scratch/a/.agents/skills/check-draft/SKILL.md"
test -f "$scratch/a/.agents/skills/folder-skill/reference.txt"
test -f "$scratch/a/.agents/skills/file-skill/SKILL.md"
timeout 35s "$binary" "$scratch/view" | tee "$scratch/restore.log"
grep -qx RESTORE_OK "$scratch/restore.log"
