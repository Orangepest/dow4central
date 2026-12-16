#!/bin/sh
cd "$(dirname "$0")/.." || exit 1
A=$(npx wrangler whoami 2>/dev/null | grep -o '[0-9a-f]\{32\}' | head -1)
[ -n "$A" ] || { echo "wrangler is not logged in"; exit 1; }
CF_ACCOUNT=$A exec nice -n 10 node tools/compress_kv.mjs 150
