#!/usr/bin/env bash
set -euo pipefail

bin="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
hdesign="$bin/hdesign"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
# The repo's my-design mod stands in for the installed one.
mkdir -p "$work/app/mods"
ln -s "$bin/../../herdr-app/mods/my-design" "$work/app/mods/my-design"
export HERDR_APP_HOME="$work/app"
file="$work/design.excalidraw"
fail() { echo "FAIL: $*" >&2; exit 1; }
el() { jq -c --arg id "$1" '.elements[] | select(.id == $id)' "$file"; }

# A box with a label and a question on it, an arrow with a resolved thread, a box with none, and a text with a two-line question.
cat > "$file" <<'EOF'
{"type": "excalidraw", "version": 2, "source": "test", "appState": {"viewBackgroundColor": "#ffffff"}, "files": {}, "elements": [
  {"id": "r1", "type": "rectangle", "x": 100, "y": 100, "width": 200, "height": 80, "strokeColor": "#1e1e1e", "version": 3, "versionNonce": 3, "isDeleted": false,
   "boundElements": [{"id": "t1", "type": "text"}], "customData": {"tag": "keep", "thread": {"id": "th1", "resolved": false, "posts": [{"by": "user", "text": "Why batch here?", "at": 1000}]}}},
  {"id": "t1", "type": "text", "containerId": "r1", "text": "Batch writer", "originalText": "Batch writer", "x": 134, "y": 127, "width": 132, "height": 25, "version": 1, "versionNonce": 1, "isDeleted": false},
  {"id": "a1", "type": "arrow", "x": 0, "y": 0, "width": 10, "height": 0, "points": [[0, 0], [10, 0]], "version": 1, "versionNonce": 1, "isDeleted": false,
   "customData": {"thread": {"id": "th2", "resolved": true, "posts": [{"by": "user", "text": "Old question", "at": 500}]}}},
  {"id": "r2", "type": "rectangle", "x": 300, "y": 280, "width": 150, "height": 80, "version": 1, "versionNonce": 1, "isDeleted": false},
  {"id": "x1", "type": "text", "text": "Store", "originalText": "Store", "x": 700, "y": 500, "width": 60, "height": 25, "version": 1, "versionNonce": 1, "isDeleted": false,
   "customData": {"thread": {"id": "th3", "resolved": false, "posts": [{"by": "user", "text": "Is this\nthe right store?", "at": 2000}]}}}
]}
EOF

notes=$("$hdesign" notes "$file") || fail "notes reads the drawing"
grep -qF 'Thread on r1 (Batch writer)' <<<"$notes" || fail "notes names a thread's element by its id and label"
grep -qF '  User: Why batch here?' <<<"$notes" || fail "notes shows the user's post"
grep -qF 'Thread on x1 (Store)' <<<"$notes" || fail "notes lists every open thread"
grep -qF "$(printf '  User: Is this\n    the right store?')" <<<"$notes" || fail "a post's later lines are indented"
grep -qF 'a1' <<<"$notes" && fail "a resolved thread is not listed"
grep -qF 'r2' <<<"$notes" && fail "an element without a thread is not listed"

# The user restyles the other box after the coordinator read the threads.
jq '(.elements[] | select(.id == "r2")) |= (.strokeColor = "#1971c2" | .version = 4)' "$file" > "$work/edited" && mv "$work/edited" "$file"
before="$work/before.json"
cp "$file" "$before"

"$hdesign" answer "$file" r1 "Batching keeps the writes few." >/dev/null || fail "answers a thread"
box=$(el r1)
[ "$(jq -c '.customData.thread.posts | map(.by + ": " + .text)' <<<"$box")" = '["user: Why batch here?","coordinator: Batching keeps the writes few."]' ] || fail "the answer goes at the end of the element's thread"
jq -e '.customData.thread.posts[1].at > 1000000000000' <<<"$box" >/dev/null || fail "the answer has the time it was written"
[ "$(jq -c '[.customData.tag, .customData.thread.id, .customData.thread.resolved, .version]' <<<"$box")" = '["keep","th1",false,4]' ] || fail "the element keeps its other customData and thread id, and its version is bumped"
[ "$(el r2 | jq -r .strokeColor)" = "#1971c2" ] || fail "the user's edit to another element is kept"
others='del(.elements[] | select(.id == "r1"))'
[ "$(jq -S "$others" "$file")" = "$(jq -S "$others" "$before")" ] || fail "every other element and the file's other keys are left as they were"
[ "$(jq '[.elements[] | select(.type == "text")] | length' "$file")" = 2 ] || fail "an answer adds no element to the drawing"

"$hdesign" answer "$file" x1 Yes it is >/dev/null || fail "answers another thread"
[ "$(el x1 | jq -r '.customData.thread.posts[-1].text')" = "Yes it is" ] || fail "joins an unquoted answer's words"

"$hdesign" answer "$file" x1 $'# Plan\n\n- one\n- two' >/dev/null || fail "answers with several lines"
[ "$(el x1 | jq -r '.customData.thread.posts[-1].text')" = $'# Plan\n\n- one\n- two' ] || fail "keeps the newlines of a multi-line markdown answer"

# The user saves an edit to the same box after hdesign read it and before it writes: its third read of the file is the compare before the write.
race="$work/race.excalidraw"
cp "$file" "$race"
jq '(.elements[] | select(.id == "r1")) |= (.strokeColor = "#2f9e44" | .version += 1)' "$race" > "$work/user-edit.json"
cat > "$work/race.cjs" <<'EOF'
const fs = require("node:fs");
const read = fs.readFileSync;
let reads = 0;
fs.readFileSync = function (path, ...rest) {
  if (path === process.env.RACE_FILE && ++reads === 3) fs.writeFileSync(path, read(process.env.RACE_EDIT, "utf8"));
  return read.call(this, path, ...rest);
};
EOF
RACE_FILE="$race" RACE_EDIT="$work/user-edit.json" NODE_OPTIONS="--require $work/race.cjs" "$hdesign" answer "$race" r1 Raced >/dev/null || fail "answers while the user saves"
raced=$(jq -c '.elements[] | select(.id == "r1")' "$race")
[ "$(jq -r .strokeColor <<<"$raced")" = "#2f9e44" ] || fail "the user's edit saved mid-write is kept"
[ "$(jq -r '.customData.thread.posts[-1].text' <<<"$raced")" = "Raced" ] || fail "and the answer is still written, on the copy the user saved"

cp "$file" "$before"
err=$("$hdesign" answer "$file" nope x 2>&1) && fail "rejects an unknown element"
grep -qF "no element nope" <<<"$err" || fail "says the element is unknown"
err=$("$hdesign" answer "$file" r2 x 2>&1) && fail "rejects answering an element without a thread"
grep -qF "r2 has no open thread" <<<"$err" || fail "says the element has no open thread"
if "$hdesign" answer "$file" a1 x 2>/dev/null; then fail "rejects answering a resolved thread"; fi
if "$hdesign" answer "$file" r1 '  ' 2>/dev/null; then fail "rejects an empty answer"; fi
if "$hdesign" notes "$work/missing.excalidraw" 2>/dev/null; then fail "rejects a missing file"; fi
if "$hdesign" 2>/dev/null; then fail "prints usage without a command"; fi
err=$(HERDR_APP_HOME="$work/none" "$hdesign" notes "$file" 2>&1) && fail "needs the my-design mod"
grep -qF "the my-design mod is not installed" <<<"$err" || fail "says the mod is missing"
cmp -s "$file" "$before" || fail "a refused command writes nothing"

"$hdesign" resolve "$file" r1 >/dev/null || fail "resolves a thread"
[ "$(el r1 | jq -c '[.customData.thread.resolved, (.customData.thread.posts | length), .isDeleted]')" = '[true,2,false]' ] || fail "resolve marks the thread resolved and keeps its posts and element"
notes=$("$hdesign" notes "$file")
grep -qF "Thread on r1" <<<"$notes" && fail "a resolved thread is no longer listed"
grep -qF "Thread on x1" <<<"$notes" || fail "other threads stay open"
if "$hdesign" resolve "$file" r1 2>/dev/null; then fail "a resolved thread cannot be resolved again"; fi
"$hdesign" resolve "$file" x1 >/dev/null
[ "$("$hdesign" notes "$file")" = "No open threads." ] || fail "says when no thread is open"

"$hdesign" link "$file" r1 /repo/a.go:12 /repo/b.go >/dev/null || fail "links an element"
[ "$(el r1 | jq -c '[.customData.code, .customData.tag, .customData.thread.id, .version]')" = '[["/repo/a.go:12","/repo/b.go"],"keep","th1",6]' ] || fail "link sets the list and keeps the thread and other customData"
"$hdesign" link "$file" r2 /repo/c.go:3 >/dev/null || fail "links an element that has no customData"
[ "$(el r2 | jq -c .customData)" = '{"code":["/repo/c.go:3"]}' ] || fail "link starts customData on an element without any"
"$hdesign" link "$file" r1 /repo/z.go >/dev/null
[ "$(el r1 | jq -c .customData.code)" = '["/repo/z.go"]' ] || fail "link replaces the list"
cp "$file" "$before"
if "$hdesign" link "$file" r1 relative.go 2>/dev/null; then fail "rejects a relative path"; fi
if "$hdesign" link "$file" r1 /repo/a.go:x 2>/dev/null; then fail "rejects a bad line"; fi
if "$hdesign" link "$file" r1 2>/dev/null; then fail "rejects no links"; fi
if "$hdesign" link "$file" nope /repo/a.go 2>/dev/null; then fail "rejects an unknown element"; fi
cmp -s "$file" "$before" || fail "a refused link writes nothing"

echo "hdesign: all checks passed"
