import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, realpathSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshotRef, worktreeTree, snapshotSha, saveSnapshot, sinceReview, snapshotBase } from "../review_snapshot.js";

const exec = (command, args, options = {}) => new Promise((resolve) => execFile(command, args, { cwd: options.cwd }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, stdout, stderr })));
const dir = realpathSync(mkdtempSync(join(tmpdir(), "snap-")));
const git = async (cwd, ...args) => (await exec("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd })).stdout.trim();
const put = (root, path, text) => writeFileSync(join(root, path), text);

const snapshotRefFor = snapshotRef;
const repo = join(dir, "repo");
mkdirSync(repo);
await git(repo, "init", "-q");
put(repo, ".gitignore", "ignored.txt\n");
put(repo, "tracked.txt", "one\n");
await git(repo, "add", "."); await git(repo, "commit", "-qm", "init");

assert.notEqual(snapshotRef("/w/a"), snapshotRef("/w/b"), "two worktrees get two refs");
assert.notEqual(snapshotRef("/w/a-b"), snapshotRef("/w/a_b"), "roots that sanitize alike still get two refs");
assert.equal(snapshotRef("/w/a"), snapshotRef("/w/a"), "a worktree's ref is stable");
assert.equal(await snapshotSha(exec, repo, null), null, "a worktree starts with no snapshot");

put(repo, "tracked.txt", "one\ntwo\n");
put(repo, "untracked.txt", "u1\n");
put(repo, "ignored.txt", "x\n");
await git(repo, "add", "tracked.txt");
const indexBefore = readFileSync(join(repo, ".git", "index"));
const saved = await saveSnapshot(exec, repo, null);
assert.deepEqual(readFileSync(join(repo, ".git", "index")), indexBefore, "the real index is not touched");
const snap = await snapshotSha(exec, repo, null);
assert.equal(saved, snap, "saving returns the snapshot sha");
assert.match(snap, /^[0-9a-f]{40}$/, "the snapshot is a commit under the hidden ref");
assert.equal(await git(repo, "rev-parse", `${snap}^`), await git(repo, "rev-parse", "HEAD"), "the snapshot's parent is HEAD");
const files = (await git(repo, "ls-tree", "-r", "--name-only", snap)).split("\n");
assert.deepEqual(files, [".gitignore", "tracked.txt", "untracked.txt"], "the snapshot holds tracked and untracked files but not ignored ones");
assert.equal(await git(repo, "status", "--porcelain"), "M  tracked.txt\n?? untracked.txt", "the working tree and index are as they were");

let range = (await sinceReview(exec, repo, null, { snapshot: snap, base: null })).against;
assert.equal(await git(repo, "diff", range, "--name-status"), "", "nothing shows right after the snapshot");

put(repo, "untracked.txt", "u1\nu2\n");
put(repo, "brand-new.txt", "n\n");
range = (await sinceReview(exec, repo, null, { snapshot: snap, base: null })).against;
assert.equal(await git(repo, "diff", range, "--name-status"), "A\tbrand-new.txt\nM\tuntracked.txt", "a file untracked at the snapshot diffs against it, and a new one is added");
assert.match(await git(repo, "diff", range, "--", "untracked.txt"), /^ u1\n\+u2$/m, "the diff of an untracked file shows only its change");

await git(repo, "add", "-A"); await git(repo, "commit", "-qm", "later", "--amend");
range = (await sinceReview(exec, repo, null, { snapshot: snap, base: null })).against;
assert.equal(await git(repo, "diff", range, "--name-status"), "A\tbrand-new.txt\nM\tuntracked.txt", "an amend shows only content changes");

const other = join(dir, "other");
mkdirSync(other);
await git(other, "init", "-q");
put(other, "f.txt", "x\n");
assert.ok(await saveSnapshot(exec, other, null), "a repo with no commit can be snapshotted");
assert.equal(await git(other, "rev-parse", `${await snapshotSha(exec, other, null)}^@`), "", "its snapshot has no parent");
assert.equal(await snapshotSha(exec, repo, null), snap, "another worktree's snapshot does not replace this one");
assert.ok(await worktreeTree(exec, other, null), "the tree is built");
assert.equal(await worktreeTree(exec, dir, null), null, "outside a repository there is no tree");

const rebase = async (name, setup) => {
  const r = join(dir, name);
  mkdirSync(r);
  await git(r, "init", "-q", "-b", "master");
  for (const f of ["a", "b", "c"]) put(r, `${f}.txt`, `${f}1\n${f}2\n${f}3\n`);
  await git(r, "add", "."); await git(r, "commit", "-qm", "init");
  await git(r, "checkout", "-qb", "work");
  put(r, "a.txt", "a1\nmine\na3\n");
  await git(r, "commit", "-qam", "mine");
  const base = await git(r, "rev-parse", "master");
  const snapshot = await saveSnapshot(exec, r, null, base);
  await git(r, "checkout", "-q", "master");
  await setup(r);
  await git(r, "commit", "-qam", "upstream");
  await git(r, "checkout", "-q", "work");
  await git(r, "rebase", "-X", "theirs", "master");
  return { r, snapshot, base: await git(r, "rev-parse", "master") };
};
const since = async ({ r, snapshot, base }) => {
  const out = await sinceReview(exec, r, null, { snapshot, base });
  return { files: await git(r, "diff", out.against, "--name-status"), rebased: out.rebased };
};

let rb = await rebase("rebased", (r) => { put(r, "b.txt", "b1\nb2\nb3\nup\n"); put(r, "c.txt", "up\nc1\nc2\nc3\n"); });
assert.equal(await git(rb.r, "rev-parse", `${rb.snapshot}^2`), await git(rb.r, "rev-parse", `${rb.base}~1`), "the snapshot records the fork base as its second parent");
assert.deepEqual(await since(rb), { files: "", rebased: [] }, "a rebase onto a master that changed other files shows nothing since the review");
put(rb.r, "c.txt", "up\nc1\nmine\nc3\n");
assert.deepEqual(await since(rb), { files: "M\tc.txt", rebased: [] }, "an edit after the review shows, upstream files do not");

rb = await rebase("old", (r) => put(r, "b.txt", "up\n"));
await git(rb.r, "update-ref", snapshotRefFor(rb.r), (await git(rb.r, "commit-tree", "-p", await git(rb.r, "rev-parse", `${rb.snapshot}^1`), "-m", "old", `${rb.snapshot}^{tree}`)));
const oldSnap = await git(rb.r, "rev-parse", snapshotRefFor(rb.r));
assert.equal(await git(rb.r, "rev-parse", "--verify", "-q", `${oldSnap}^2`).catch(() => ""), "", "an old snapshot has no second parent");
assert.equal(await snapshotBase(exec, rb.r, null, { snapshot: oldSnap, base: rb.base }), await git(rb.r, "rev-parse", `${rb.base}~1`), "its base is found as the fork of the snapshot and the current base");
assert.deepEqual(await since({ ...rb, snapshot: oldSnap }), { files: "", rebased: [] }, "an old snapshot with no recorded base still shows only your change");

rb = await rebase("conflict", (r) => put(r, "a.txt", "a1\ntheirs\na3\n"));
assert.deepEqual(await since(rb), { files: "M\ta.txt", rebased: ["a.txt"] }, "a file that conflicts on replay shows with its whole branch diff, marked rebased");

rmSync(dir, { recursive: true });
