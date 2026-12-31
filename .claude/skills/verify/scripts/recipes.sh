#!/bin/bash
# Runs the steps written in features/*.md, each file against a program of its own, all at the same time.
set -u
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../../.."
names=("$@")
[ $# -gt 0 ] || for f in "$here"/../features/*.md; do n=$(basename "$f" .md); [ "$n" = README ] || names+=("$n"); done

one() {
  local file="$here/../features/$1.md" id said
  [ -f "$file" ] || { echo "$1: no such feature"; return 1; }
  said=$("$here/drive.mjs" launch 2>&1) || { echo "$said"; return 1; }
  id=$(sed -n 's/^ready: run //p' <<<"$said")
  d() { "$here/drive.mjs" --run "$id" "$@"; }
  ( set -eE -o pipefail; trap 'echo "FAILED: $BASH_COMMAND"' ERR; d doctor; . <(sed -n '/^```sh$/,/^```$/{/^```/!p}' "$file") )
  local bad=$?
  d stop || bad=1
  return $bad
}

seen=$(mktemp -d)
declare -A pids
for n in "${names[@]}"; do one "$n" >"$seen/$n" 2>&1 & pids[$n]=$!; done
bad=0
for n in "${names[@]}"; do
  if wait "${pids[$n]}"; then echo "ok  $n, $(tail -1 "$seen/$n")"; else bad=1; echo "BAD $n"; sed 's/^/    /' "$seen/$n"; fi
done
rm -r "$seen"
exit $bad
