#!/usr/bin/env bash
# A rare backstop for a full disk, run after every Bash tool call (.claude/settings.json
# PostToolUse). Silent: it prints nothing, whatever happens, so nothing reaches a session.
#   - always: the main checkout's core.bare must be false (true breaks every worktree);
#   - under 5 GB free on the repository's volume: in the background, one at a time, hardlink the
#     identical files of all worktrees' node_modules (scripts/dedupe-node-modules.py) and clear
#     the jest and npm caches. A full run is tried again at most every 10 minutes.
# Nothing to do costs a few milliseconds. Settings for the tests: DISK_GUARD_MIN_GB (5),
# DISK_GUARD_MIN_AGE_MIN (10, age a cache file needs to be cleared), DISK_GUARD_FOREGROUND=1.
exec >/dev/null 2>&1
here=${BASH_SOURCE[0]%/*}
root=$(cd "$here/.." && pwd) || exit 0

# The common git dir without asking git (which refuses to run in a worktree while core.bare is true).
common=$root/.git
if [ -f "$root/.git" ]; then
  read -r _ gd <"$root/.git"
  case $gd in /*) ;; *) gd=$root/$gd ;; esac
  common=${gd%/worktrees/*}
fi
[ -d "$common" ] || exit 0

if [ "$(git --git-dir="$common" config --get core.bare)" = true ]; then
  git --git-dir="$common" config core.bare false
fi

min_kb=$((${DISK_GUARD_MIN_GB:-5} * 1048576))
read -r _ _ _ free _ < <(df -Pk "$root" | tail -n 1)
[ "${free:-0}" -lt "$min_kb" ] || exit 0

stamp=$common/disk-guard.stamp
printf -v now '%(%s)T' -1
last=0
read -r last <"$stamp" || true
[ $((now - ${last:-0})) -ge 600 ] || exit 0

if [ "${DISK_GUARD_FOREGROUND:-}" != 1 ]; then
  # Detached from the caller: its own session, no inherited pipes, never waited for.
  DISK_GUARD_FOREGROUND=1 setsid -f "${BASH_SOURCE[0]}" </dev/null || exit 0
  exit 0
fi

exec 9>"$common/disk-guard.lock"
flock -n 9 || exit 0
echo "$now" >"$stamp"

dirs=()
while read -r line; do
  case $line in "worktree "*) [ -d "${line#worktree }/node_modules" ] && dirs+=("${line#worktree }/node_modules") ;; esac
done < <(git --git-dir="$common" worktree list --porcelain)
[ ${#dirs[@]} -gt 0 ] && nice -n 19 python3 "$root/scripts/dedupe-node-modules.py" "${dirs[@]}"

age=${DISK_GUARD_MIN_AGE_MIN:-10}
find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'jest_*' -mmin "+$age" -exec rm -rf {} +
npmc=${npm_config_cache:-$HOME/.npm}/_cacache
[ -d "$npmc" ] && find "$npmc" -type f -mmin "+$age" -delete
exit 0
