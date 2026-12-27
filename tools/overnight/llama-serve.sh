#!/bin/sh
# Bloodline llama-server launcher tuned for an 8 GB VRAM NVIDIA GPU (e.g. RTX 3070) + 31 GB RAM.
#
# Usage:
#   LLAMA_MODEL=/path/to/model.gguf ./llama-serve.sh [fast-8gb|moe-8gb|qwen4-8gb]
#
# Presets:
#   fast-8gb  (default): 7B-9B Q4_K_M fully in 8 GB VRAM, 32k context, Q8_0 KV cache
#   moe-8gb            : 30B-A3B class sparse MoE with attention+KV in 8 GB VRAM and MoE experts in RAM
#   qwen4-8gb          : Qwen4-35B-A3B (point LLAMA_MODEL at the first shard); experts in RAM with a
#                        GPU cache, the n-gram table read from disk as needed

set -eu

PROFILE="${1:-${LLAMA_PROFILE:-fast-8gb}}"
MODEL="${LLAMA_MODEL:-}"
HOST="${LLAMA_HOST:-127.0.0.1}"
PORT="${LLAMA_PORT:-8080}"
THREADS="${LLAMA_THREADS:-12}"

if [ -z "$MODEL" ] || [ ! -f "$MODEL" ]; then
    echo "Set LLAMA_MODEL to an existing .gguf file path." >&2
    echo "Example: LLAMA_MODEL=\$HOME/models/Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf $0 fast-8gb" >&2
    exit 1
fi

command -v llama-server >/dev/null 2>&1 || {
    echo "llama-server not found on PATH. Install llama.cpp with CUDA support first." >&2
    exit 1
}

case "$PROFILE" in
    fast-8gb)
        exec llama-server \
            -m "$MODEL" \
            --host "$HOST" \
            --port "$PORT" \
            -ngl 99 \
            -c "${LLAMA_CTX:-32768}" \
            -fa on \
            -ctk q8_0 \
            -ctv q8_0 \
            -np 1 \
            -t "$THREADS" \
            --jinja \
            --cache-reuse 256
        ;;
    moe-8gb)
        exec llama-server \
            -m "$MODEL" \
            --host "$HOST" \
            --port "$PORT" \
            -ngl 99 \
            -ot '.ffn_.*_exps.=CPU' \
            -c "${LLAMA_CTX:-24576}" \
            -fa on \
            -ctk q8_0 \
            -ctv q8_0 \
            -np 1 \
            -t "$THREADS" \
            --jinja \
            --cache-reuse 256
        ;;
    qwen4-8gb)
        exec llama-server \
            -m "$MODEL" \
            --host "$HOST" \
            --port "$PORT" \
            -ngl 99 \
            --n-cpu-moe 99 \
            --moe-cache-fit \
            --fit-target "${LLAMA_VRAM_MARGIN:-1536}" \
            --load-mode mmap \
            --lazy-mode on \
            -ot 'per_layer_token_embd=CPU' \
            -c "${LLAMA_CTX:-32768}" \
            -fa on \
            -ctk q8_0 \
            -ctv q8_0 \
            -np 1 \
            -t "$THREADS" \
            --jinja \
            --cache-reuse 256
        ;;
    *)
        echo "Unknown profile: $PROFILE (expected fast-8gb, moe-8gb or qwen4-8gb)" >&2
        exit 1
        ;;
esac
