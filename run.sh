#!/bin/sh
set -eu
script=$(readlink -f -- "$0")
root=$(dirname -- "$script")
# Desktop launchers often omit user toolchain bin directories from PATH.
for extra_bin in "$HOME/.blood/bin" "$HOME/.local/bin" "$HOME/.cargo/bin" "$HOME/.opencode/bin"; do
    case ":$PATH:" in
        *":$extra_bin:"*) ;;
        *) [ -d "$extra_bin" ] && PATH="$extra_bin:$PATH" ;;
    esac
done
export PATH
export BLOODLINE_HOME="$root"
# Started as `vell`, the launcher that ./install.sh view2 links, this is the rebuilt interface.
if [ "$(basename -- "$0")" = vell ]; then
    set -- --new "$@"
fi
if [ ! -x "$root/build/blood-workspace" ]; then
    "$root/build.sh"
fi
case "${1:-}" in
    --run-overnight|--run-automation|--snapshot)
        exec "$root/build/blood-workspace" "$@"
        ;;
esac
view="$root/view"
if [ "${1:-}" = "--new" ]; then
    # The rebuilt interface keeps its own state, so it can run next to the current one.
    shift
    view="$root/view2"
    export BLOOD_WORKSPACE_STATE="${BLOOD_WORKSPACE_STATE:-${XDG_STATE_HOME:-$HOME/.local/state}/blood-workspace-2}"
fi
state_dir=${BLOOD_WORKSPACE_STATE:-${XDG_STATE_HOME:-$HOME/.local/state}/blood-workspace}
log="$state_dir/launcher.log"
(
    umask 077
    mkdir -p -- "$state_dir"
    touch -- "$log"
)
exec setsid --fork -- "$root/build/blood-workspace" "$view" "$@" </dev/null >>"$log" 2>&1
