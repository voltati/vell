#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT HUP INT TERM
mkdir "$scratch/codex" "$scratch/claude" "$scratch/agy"
cp -r "$root/view" "$scratch/view"
cp "$root/tests/live.js" "$scratch/view/live.js"
sed -i '/<script defer src="workspace.js"/a\  <script defer src="live.js"></script>' "$scratch/view/index.html"
export BLOOD_WORKSPACE_SMOKE=1 BLOOD_WORKSPACE_STATE="$scratch/state"
timeout 95s "$root/build/blood-workspace" "$scratch/view" "$scratch/codex" "$scratch/claude" "$scratch/agy" | tee "$scratch/live.log"
grep -qx GITHUB_IMPORT_OK "$scratch/live.log"
test -f "$scratch/agy/.agents/skills/brand-guidelines/SKILL.md"
for provider in codex claude antigravity; do
    grep -qx "$provider OK" "$scratch/live.log" || exit 1
done
