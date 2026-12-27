#!/usr/bin/env bash
set -euo pipefail

hook="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/herdr-session-label.sh"
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
mkdir -p "$root/bin"

cat > "$root/bin/hc" <<'STUB'
#!/usr/bin/env bash
case "$1" in
  label) shift; echo "$*" >> "${TEST_LOG}" ;;
esac
STUB
chmod +x "$root/bin/hc"

# The first argument is the entrypoint; "-" means the variable is not set.
run() {
  rm -f "$root/log"
  local entry=()
  [ "$1" = "-" ] || entry=("CLAUDE_CODE_ENTRYPOINT=$1")

  printf '{"session_id":"s1"}' | env -u CLAUDE_CODE_ENTRYPOINT "${entry[@]}" PATH="$root/bin:$PATH" TEST_LOG="$root/log" HC_TERMINAL_ID=t1 "$hook"
}
fail() { echo "FAIL: $*" >&2; exit 1; }

run cli
grep -q 't1 claude.session=s1' "$root/log" || fail "an interactive session labels its terminal"

run -
grep -q 't1 claude.session=s1' "$root/log" || fail "a session with no entrypoint still labels its terminal"

run sdk-cli
[ ! -f "$root/log" ] || fail "a claude -p run leaves the label alone"

echo "herdr-session-label: all checks passed"
