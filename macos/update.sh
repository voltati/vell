#!/bin/sh
# Pull the latest commits, build Vell and replace the installed app.
# The old app goes to the Trash, and stays in place if the pull or the build fails.
set -eu
cd "$(dirname "$0")/.."
dest=${DESTDIR:-$HOME/Applications}
git pull --ff-only
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
DESTDIR="$stage" ./macos/build.sh view2
if [ -e "$dest/Vell.app" ]; then
    mv "$dest/Vell.app" "$HOME/.Trash/Vell $(date +%Y-%m-%d\ %H.%M.%S).app"
fi
mkdir -p "$dest"
mv "$stage/Vell.app" "$dest/"
echo "Vell $(git rev-parse --short HEAD) is installed in $dest. Quit and reopen Vell to use it."
