# Retest: the release train (chore/ship-train)

Nothing to do on the phone: this is repository tooling (`scripts/ship.mjs --train`, CI and CodeQL
triggers).

Pass: `node scripts/ship.mjs --train <branch> <branch>... --dry-run` lists what would merge, which
branches are skipped and why, and the checks the union needs. A real run prints one train pull
request, one set of checks, then "merged train pull request N" and "closed #M ... merged in
train #N" for each included pull request.
