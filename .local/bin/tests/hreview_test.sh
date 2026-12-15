#!/usr/bin/env bash
set -euo pipefail

hreview="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/hreview"
state="$(mktemp -d)"
trap 'rm -rf "$state"' EXIT
export XDG_STATE_HOME="$state"
file="$state/herdr-review/replies.jsonl"
fail() { echo "FAIL: $*" >&2; exit 1; }

HC_TERMINAL_ID=t7 "$hreview" reply cabc123 'Because the "tests" need it.' >/dev/null || fail "a reply from an agent's terminal is recorded"
[ "$(jq -r .id "$file")" = cabc123 ] || fail "records the thread id"
[ "$(jq -r .text "$file")" = 'Because the "tests" need it.' ] || fail "keeps quotes in the answer intact"
[ "$(jq -r .from "$file")" = t7 ] || fail "records which terminal answered"
jq -e '.at | numbers' "$file" >/dev/null || fail "records when it answered"

HC_TERMINAL_ID=t7 "$hreview" reply cabc123 two words >/dev/null || fail "joins an unquoted answer's words"
[ "$(wc -l < "$file" | tr -d ' ')" = 2 ] || fail "appends one line per reply"
[ "$(tail -1 "$file" | jq -r .text)" = "two words" ] || fail "an unquoted answer reads as one text"

if HC_TERMINAL_ID=t7 "$hreview" reply 'bad id!' x 2>/dev/null; then fail "rejects a malformed thread id"; fi
if HC_TERMINAL_ID=t7 "$hreview" reply cabc123 '  ' 2>/dev/null; then fail "rejects an empty answer"; fi
if env -u HC_TERMINAL_ID "$hreview" reply cabc123 x 2>/dev/null; then fail "refuses to answer outside a herdr terminal"; fi
if "$hreview" 2>/dev/null; then fail "prints usage without a command"; fi
[ "$(wc -l < "$file" | tr -d ' ')" = 2 ] || fail "a refused reply writes nothing"

repo="$state/repo"
git init -q "$repo" && printf 'one\ntwo\nthree\nfour\nfive\nsix\n' > "$repo/f.txt"
inbox="$state/herdr-review/comments.jsonl"
ok() { HC_TERMINAL_ID=t9 "$hreview" comment -C "$repo" "$@" >/dev/null; }
ok f.txt 3-4 'Why "three"?' || fail "a comment on lines of a file is recorded"
line=$(tail -1 "$inbox")
root=$(git -C "$repo" rev-parse --show-toplevel)
[ "$(jq -r .root <<<"$line")" = "$root" ] || fail "records the worktree root git reports"
jq -r .id <<<"$line" | grep -Eq '^[a-z0-9]{4,16}$'  || fail "makes a thread id the panel accepts"
[ "$(jq -r '.text, .from, .path' <<<"$line" | tr '\n' '|')" = 'Why "three"?|t9|f.txt|' ] || fail "records text, terminal and path"
[ "$(jq -c '.anchor.lines | map(.n)' <<<"$line")" = '[3,4]' ] || fail "anchors the new-side lines"
[ "$(jq -c '.anchor | [.before, .after]' <<<"$line")" = '[["one","two"],["five","six"]]' ] || fail "keeps up to three context lines each side"
[ "$(jq -r '.at > 1000000000000' <<<"$line")" = true ] || fail "records the time in milliseconds, as the panel's threads do"
ok f.txt 1 'first line' || fail "a single line is a range"
[ "$(tail -1 "$inbox" | jq -c '.anchor | [.before, [.lines[].text]]')" = '[[],["one"]]' ] || fail "a first line has no context before it"
before=$(wc -l < "$inbox")
for bad in "f.txt 7 x" "f.txt 0 x" "f.txt 4-3 x" "f.txt 2-9 x" "f.txt a x" "f.txt 2 ' '" "nope.txt 1 x" "../f.txt 1 x"; do
  if eval "HC_TERMINAL_ID=t9 \"\$hreview\" comment -C \"\$repo\" $bad" 2>/dev/null; then fail "rejects: $bad"; fi
done
if env -u HC_TERMINAL_ID "$hreview" comment -C "$repo" f.txt 1 x 2>/dev/null; then fail "refuses to comment outside a herdr terminal"; fi
if HC_TERMINAL_ID=t9 "$hreview" comment -C "$state" f.txt 1 x 2>/dev/null; then fail "refuses a folder that is not a git worktree"; fi
[ "$(wc -l < "$inbox")" = "$before" ] || fail "a refused comment writes nothing"
(cd "$repo" && HC_TERMINAL_ID=t9 "$hreview" comment f.txt 2 'from cwd' >/dev/null) || fail "defaults to the current folder"

echo "hreview: all checks passed"
