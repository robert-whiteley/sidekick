# chore/fast-precommit: nothing to try on the phone

Tooling only. Check on a computer: a commit touching a few files runs the hook in well under a minute
(eslint, incremental tsc, jest on related tests with 2 workers). `git commit -n` and `HUSKY=0 git commit`
are refused in Claude sessions by scripts/claude-guard.py.
