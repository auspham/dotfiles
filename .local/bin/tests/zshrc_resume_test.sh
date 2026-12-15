#!/usr/bin/env bash
set -euo pipefail

# Runs _herdr_resume_precmd from the repo .zshrc with stub hc and claude, with and without a tty.
zshrc="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)/.zshrc"
fail() { echo "FAIL: $*" >&2; exit 1; }

for need in zsh script jq; do
  command -v "$need" >/dev/null || { echo "zshrc_resume: skipped, $need is not installed"; exit 0; }
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"

cat > "$tmp/bin/hc" <<'S'
#!/bin/sh
case "$1" in
  get) printf '{"pid":%s,"labels":{"claude.session":"%s"}}' "$TEST_PID" "$TEST_SESSION" ;;
  *) echo "hc $*" >> "$TEST_LOG" ;;
esac
S
cat > "$tmp/bin/claude" <<'S'
#!/bin/sh
echo "claude $*" >> "$TEST_LOG"
S
chmod +x "$tmp/bin/hc" "$tmp/bin/claude"

# Extracts the hook function, registers it, calls it once, then reports whether it is still registered.
cat > "$tmp/run.zsh" <<S
autoload -Uz add-zsh-hook
eval "\$(sed -n '/^_herdr_resume_tries=0/,/^}/p' "$zshrc")"
add-zsh-hook precmd _herdr_resume_precmd
export TEST_PID=\$\$
_herdr_resume_precmd
(( \${precmd_functions[(I)_herdr_resume_precmd]} )) && echo registered >> "\$TEST_LOG" || echo removed >> "\$TEST_LOG"
S

# $1 = tty|notty, $2 = session label, $3 = log
run() {
  export TEST_LOG="$3" TEST_SESSION="$2" PATH="$tmp/bin:$PATH" HC_TERMINAL_ID=t1
  : > "$3"
  if [ "$1" = tty ]; then
    script -q /dev/null zsh -f "$tmp/run.zsh" > /dev/null 2>&1 < /dev/null || true
  else
    zsh -f "$tmp/run.zsh" < /dev/null > /dev/null 2>&1
  fi
}

run notty s1 "$tmp/notty.log"
grep -q '^registered$' "$tmp/notty.log" || fail "keeps the hook registered while not a terminal"
grep -q '^claude' "$tmp/notty.log" && fail "does not run claude while not a terminal"

run tty s1 "$tmp/tty.log"
grep -q '^claude --resume s1$' "$tmp/tty.log" || fail "resumes the labelled session on a terminal"
grep -q '^removed$' "$tmp/tty.log" || fail "removes the hook once it resumed"
grep -q '^hc label' "$tmp/tty.log" && fail "keeps the claude.session label"

run tty "" "$tmp/none.log"
grep -q '^claude' "$tmp/none.log" && fail "does nothing without a label"
grep -q '^removed$' "$tmp/none.log" || fail "removes the hook when there is nothing to resume"

# Interactive zsh whose first precmd has no tty on stdout and a tty from then on: the resume must
# come from the retry timer, once, with no second prompt drawn before it.
mkdir "$tmp/zd"
cat > "$tmp/zd/.zshrc" <<S
autoload -Uz add-zsh-hook
eval "\$(sed -n '/^_herdr_resume_tries=0/,/^}/p' "$zshrc")"
PS1='> '
export TEST_PID=\$\$
_hide_stdout() { exec 3>&1 1>/dev/null }
_show_stdout() { exec 1>&3 3>&- }
_count_prompt() { echo precmd >> "\$TEST_LOG" }
precmd_functions=(_hide_stdout _herdr_resume_precmd _show_stdout _count_prompt)
S
export TEST_LOG="$tmp/retry.log" TEST_SESSION=s1 PATH="$tmp/bin:$PATH" HC_TERMINAL_ID=t1
: > "$TEST_LOG"
(sleep 4; echo exit) | ZDOTDIR="$tmp/zd" script -q /dev/null zsh -i > /dev/null 2>&1 || true
[ "$(grep -c '^claude --resume s1$' "$TEST_LOG")" = 1 ] || fail "retries by itself and resumes once"
[ "$(grep -c '^precmd$' "$TEST_LOG")" = 1 ] || fail "draws no second prompt before the resume"

echo "zshrc_resume: all checks passed"
