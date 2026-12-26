# Bloodline remote control

## Intent
Use the PC's Bloodline from a Mac or iPhone, with the local model and the cloud
models, to start tasks and check on them while away from the PC.

## Goals
- A **Remote** switch in Bloodline, off by default.
- When on, an address opens Bloodline in Safari; it can be added to the iPhone
  home screen. Nothing to install for Bloodline itself.
- Same projects and chats. Pick any model, send messages and images, watch
  replies arrive, stop a run, answer approval requests. PC and phone stay in step.
- On the phone, chat comes first; the project list is behind a button.

## Non-goals
- A native iOS or macOS app.
- Running models on the phone or Mac.
- Waking the PC, or working while Bloodline is closed.

## Anti-goals
- Reachable from the public internet. Whoever gets in can run commands on the PC.
- A second UI that drifts from the desktop one.

## Constraints
- Access only over Tailscale (a private network between the user's own devices),
  plus a password. Tailscale is not set up on the PC yet.
- The PC must be on with Bloodline running.

## Approaches
1. **Serve Bloodline's own screen to a browser (chosen).** One UI, works on
   Mac and iPhone, needs a small server in Bloodline and a phone layout.
2. Screen sharing (VNC or similar). No new code, fiddly on an iPhone.
3. SSH and the command line. Little work, only covers unattended tasks.

## Left to the builder
How the server is built, how the password is created and stored, and how file
and folder pickers (which open on the PC) behave from a remote device.
