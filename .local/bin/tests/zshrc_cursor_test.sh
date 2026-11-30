#!/usr/bin/env bash
set -euo pipefail

# Runs the repo .zshrc as an interactive zsh in a pty, the way a herdr terminal starts it.
zshrc="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)/.zshrc"
fail() { echo "FAIL: $*" >&2; exit 1; }

for need in zsh script timeout; do
  command -v "$need" >/dev/null || { echo "zshrc_cursor: skipped, $need is not installed"; exit 0; }
done
if [ ! -d "$HOME/.oh-my-zsh/custom/themes/powerlevel10k" ] || [ ! -f "$HOME/.p10k.zsh" ]; then
  echo "zshrc_cursor: skipped, needs oh-my-zsh with powerlevel10k and ~/.p10k.zsh"
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
ln -s "$zshrc" "$tmp/.zshrc"
mkdir "$tmp/cache"

# A bogus terminal id, so hc finds no real herdr terminal to read or relabel.
start_shell() {
  (sleep 3; printf 'exit\n') |
    (cd "$tmp" && ZDOTDIR="$tmp" XDG_CACHE_HOME="$tmp/cache" HC_TERMINAL_ID=t-zshrc-cursor-test \
      timeout 30 script -qec 'zsh -i' /dev/null) > "$1" 2>&1 || fail "the shell exits within 30 seconds"
}

# The first start writes p10k's instant prompt cache; the second start uses it, which hides the cursor.
start_shell "$tmp/first.out"
start_shell "$tmp/second.out"
last="$(grep -ao $'\e\\[?25[hl]' "$tmp/second.out" | tail -1 || true)"
grep -aq $'\e\\[?25l' "$tmp/second.out" || fail "instant prompt hides the cursor at startup (is it enabled in ~/.p10k.zsh?)"
[ "$last" = $'\e[?25h' ] || fail "shows the cursor again after instant prompt hid it"

echo "zshrc_cursor: all checks passed"
