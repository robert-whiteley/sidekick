# Retest: merged branches delete themselves (chore/prune-branches)

Nothing to do on the phone: this is a GitHub workflow (`prune-branches.yml`).

Pass: after a pull request is merged or closed, its branch is gone from the repository within a
minute or two (the "Prune branches" run prints `deleted <branch> …`). The weekly run's log lists
every branch it deleted and why each kept branch was kept.
