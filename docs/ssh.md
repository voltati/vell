# SSH workspaces in Vell

The Vell window runs on your desktop. The workspace engine, provider CLIs, Git,
files, shells and development commands run as your SSH user on the selected
host. Each connection opens a separate window. Your existing local workspace
stays open. The HTTP companion in Settings is independent and can stay off.

## Prepare a host

Use a machine and account you trust. Install Git, the provider tools you want
to run, and the same revision of Vell on the host. Sign in to those tools there.
The v1 helper is the desktop executable in headless mode. It needs the native
runtime libraries from the regular build, but no display server. On a Linux
host with the [build dependencies](../README.md) installed, run these commands
from the repository.

```sh
./build.sh
mkdir -p "$HOME/.local/bin"
install -m 755 build/blood-workspace "$HOME/.local/bin/vell-ssh-v1"
```

For a macOS host, the intended setup uses the installed app executable. This
path still needs macOS testing.

```sh
mkdir -p "$HOME/.local/bin"
ln -s "$HOME/Applications/Vell.app/Contents/MacOS/Vell" "$HOME/.local/bin/vell-ssh-v1"
```

Use the ordinary SSH client on the desktop to verify the server fingerprint
against a trusted source and confirm that the account can connect. For example,
after verifying the host, test noninteractive login with
`ssh -o BatchMode=yes -o StrictHostKeyChecking=yes devbox true`.
Vell uses the system OpenSSH client, its configuration, and the local SSH agent.
It requires a known host key and noninteractive authentication. It disables
agent forwarding and requests no SSH PTY. Vell never asks for SSH passwords
or private keys. For a nonstandard SSH port or a jump host, use an alias in
`~/.ssh/config`. A Tailscale DNS name or address also works wherever system
SSH can reach it.

## Open a project

1. Choose **Open SSH workspace** on the start screen, in the project menu,
   or in search. The native picker suggests literal Host entries from
   `~/.ssh/config`. You can type an alias from an included config, a hostname,
   or `user@host`.
2. Enter an existing absolute folder such as `/home/me/src/app`. The filesystem
   root is excluded. Select the repository root for worktree creation.
3. Optionally enter one development port, such as `5173`, or a local and remote
   pair, such as `8517:5173`. Leave this blank to add no forwarding.
4. Choose **Connect**. Check the SSH host in the title bar before submitting
   commands. Open **Workspace files** in search to filter and edit existing
   files. The picker lists up to 1,200 paths. Text files are limited to
   384,000 bytes. Saving checks the original content and refuses conflicting
   edits, symlinks, hard-linked files and Git metadata.
5. Use the usual composer, approval controls, Terminal, Changes, Review & QA,
   and worktree selector. For the port pair above, start a dev server bound to
   `127.0.0.1:5173` on the host and use `http://127.0.0.1:8517/` in Browser.
   The added SSH forward binds only to local IPv4 loopback. Reload after the
   server is ready if the first request raced startup. A command you enter can
   still bind other interfaces. Check the server's own listen settings.

## Reconnect or stop

Closing a window detaches the client. Open the same host and folder again
within five minutes, or choose **Reconnect** after a transport failure. A
private Unix socket under `~/.local/state/vell-ssh-v1/<root-id>/` attaches
one GUI to the workspace. Agents, pending approvals, shells and dev servers
remain on that host during the grace period. Output from a disconnected
terminal is not replayed. A host logout policy that kills user processes can
shorten this period. Reconnection refreshes state without replaying commands.

Choose **End SSH session** in search to stop the backend and its managed
children immediately. Otherwise it exits after five minutes unattached.
Saved chat state and Git worktrees remain on the host. If a session ends
during a turn, check the tree before resending any recovered prompt.

## Boundaries and troubleshooting

- The protocol sends the folder as JSON on standard input. The SSH command is
  fixed. Only supported workspace operations can enter the Blood dispatcher.
  The editor uses relative paths and the checkpoint writer's no-follow checks.
  This is a trusted development session, not a sandbox. Terminals and approved
  tools have the permissions of the remote account.
- If login fails, check `ssh-add -l`, the SSH alias and host key. If the
  handshake fails, check that the helper is executable and linked against
  installed libraries. Keep login scripts silent on noninteractive stdout.
  If a second window is rejected, close the first before reconnecting.
- The initial implementation supports remote CLI agents. Local API bindings,
  local agents' browser automation, desktop choosers, GitHub account setup,
  and the HTTP companion are not bridged into SSH sessions. Install provider
  executables on the remote noninteractive PATH. The helper also checks
  `~/.local/bin`, `~/.opencode/bin`, `~/.cargo/bin`, Homebrew and `/usr/local/bin`.
- Headless verification on Linux requires OpenSSH client and server binaries,
  Git and Python 3. Build first, then run `python3 tests/ssh_workspace.py`.
  The test uses an ephemeral loopback sshd, disposable pinned keys and local
  provider fixtures. Set `VELL_TEST_GUI=1` to exercise the actual desktop and
  port forward with a display. Set `VELL_TEST_CODEX=1` to run the installed
  Codex app-server with an isolated home and a local test Responses endpoint.
