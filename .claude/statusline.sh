#!/bin/bash
# 標準入力からJSON形式のデータを読み込む
input=$(cat)

# 各種情報を取得
model=$(echo "$input" | jq -r '.model.display_name // "Claude"')
used=$(echo "$input" | jq -r '.context_window.used_percentage // "0"')
duration_ms=$(echo "$input" | jq -r '.cost.total_api_duration_ms // "0"')

transcript=$(echo "$input" | jq -r '.transcript_path // empty')

# レイテンシを秒に変換（小数点1桁）
latency=$(echo "scale=1; $duration_ms / 1000" | bc)

last_active=$(grep '"type":"assistant"' "$transcript" 2>/dev/null | tail -n 1 | TZ=Asia/Tokyo jq -r '.timestamp[:19] + "Z" | fromdate | strflocaltime("%T")')

# gh は API を叩いて 0.5 秒ほどかかるため、リポジトリとブランチごとに 5 分キャッシュする
pr_cache="${TMPDIR:-/tmp}/statusline-pr$(git rev-parse --show-toplevel 2>/dev/null | tr / _)-$(git branch --show-current 2>/dev/null | tr / _)"
if [ -z "$(find "$pr_cache" -mmin -5 2>/dev/null)" ]; then
  gh pr view --json number -q '" | PR#\(.number)"' > "$pr_cache" 2>/dev/null
fi
pr=$(cat "$pr_cache")

# ステータスライン表示
echo "${model} | Context: ${used}% used | ${latency}s | ${last_active:--}${pr}"
