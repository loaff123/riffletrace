#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node cli.mjs >dist/bench.json
node cli.mjs bench.json >dist/file.json
cmp dist/file.json dist/bench.json
node cli.mjs --flume >dist/flume.json
node cli.mjs --verify dist/flume.json
node tests/core.mjs
if node cli.mjs --verify tests/damaged.json >dist/negative.log 2>&1;then
  echo "Accepted missing depth" >&2
  exit 1
fi
grep -F 'Report differs from replay' dist/negative.log
for task in oracle windows;do
  python3 -B "tests/$task.py" >"dist/$task.json"
  cat "dist/$task.json"
done
for f in bench flume oracle windows;do cmp "evidence/$f.json" "dist/$f.json";done
if [ "${BENCH:-0}" = 1 ];then
  node --max-old-space-size=128 tests/bench.mjs >dist/performance.json
  node -e 'const p=require("./dist/performance.json");console.log("Peak MiB",p.peakMiB); for(const [k,v] of Object.entries(p.results)) console.log(k,v.medianMs);for(const [k,v] of Object.entries(p.ablation))console.log(k,v.countErrors.length,v.depthErrors.length,v.missedBest.length)'
fi
if [ "${BROWSER:-0}" = 1 ];then node tests/browser.mjs;fi
