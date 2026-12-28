# Bloodline Local LLM Overnight Setup (`llama.cpp`)

This folder contains RTX 3070 (8 GB VRAM + 31 GB RAM) presets and `systemd --user` units so Bloodline can execute local agentic coding workflows overnight even when the GUI window is closed.

## 1. Install `llama.cpp` with CUDA (Arch / CachyOS)

```sh
# Option A: AUR (CUDA)
yay -S llama.cpp-cuda

# Option B: Build from source
git clone https://github.com/ggml-org/llama.cpp
cmake -B llama.cpp/build -S llama.cpp -DGGML_CUDA=ON -DCMAKE_BUILD_TYPE=Release
cmake --build llama.cpp/build --target llama-server -j
install -Dm755 llama.cpp/build/bin/llama-server ~/.local/bin/llama-server
```

## 2. Pick a GGUF Model & Start `llama-server`

- **`fast-8gb` (all-VRAM, highest tok/s):** 7B–9B `Q4_K_M` coding model (e.g. Qwen2.5-Coder-7B-Instruct / Qwen3-8B), `32768` context, `Q8_0` KV cache + Flash Attention.
- **`moe-8gb` (GPU attention + 31 GB RAM experts):** 30B-A3B class sparse MoE `Q4_K_M` (e.g. Qwen3-Coder-30B-A3B), `24576` context.

Test interactively:

```sh
chmod +x tools/overnight/llama-serve.sh
LLAMA_MODEL=~/models/your-model.gguf ./tools/overnight/llama-serve.sh fast-8gb
```

## 3. Bind in Bloodline

1. Open **API Bindings** (`/api`) and click **`+ llama.cpp (local)`**.
2. Keep **Blood native tool loop** checked and **Context = 0** (Bloodline auto-detects `n_ctx` from `llama-server /props` and discovers the loaded model from `/v1/models`).
3. Create an **Automation** (`/automations`) targeting `llama.cpp (local)`:
   - Set a schedule (e.g. `02:00` — has a 30-minute grace window).
   - Enable **Worktree** so `main` is never modified directly.
   - Set a **Verify cmd** (e.g. `blood check && blood test`) and **Retries** (`1`–`2`).

## 4. Enable Headless Overnight Execution (`systemd --user`)

```sh
install -Dm755 tools/overnight/llama-serve.sh ~/.local/share/bloodline/overnight/llama-serve.sh
install -Dm644 tools/overnight/bloodline-llama.service ~/.config/systemd/user/bloodline-llama.service
install -Dm644 tools/overnight/bloodline-overnight.service ~/.config/systemd/user/bloodline-overnight.service
install -Dm644 tools/overnight/bloodline-overnight.timer ~/.config/systemd/user/bloodline-overnight.timer

# Edit LLAMA_MODEL / LLAMA_PROFILE in ~/.config/systemd/user/bloodline-llama.service
systemctl --user daemon-reload
systemctl --user enable --now bloodline-llama.service bloodline-overnight.timer
```

Run a manual headless dry-run anytime:

```sh
bloodline --run-overnight
# or one specific automation:
bloodline --run-automation auto-1
```

Only one process starts scheduled automations at a time. While the app is open it runs them itself, and a
headless pass exits without running anything. If you open the app during a pass, the app shows the results as
they arrive and takes over the schedule when the pass ends. An automation whose run was cut off by a crash or a
power cut becomes "failed" and runs again when it is next due.

Morning Digest reports (`.md` + `.json`) are saved in `~/.local/share/bloodline/runs/`.

## 5. One-off tasks: `bloodline-autopilot`

```sh
ln -s "$PWD/tools/overnight/autopilot" ~/.local/bin/bloodline-autopilot
bloodline-autopilot "add a --version flag" --dir ~/code/app --verify "blood test"
```

Starts the server if needed, lets the model work on its own branch in a separate worktree,
verifies, commits and writes a report. Your Bloodline settings and checkout stay as they are.
Read the diff before merging: a small model can replace a file it was asked to add to.

When the `--verify` command passes and files changed, the model gets the task once more and reviews its
work against it (up to 40 steps), then the command runs again. `python3 -I tests/test_autopilot.py`
tests this loop against a scripted model; build first.
