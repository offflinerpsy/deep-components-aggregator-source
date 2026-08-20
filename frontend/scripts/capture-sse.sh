#!/usr/bin/env bash
set -euo pipefail
BASE="${FRONT_BASE:-http://127.0.0.1:3000}"
Q="${Q:-LM317T}"
OUT="docs/_artifacts/ui-ux-r3/sse-ui-proof"
mkdir -p "$OUT"
# 12 секунд живого потока хватит для пруфа прогрессивности
timeout 12s curl -sN -H 'Accept: text/event-stream' \
  "$BASE/api/live/search?q=${Q}" | tee "$OUT/stream-ui.txt" >/dev/null
# Примечание: messages должны разделяться пустой строкой (двойной \n) — это канон SSE.
# Heartbeat-комментарии вида ': ping' поддерживаются EventSource по стандарту.
