// The "Since review" snapshot: the whole worktree as it was when the user clicked Done reviewing, kept under a hidden ref.
// Pure apart from the exec it is given, so node can test it against a throwaway repo.

/** @typedef {{ code: number, stdout: string, stderr: string }} ExecResult */
/** @typedef {(command: string, args: string[], options?: { cwd?: string, on?: string | null }) => Promise<ExecResult>} Exec */

// Prints the tree of the worktree: a copy of the real index in a temp dir, plus every file git add -A finds. The real index is never written.
const TREE_SCRIPT = `
dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
idx=$(git rev-parse --git-path index)
[ -f "$idx" ] && cp "$idx" "$dir/index"
GIT_INDEX_FILE="$dir/index" git add -A >&2 && GIT_INDEX_FILE="$dir/index" git write-tree
`;

/** The ref a worktree's snapshot lives under. The root path names the worktree: it stays put when the branch changes and no two worktrees share it. A hash of the raw path keeps two roots that sanitize alike apart. @param {string} root @returns {string} */
export function snapshotRef(root) {
  let hash = 5381;
  for (const ch of root) hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
  return `refs/herdr-review/${root.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(-60)}-${hash.toString(16)}`;
}

/** The tree of the worktree's current content, untracked files included and ignored ones left out; null when git fails. @param {Exec} exec @param {string} root @param {string | null} on @returns {Promise<string | null>} */
export async function worktreeTree(exec, root, on) {
  const r = await exec("sh", ["-c", TREE_SCRIPT], { cwd: root, on }).catch(() => null);
  return r?.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

/** The snapshot commit saved for this worktree, or null when there is none. @param {Exec} exec @param {string} root @param {string | null} on @returns {Promise<string | null>} */
export async function snapshotSha(exec, root, on) {
  const r = await exec("git", ["rev-parse", "--verify", "-q", `${snapshotRef(root)}^{commit}`], { cwd: root, on }).catch(() => null);
  return r?.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

/** Saves the worktree as it is now as its snapshot, replacing the last one: a commit on HEAD, with the fork base as its second parent. Its sha, or null when it could not be saved. @param {Exec} exec @param {string} root @param {string | null} on @param {string | null} base the fork base rev @returns {Promise<string | null>} */
export async function saveSnapshot(exec, root, on, base = null) {
  const tree = await worktreeTree(exec, root, on);
  if (!tree) return null;
  const git = (args) => exec("git", args, { cwd: root, on });
  const head = await git(["rev-parse", "--verify", "-q", "HEAD"]).catch(() => null);
  const parents = [head?.code === 0 ? head.stdout.trim() : null, base].filter(Boolean).flatMap((p) => ["-p", p]);
  const commit = await git(["-c", "user.name=herdr", "-c", "user.email=herdr@localhost", "commit-tree", tree, ...parents, "-m", "herdr review snapshot"]).catch(() => null);
  if (commit?.code !== 0) return null;
  const saved = await git(["update-ref", snapshotRef(root), commit.stdout.trim()]).catch(() => null);
  return saved?.code === 0 ? commit.stdout.trim() : null;
}

// Sets each conflicted path of $1 back to its version in $2, so it diffs as the whole branch change.
const UNCONFLICT_SCRIPT = `
tree=$1 base=$2; shift 2
dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
export GIT_INDEX_FILE="$dir/index"
git read-tree "$tree" || exit 1
for path; do
  entry=$(git ls-tree --format='%(objectmode) %(objectname) 0%x09%(path)' "$base" -- "$path")
  printf '%s\\n' "\${entry:-0 0000000000000000000000000000000000000000 0$(printf '\\t')$path}" | git update-index --index-info || exit 1
done
git write-tree
`;

/** The base the snapshot was taken against: its second parent, or for an older snapshot the fork of the snapshot and the current base. @param {Exec} exec @param {string} root @param {string | null} on @param {{ snapshot: string, base: string }} from @returns {Promise<string | null>} */
export async function snapshotBase(exec, root, on, { snapshot, base }) {
  const git = (args) => exec("git", args, { cwd: root, on }).catch(() => null);
  const second = await git(["rev-parse", "--verify", "-q", `${snapshot}^2`]);
  if (second?.code === 0 && second.stdout.trim()) return second.stdout.trim();
  const fork = await git(["merge-base", snapshot, base]);
  return fork?.code === 0 && fork.stdout.trim() ? fork.stdout.trim() : null;
}

/** The snapshot's change replayed onto the current base: its tree and the paths that conflicted, those set back to their base version. Null when the base has not moved or cannot be replayed. @param {Exec} exec @param {string} root @param {string | null} on @param {{ snapshot: string, base: string }} from @returns {Promise<{ tree: string, rebased: string[] } | null>} */
export async function replaySnapshot(exec, root, on, from) {
  const old = await snapshotBase(exec, root, on, from);
  if (!old || old === from.base) return null;
  const merged = await exec("git", ["merge-tree", "--write-tree", "--name-only", "-z", "--merge-base", old, from.base, from.snapshot], { cwd: root, on }).catch(() => null);
  if (!merged || merged.code > 1) return null;
  const [tree, ...rest] = merged.stdout.split("\0");
  const rebased = rest.slice(0, rest.indexOf("")).filter(Boolean);
  if (!rebased.length) return { tree, rebased };
  const fixed = await exec("sh", ["-c", UNCONFLICT_SCRIPT, "sh", tree, from.base, ...rebased], { cwd: root, on }).catch(() => null);
  return fixed?.code === 0 ? { tree: fixed.stdout.trim(), rebased } : null;
}

/** What "Since review" diffs against: the snapshot (replayed onto the current base when it moved) up to the worktree's current tree, so git diff lists untracked files too. Null when the tree cannot be built. @param {Exec} exec @param {string} root @param {string | null} on @param {{ snapshot: string, base: string | null }} from @returns {Promise<{ against: string, rebased: string[] } | null>} */
export async function sinceReview(exec, root, on, from) {
  const tree = await worktreeTree(exec, root, on);
  if (!tree) return null;
  const replay = from.base ? await replaySnapshot(exec, root, on, { snapshot: from.snapshot, base: from.base }) : null;
  return { against: `${replay?.tree ?? from.snapshot}..${tree}`, rebased: replay?.rebased ?? [] };
}
