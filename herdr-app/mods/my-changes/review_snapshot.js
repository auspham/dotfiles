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

/** Saves the worktree as it is now as its snapshot, replacing the last one; its sha, or null when it could not be saved. @param {Exec} exec @param {string} root @param {string | null} on @returns {Promise<string | null>} */
export async function saveSnapshot(exec, root, on) {
  const tree = await worktreeTree(exec, root, on);
  if (!tree) return null;
  const git = (args) => exec("git", args, { cwd: root, on });
  const head = await git(["rev-parse", "--verify", "-q", "HEAD"]).catch(() => null);
  const parent = head?.code === 0 ? ["-p", head.stdout.trim()] : [];
  const commit = await git(["-c", "user.name=herdr", "-c", "user.email=herdr@localhost", "commit-tree", tree, ...parent, "-m", "herdr review snapshot"]).catch(() => null);
  if (commit?.code !== 0) return null;
  const saved = await git(["update-ref", snapshotRef(root), commit.stdout.trim()]).catch(() => null);
  return saved?.code === 0 ? commit.stdout.trim() : null;
}

/** What "Since review" diffs against: the snapshot up to the worktree's current tree, so git diff lists untracked files too. Null when the tree cannot be built. @param {Exec} exec @param {string} root @param {string | null} on @param {string} snapshot @returns {Promise<string | null>} */
export async function sinceReview(exec, root, on, snapshot) {
  const tree = await worktreeTree(exec, root, on);
  return tree ? `${snapshot}..${tree}` : null;
}
