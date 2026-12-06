# Retest: merged branches delete themselves (chore/prune-branches)

**[CLOUD: prune-branches.yml]** Nothing to do on the phone: this is a GitHub workflow (`prune-branches.yml`).

Pass: the weekly "Prune branches" run (or one started by hand) lists every branch it deleted and
why each kept branch was kept. A merged pull request's branch is deleted by GitHub's own
"Automatically delete head branches" setting, not by this workflow.
