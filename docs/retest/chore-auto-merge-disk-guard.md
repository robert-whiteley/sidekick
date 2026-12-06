# Retest: auto-merge and the disk guard (chore/auto-merge-disk-guard)

Nothing to do on the phone: this is repository tooling.

Pass:

- `node scripts/ship.mjs <branch>` prints "auto-merge on for pull request N" (or one line saying why
  not, e.g. the repository has not allowed auto-merge) and the pull request merges once checks pass.
- `scripts/new-worktree.sh ../wt-x chore/x` prints "node_modules linked" in seconds when the
  lock file matches the main checkout's install, otherwise runs `npm ci`.
- `scripts/disk-guard.sh` prints nothing; `git config core.bare` on the main checkout stays `false`.
