#!/usr/bin/env python3
"""Claude Code PreToolUse hook: the project's checkable rules, enforced instead of written down.

Silent when a call is fine. Blocks with exit 2 and one line on stderr, or asks the owner
(permissionDecision "ask") for things only the owner may approve, unless the owner's own message in
this session already approved that kind of step (owner_approved). Commands are parsed like a shell
(quotes, heredocs, ;, &&, |, $(...)), so text inside a commit message or a grep pattern never
matches; only real commands do. Blind testing (docs/BLIND-TESTING.md) is guarded too: see blind_check below.
Tests: __tests__/claude-guard-test.ts.
"""
import json
import os
import re
import shlex
import subprocess
import sys

# A blank new message (SENDTO with a bare "sms:" and no extras, so no recipient and nothing can be
# sent): the voice keyboard test types there (owner's go-ahead, 30 Nov 2026).
BLANK_SMS = re.compile(r'action\.SENDTO\b.*(^|\s)-d\s+[\'"]?sms:[\'"]?(\s|$)')
APP = 'app.ondevice.sidekick'
RULE_FILES = {'CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', 'AGENT.md', 'GEMINI.md',
              '.cursorrules', '.windsurfrules', 'copilot-instructions.md'}
SEPARATORS = {';', '&', '&&', '|', '||', '|&', '(', ')', '\n', ';;'}
WRAPPERS = {'sudo', 'env', 'command', 'time', 'nohup', 'exec', 'nice', 'xargs'}


class Verdict(Exception):
    def __init__(self, kind, reason):
        super().__init__(reason)
        self.kind, self.reason = kind, reason


def deny(reason):
    raise Verdict('deny', reason)


def ask(reason, kind=None):
    v = Verdict('ask', reason)
    v.approval = kind
    raise v


# ---------- the owner's own go-ahead, in this session ----------

GO = r'\b(approved?|approving|go ahead|go for it|yes|ok(ay)?|do it|run it|start it|ship it|proceed)\b'
# What the owner's message must name for each kind of ask.
APPROVES = {
    'store': r'\b(builds?|release|ship|testflight|play)\b',
    'quickfix': r'\b(quick fix(es)?|eas update|updates?|ota)\b',
    'production': r'\bproduction\b',
}


def owner_texts(transcript):
    """What the owner typed in this session: user turns only, without tool results, hook or
    system text, or tags the harness adds."""
    out = []
    try:
        lines = open(transcript, encoding='utf-8').read().splitlines()
    except (OSError, TypeError):
        return out
    for line in lines:
        try:
            e = json.loads(line)
        except ValueError:
            continue
        if not isinstance(e, dict) or e.get('isMeta') or e.get('isCompactSummary'):
            continue
        texts = []
        if e.get('type') == 'user':
            c = (e.get('message') or {}).get('content')
            if isinstance(c, str):
                texts = [c]
            elif isinstance(c, list):
                if any(isinstance(p, dict) and p.get('type') == 'tool_result' for p in c):
                    continue
                texts = [p.get('text', '') for p in c if isinstance(p, dict) and p.get('type') == 'text']
        elif e.get('type') == 'attachment' and isinstance(e.get('attachment'), dict):
            a = e['attachment']
            if a.get('type') == 'queued_command' and isinstance(a.get('prompt'), str):
                texts = [a['prompt']]  # a message typed while a turn was running
        for t in texts:
            t = re.sub(r'<([a-z_-]+)[^>]*>.*?</\1>', ' ', t, flags=re.S)
            if t.strip() and not t.lstrip().startswith(('[SYSTEM', 'This session')):
                out.append(t)
    return out


def owner_approved(kind, transcript):
    """The owner already said go ahead in this session (\"I approve that build now\"), so the step
    runs without asking again. A go-ahead for a build is one to ship it: build, submit for review
    and go live in production, or a quick fix when an update is enough; so any approved kind
    covers them all."""
    if not kind:
        return False
    need = '|'.join(APPROVES.values())
    return any(re.search(GO, t, re.I) and re.search(need, t, re.I) for t in owner_texts(transcript))


def lock_dir():
    return os.environ.get('SIDEKICK_PHONE_LOCK') or f'/tmp/claude-{os.getuid()}/sidekick-phone.lock'


# ---------- shell parsing ----------

HEREDOC = re.compile(r"<<-?[ \t]*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1[^\n]*\n(.*?)\n[ \t]*\2[ \t]*(?=\n|$)", re.S)


def segments(cmd, strip=True):
    """Simple commands (lists of words) in a shell command line."""
    cmd = HEREDOC.sub(lambda m: m.group(0).split('\n', 1)[0], cmd)  # drop heredoc bodies (data)
    lex = shlex.shlex(cmd, posix=True, punctuation_chars='();<>|&\n')
    lex.whitespace = ' \t\r'
    lex.whitespace_split = True
    try:
        tokens = list(lex)
    except ValueError:  # unbalanced quotes: let the shell report it
        return []
    out, cur, skip_next = [], [], False
    for t in tokens:
        if skip_next:  # target of a redirection
            skip_next = False
            continue
        if t in SEPARATORS or (t and set(t) <= set(';&|()\n')):
            if cur:
                out.append(cur)
            cur = []
        elif t and set(t) <= set('<>&'):
            skip_next = True
        else:
            cur.append(t)
    if cur:
        out.append(cur)
    return [strip_prefix(s) if strip else s for s in out if strip_prefix(s)]


def strip_prefix(words):
    """Drops VAR=value, sudo/env/timeout N and npx/bunx (with their flags) before the program."""
    w = list(words)
    while w:
        if re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', w[0]):
            w.pop(0)
        elif w[0] in WRAPPERS:
            w.pop(0)
            while w and w[0].startswith('-'):
                w.pop(0)
        elif w[0] == 'timeout':
            w.pop(0)
            while w and (w[0].startswith('-') or re.match(r'^\d', w[0])):
                w.pop(0)
        elif os.path.basename(w[0]) in ('npx', 'bunx', 'pnpx'):
            w.pop(0)
            while w and w[0].startswith('-'):
                flag = w.pop(0)
                if flag in ('-p', '--package') and w:
                    w.pop(0)
        else:
            break
    return w


def prog(words):
    p = os.path.basename(words[0])
    return re.sub(r'@[^/]*$', '', p) if not p.startswith('@') else p


def inner_shells(words):
    """`bash -c '...'`: the quoted script is checked too."""
    if prog(words) in ('bash', 'sh', 'zsh', 'dash') and '-c' in words:
        i = words.index('-c')
        if i + 1 < len(words):
            return segments(words[i + 1])
    return []


# ---------- rules for each simple command ----------

# Builds on EAS's servers use the free plan's monthly build quota (it ran out, 30 Nov 2026; the owner
# never pays): every build runs on the machine itself (--local), the stores' on GitHub's runners
# (release.yml). Expo Workflows and re-signing run on EAS too. __tests__/no-cloud-builds-test.ts
# checks the same in the workflows and scripts.
CLOUD_ONLY = {'build:dev', 'build:resign', 'build:internal', 'workflow:run'}


def check_eas(w):
    if len(w) < 2:
        return
    sub = w[1]
    local = any(a == '--local' or a.startswith('--local=') for a in w[2:])
    if (sub == 'build' and not local) or sub in CLOUD_ONLY:
        deny("No EAS cloud builds (they use the free plan's build quota): build with "
             "`eas build --local`; store builds: 'gh workflow run release.yml -f track=alpha' "
             "(built on GitHub's runners).")
    if sub in ('build', 'submit'):
        if not any(flag_value(w[2:], ('--profile', '-e'), p) for p in ('development', 'preview')):
            deny("Store builds go through 'gh workflow run release.yml -f track=alpha' (both stores "
                 "from one commit). Phone test builds: local gradle or --profile preview --local.")
    if sub.startswith('update') and to_production(w[2:]):
        ask('Publishes a quick fix to every user (production channel): needs the owner\'s OK.', 'quickfix')


def flag_value(args, flags, value):
    """True when one of flags is given value (`--flag value` or `--flag=value`)."""
    for i, a in enumerate(args):
        name, eq, val = a.partition('=')
        if name in flags and ((eq and val == value) or (not eq and args[i + 1:i + 2] == [value])):
            return True
    return False


def to_production(args):
    return flag_value(args, ('--channel', '--branch', '--destination-channel', '--destination-branch'), 'production')


def check_release_sh(w):
    if '--real' not in w or len(w) < 2:
        return
    sub = w[1]
    if sub == 'ship':
        deny("Store builds go through 'gh workflow run release.yml -f track=alpha' (both stores "
             "from one commit), not scripts/release.sh ship.")
    if sub == 'promote' and flag_value(w[2:], ('--to',), 'production'):
        ask('Promotes a release to production on Google Play: needs the owner\'s OK.', 'production')
    if sub == 'update' and not flag_value(w[2:], ('--channel',), 'preview'):
        ask('Publishes a quick fix to every user (production channel): needs the owner\'s OK.', 'quickfix')


def check_gh(w):
    store = "Store build for Google Play and the App Store: needs the owner's OK."
    if len(w) >= 4 and w[1] == 'workflow' and w[2] == 'run' and re.fullmatch(r'release(\.ya?ml)?', w[3]):
        ask(store, 'store')
    # The same through the REST API (cloud sessions, scripts/checks.mjs).
    if len(w) >= 3 and w[1] == 'api' and any(
            re.search(r'actions/workflows/release(\.ya?ml)?/dispatches', a) for a in w[2:]):
        ask(store, 'store')
    check_gh_other_repo(w)


OWN_REPO = 'robert-whiteley/sidekick'
API_WRITE_FLAGS = {'-f', '-F', '--field', '--raw-field', '--input'}


def check_gh_other_repo(w):
    """This project changes nothing in other repositories (ledger proc-repo-isolation): a REST call
    that writes (POST, PUT, PATCH, DELETE, or fields that make it a POST) to a repository other
    than this one is refused. Reading another repository stays allowed."""
    if len(w) < 3 or w[1] != 'api':
        return
    method = None
    writes = False
    path = None
    i = 2
    while i < len(w):
        a = w[i]
        if a in ('-X', '--method') and i + 1 < len(w):
            method = w[i + 1].upper()
            i += 2
            continue
        if a.startswith('--method='):
            method = a.split('=', 1)[1].upper()
        elif a in API_WRITE_FLAGS:
            writes = True
            i += 2
            continue
        elif not a.startswith('-') and path is None:
            path = a
        i += 1
    if path is None:
        return
    m = re.match(r'/?repos/([^/\s]+)/([^/?\s]+)', path)
    if not m or f'{m.group(1)}/{m.group(2)}'.lower() == OWN_REPO:
        return
    if method in ('POST', 'PUT', 'PATCH', 'DELETE') or (method is None and writes):
        deny(f'This project changes nothing in other repositories ({m.group(1)}/{m.group(2)}): '
             f'only {OWN_REPO} may be written to.')


def check_ship(w):
    """scripts/ship.mjs starts release.yml itself when given --release (its own gh call is not
    seen here), so the same question is asked when the command is run."""
    if '--release' in w and any(re.search(r'(^|/)ship\.mjs$', a) for a in w[:3]):
        ask("Store build for Google Play and the App Store: needs the owner's OK.", 'store')


def check_package_add(p, w):
    if len(w) < 2:
        return
    sub = w[1]
    pkgs = [a for a in w[2:] if not a.startswith('-')]
    if '-g' in w or '--global' in w:
        return
    if (p == 'npm' and sub in ('install', 'i', 'add', 'in', 'isntall') and pkgs) or \
       (p in ('yarn', 'pnpm', 'bun') and sub == 'add'):
        deny('Add packages with `npx expo install <pkg>` (SDK-compatible versions; dev tools: '
             '`npx expo install <pkg> -- --save-dev`).')


def check_git(w):
    args = w[1:]
    sub_i = 0
    while sub_i < len(args) and args[sub_i].startswith('-'):
        if args[sub_i] == '-c' and sub_i + 1 < len(args):
            if re.match(r'core\.hookspath(=|$)', args[sub_i + 1], re.I):
                deny('The commit hook must run (no core.hooksPath override).')
            sub_i += 2
        elif args[sub_i].startswith('--config-env') and re.search(r'core\.hookspath', ' '.join(args[sub_i:sub_i + 2]), re.I):
            deny('The commit hook must run (no core.hooksPath override).')
            sub_i += 1
        elif args[sub_i] in ('-C', '--git-dir', '--work-tree'):
            sub_i += 2
        else:
            sub_i += 1
    if sub_i >= len(args):
        return
    sub, rest = args[sub_i], args[sub_i + 1:]
    if sub == 'commit':
        takes_value = {'-m', '--message', '-F', '--file', '-C', '-c', '--author', '--date', '-t',
                       '--template', '--fixup', '--squash', '--trailer', '--cleanup'}
        i = 0
        while i < len(rest):
            a = rest[i]
            if a == '--no-verify' or (re.fullmatch(r'-[a-zA-Z]+', a) and 'n' in a[1:]
                                      and not a.startswith(('-m', '-F', '-C', '-c', '-t'))):
                deny('The commit hook must run (no --no-verify); fix what it reports.')
            if a == '--':
                break
            i += 2 if a in takes_value else 1
    if sub == 'config' and any(re.fullmatch(r'core\.hookspath', a, re.I) for a in rest) \
            and not {'--get', '--get-all', '--unset', '--unset-all', '--list', '-l'} & set(rest):
        deny('The commit hook must run (no core.hooksPath override).')
    if sub == 'push' and '--no-verify' in rest:
        deny('The push hook must run (no --no-verify); fix what it reports.')


def check_rm(w, cwd, roots):
    targets = [a for a in w[1:] if not a.startswith('-')]
    for t in targets:
        if any(c in t for c in '$`'):
            continue  # variables: can't tell statically
        path = os.path.realpath(os.path.join(cwd, os.path.expanduser(t)))
        if not any(path == r or path.startswith(r.rstrip('/') + '/') for r in roots):
            ask(f'Deletes {t} outside the project: only with the owner\'s OK (report the space instead).')


ADB_OK = {'devices', 'connect', 'disconnect', 'mdns', 'version', 'kill-server', 'start-server',
          'pair', 'get-state', 'get-serialno', 'wait-for-device', 'reconnect', 'help', 'forward', 'reverse'}
ADB_GLOBAL_WITH_VALUE = {'-s', '-t', '-H', '-P', '-L'}


def is_adb(word):
    return bool(re.fullmatch(r'adb(\.exe)?', os.path.basename(word))) or \
        bool(re.fullmatch(r'\$\{?ADB\}?', word))


def check_adb(w):
    args = w[1:]
    i = 0
    while i < len(args) and args[i].startswith('-'):
        i += 2 if args[i] in ADB_GLOBAL_WITH_VALUE else 1
    if i >= len(args):
        return
    sub, rest = args[i], args[i + 1:]
    if sub in ADB_OK or re.fullmatch(r'\$[@*]|\$\{[@*]\}', sub):
        return  # `adb "$@"` in a wrapper: the caller's arguments are checked where they are given
    if sub == 'uninstall':
        deny('Never uninstall Sidekick from the test phone (it holds models and test state).')
    if sub in ('reboot', 'root', 'unroot', 'remount', 'disable-verity', 'sideload'):
        deny(f'adb {sub} would lock the phone behind the owner\'s PIN or change the system.')
    if not os.path.isdir(lock_dir()):
        deny('Take the phone first: scripts/phone-lock.sh take <your-name> (one agent at a time).')
    if sub in ('shell', 'exec-out'):
        script = ' '.join(rest)
        for s in segments(script) or ([rest] if rest else []):
            check_phone_shell(s)


PERSONAL_URIS = re.compile(r'content://(sms|mms|mms-sms|contacts|com\.android\.contacts|call_log|'
                           r'media|com\.android\.calendar|calendar|telephony|gmail)', re.I)


def check_phone_shell(w):
    p = os.path.basename(w[0])
    args = w[1:]
    text = ' '.join(args)
    if p == 'input':
        deny('Phone input goes through scripts/phone-input.sh (checks Sidekick is in front first).')
    if p == 'pm' and args and args[0] in ('clear', 'uninstall', 'disable', 'disable-user', 'hide', 'suspend'):
        deny('Never clear, uninstall or disable apps on the test phone.')
    if p == 'svc' and re.search(r'(wifi|data|bluetooth)\s+disable', text):
        deny('Never turn Wi-Fi/data off (kills adb). Offline tests: block only Sidekick '
             '(cmd connectivity set-package-networking-enabled false ' + APP + ').')
    if p == 'cmd':
        if re.search(r'^wifi\s+set-wifi-enabled\s+disabled|^connectivity\s+airplane-mode\s+enable', text):
            deny('Never turn Wi-Fi off or airplane mode on (kills adb). Block only Sidekick instead.')
        if re.search(r'^connectivity\s+set-package-networking-enabled\s+\w+\s+(\S+)', text):
            pkg = re.search(r'set-package-networking-enabled\s+\w+\s+(\S+)', text).group(1)
            if pkg != APP:
                deny('Only Sidekick\'s own networking may be switched off.')
        if re.match(r'^(notification|statusbar)\b', text):
            deny('Leave notifications, Do Not Disturb and the status bar alone.')
    if p == 'settings' and args[:1] == ['put']:
        if re.search(r'airplane_mode_on|wifi_on|zen_mode|mobile_data|bluetooth_on', text):
            deny('Leave airplane mode, Wi-Fi, data and Do Not Disturb as they are.')
    if p == 'content' or PERSONAL_URIS.search(text):
        deny('Never read personal data on the phone (messages, contacts, photos, calendars).')
    if p == 'am' and args and args[0] in ('start', 'start-activity', 'startservice', 'start-foreground-service', 'broadcast'):
        if re.search(r'android\.intent\.action\.(SEND|SENDTO|SEND_MULTIPLE|CALL|DIAL|VIEW)\b', text) \
                and APP not in text and not re.search(r'(^|\s)-d\s+[\'"]?sidekick:', text) \
                and not (BLANK_SMS.search(text) and not re.search(r'\s--?e[sila]*\s|address', text)):
            deny('Never send, draft, call or open things outside Sidekick from adb.')
        comps = re.findall(r'(?:^|\s)-n\s+(\S+)', text) + re.findall(r'(?:^|\s)-p\s+(\S+)', text)
        for c in comps:
            if not c.startswith(APP):
                deny('Only Sidekick may be started on the test phone.')
    if p == 'monkey':
        m = re.search(r'-p\s+(\S+)', text)
        if not m or m.group(1) != APP:
            deny('monkey only with -p ' + APP + '.')
    if p == 'rm':
        for t in [a for a in args if not a.startswith('-')]:
            if not (t.startswith('/data/local/tmp/') or re.search(r'(^|/)(sk[_-]|sidekick)', t, re.I)):
                ask(f'Deletes {t} on the phone: only test files Sidekick agents made (sk_*, '
                    f'/data/local/tmp). Owner\'s OK needed.')


BYPASS_ENV = re.compile(r'^(HUSKY(_SKIP_HOOKS)?=(0|1)|SKIP_HOOKS=|SKIP_SIMPLE_GIT_HOOKS=|'
                        r'LEFTHOOK=0|GIT_CONFIG_(COUNT|KEY_\d+|PARAMETERS)=)', re.I)


def check_bypass_env(cmd):
    """HUSKY=0 git commit, GIT_CONFIG_KEY_0=core.hooksPath ...: env prefixes that skip the hook."""
    for s in segments(cmd, strip=False):
        for t in s:
            if not re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', t):
                break
            if BYPASS_ENV.match(t) and (not t.upper().startswith('GIT_CONFIG_') or 'hookspath' in ' '.join(s).lower()):
                deny('The commit hook must run (no HUSKY=0 or config-env bypass).')


# ---------- scripts that run adb: the same rules apply to what is inside the file ----------
#
# `bash x.sh`, `./x.sh`, `source x.sh`, `python3 x.py`, `node x.mjs`: the command line shows only
# the file name, so the file is read (and the files it sources or runs, MAX_DEPTH levels deep) and
# its adb commands are held to the rules above. The repo's own phone scripts are trusted by name
# when git says they are the committed ones: phone-input.sh, for one, is the sanctioned wrapper
# around `adb shell input`.

TRUSTED_SCRIPTS = {'phone-input.sh', 'phone-lock.sh', 'phone.sh', 'android-emu.sh', 'play-apk.mjs'}
MAX_SCRIPT = 256 * 1024
MAX_DEPTH = 3
SHELL_PROGS = {'bash', 'sh', 'zsh', 'dash', 'ksh'}
ADB_MENTION = re.compile(r'(?<![\w-])adb(\.exe)?(?![\w])|\$\{?ADB\b', re.I)
SHELL_KEYWORDS = {'{', '}', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', 'time', 'function'}
SCRIPT_EXT = {'.sh': 'sh', '.bash': 'sh', '.zsh': 'sh', '.py': 'py', '.js': 'js', '.mjs': 'js',
              '.cjs': 'js', '.ts': 'js'}


def git_out(root, *args):
    try:
        r = subprocess.run(['git', '-C', root, *args], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout.strip() if r.returncode == 0 else None


def trusted_script(real):
    """One of the repo's own phone scripts, as committed: same repository (any worktree of it) as
    this guard, a file directly in scripts/, tracked, and not changed since HEAD."""
    if os.path.basename(real) not in TRUSTED_SCRIPTS:
        return False
    d = os.path.dirname(real)
    if os.path.basename(d) != 'scripts':
        return False
    mine = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
    common = git_out(d, 'rev-parse', '--path-format=absolute', '--git-common-dir')
    ours = git_out(mine, 'rev-parse', '--path-format=absolute', '--git-common-dir')
    if not common or common != ours:
        return False
    name = os.path.basename(real)
    return git_out(d, 'ls-files', '--error-unmatch', '--', name) is not None and \
        subprocess.run(['git', '-C', d, 'diff', '--quiet', 'HEAD', '--', name],
                       capture_output=True, timeout=10).returncode == 0


def mentions_adb_in_file(path):
    """Streams the file, so a huge one is judged without loading it. None: could not read it."""
    try:
        with open(path, 'rb') as f:
            tail = b''
            while True:
                chunk = f.read(1 << 16)
                if not chunk:
                    return False
                if ADB_MENTION.search((tail + chunk).decode('utf-8', 'replace')):
                    return True
                tail = chunk[-16:]
    except OSError:
        return None


def read_script(path):
    """The file's text, or None when it is fine to skip (too large or unreadable, no adb in it).
    Too large or unreadable scripts that may run adb are refused."""
    try:
        size = os.path.getsize(path)
        if size <= MAX_SCRIPT:
            with open(path, 'rb') as f:
                return f.read().decode('utf-8', 'replace')
    except OSError:
        deny(f'Cannot read {path} to check its adb commands: run adb commands directly instead.')
    m = mentions_adb_in_file(path)
    if m is None:
        deny(f'Cannot read {path} to check its adb commands: run adb commands directly instead.')
    if m:
        deny(f'{path} is too large (over {MAX_SCRIPT // 1024} KB) to check and it runs adb: '
             'keep the adb commands in a small script, or run them directly.')
    return None


def file_kind(path):
    ext = SCRIPT_EXT.get(os.path.splitext(path)[1].lower())
    if ext:
        return ext
    try:
        with open(path, 'rb') as f:
            head = f.read(200)
    except OSError:
        return None
    if not head.startswith(b'#!'):
        return None
    line = head.split(b'\n', 1)[0].decode('utf-8', 'replace')
    if re.search(r'python', line):
        return 'py'
    if re.search(r'\b(node|bun|deno|tsx)\b', line):
        return 'js'
    return 'sh'


def script_target(w):
    """(kind, file) for a simple command that runs a script file, (kind, None) for inline code,
    else None. kind: sh, py or js; kind 'auto' decides from the file."""
    p = prog(w)
    args = w[1:]
    if p in SHELL_PROGS or p in ('source', '.'):
        i = 0
        while i < len(args) and args[i].startswith('-'):
            if args[i] == '-c':
                return None  # inline: inner_shells checks it
            i += 2 if args[i] in ('-o', '-O', '--rcfile', '--init-file') else 1
        return ('sh', args[i] if i < len(args) else None)
    if re.fullmatch(r'python[\d.]*', p):
        i = 0
        while i < len(args) and args[i].startswith('-'):
            if args[i] == '-c' and i + 1 < len(args):
                return ('py-inline', args[i + 1])
            if args[i] == '-m':
                return None
            i += 2 if args[i] in ('-W', '-X') else 1
        return ('py', args[i] if i < len(args) else None)
    if p in ('node', 'nodejs', 'bun', 'deno', 'tsx', 'ts-node'):
        i = 0
        while i < len(args) and (args[i].startswith('-') or args[i] == 'run'):
            if args[i] in ('-e', '--eval', '-p', '--print') and i + 1 < len(args):
                return ('js-inline', args[i + 1])
            i += 2 if args[i] in ('-r', '--require', '--import', '--loader') else 1
        return ('js', args[i] if i < len(args) else None)
    if '/' in w[0] and not w[0].endswith('/'):
        return ('auto-path', w[0])  # `./x.sh`: a script only if the file is one (see run_path)
    return None


SH_VALUE = r'"([^"$`\\\n]*)"|\'([^\'\n]*)\'|([^\s"\'$`\\;&|()<>]+)'


def assignments(text, quoted=SH_VALUE, eq='='):
    """Plain NAME=value assignments in a script (a name given two different values is left out)."""
    found = {}
    for m in re.finditer(r'(?m)^[ \t]*(?:export[ \t]+|local[ \t]+|readonly[ \t]+)?([A-Za-z_]\w*)' + eq + '(?:' + quoted + ')',
                         text):
        val = next((g for g in m.groups()[1:] if g is not None), None)
        if val is None or val == '':
            continue
        if found.get(m.group(1), val) != val:
            found[m.group(1)] = None
        else:
            found[m.group(1)] = val
    return {k: v for k, v in found.items() if v}


def substitute(text, vals):
    for n, v in vals.items():
        for f in (r'\$\{' + n + r'\}', r'\$' + n + r'(?!\w)'):
            text = re.sub(f, lambda _m, v=v: v, text)
    return text


def adb_aliases(text):
    """Names of shell functions and variables that run adb (`A() { adb -s X "$@"; }`, `PH=adb`)."""
    names = set()
    for m in re.finditer(r'(?m)^[ \t]*(?:function[ \t]+)?([A-Za-z_]\w*)[ \t]*(?:\(\))?[ \t]*\{(.{0,300})', text, re.S):
        if ADB_MENTION.search(m.group(2)) and not m.group(1) in SHELL_KEYWORDS:
            names.add(m.group(1))
    for m in re.finditer(r'(?m)^[ \t]*(?:export[ \t]+)?([A-Za-z_]\w*)=(.*)$', text):
        if re.search(r'(?<![\w-])adb(\.exe)?(?![\w])', m.group(2)):
            names.add('$' + m.group(1))
    return names


def script_segments(text):
    text = re.sub(r'\\\r?\n', ' ', text)
    out = []
    for s in segments(text):
        while s and s[0] in SHELL_KEYWORDS:
            s = s[1:]
        s = strip_prefix(s)
        if s:
            out.append(s)
    return out


def heredoc_phone_shell(text):
    """`adb shell <<EOF ... EOF`: the body is typed into the phone's shell."""
    for m in HEREDOC.finditer(text):
        head = text[text.rfind('\n', 0, m.start()) + 1:m.start()] + m.group(0).split('\n', 1)[0]
        if re.search(r'(^|[\s;&|(])(adb(\.exe)?|\$\{?ADB\}?)\s[^\n]*\bshell\b', head):
            for s in segments(m.group(3)):
                check_phone_shell(s)


def scan_shell(text):
    heredoc_phone_shell(text)
    text = substitute(text, assignments(text))
    names = adb_aliases(text)
    for s in script_segments(text):
        for w in [s] + [x for x in inner_shells(s)]:
            if is_adb(w[0]) or w[0] in names or re.fullmatch(r'\$\{?(\w+)\}?', w[0]) and \
                    '$' + re.fullmatch(r'\$\{?(\w+)\}?', w[0]).group(1) in names:
                check_adb(w)


def scan_code(text):
    """Python / JS: every adb call is found as the words around an adb or `shell` word (argument
    lists, command strings, template strings), then judged like a typed command."""
    vals = assignments(text.replace('const ', '').replace('let ', '').replace('var ', ''),
                       r'"([^"$`\\\n{}]*)"|\'([^\'\n{}]*)\'', r'[ \t]*=[ \t]*')
    text = re.sub(r'\$?\{(\w+)\}', lambda m: vals.get(m.group(1), m.group(0)), text)
    text = re.sub(r'\+\s*', ' ', text)
    for m in re.finditer(r'(?<![\w-])adb(\.exe)?(?![\w])|\$\{?ADB\b|\bADB\b|(?<![\w.-])(shell|exec-out)(?![\w])',
                         text, re.I):
        depth, need = 0, 0
        for c in reversed(text[max(0, m.start() - 600):m.start()]):  # brackets still open here
            if c in ')]}':
                need += 1
            elif c in '([{':
                if need:
                    need -= 1
                else:
                    depth += 1
        j = m.start()
        while j < len(text) and j - m.start() < 600:
            c = text[j]
            depth += c in '([{' and 1 or (c in ')]}' and -1) or 0
            if (c == '\n' and depth <= 0 and j > m.start()) or c == ';':
                break
            j += 1
        words = re.sub(r'[\[\](){},\'"`]', ' ', text[m.start():j]).split()
        if not words:
            continue
        k = next((i for i, x in enumerate(words) if x in ('shell', 'exec-out')), None)
        if k is not None and k < 6:
            args = words[k:]
            if args[0] in ('shell', 'exec-out'):
                check_adb(['adb'] + args)
        elif is_adb(words[0]) or words[0].upper() == 'ADB':
            check_adb(['adb'] + words[1:])


def find_script(arg, dirs):
    p = os.path.expanduser(arg)
    for c in ([p] if os.path.isabs(p) else [os.path.join(d, p) for d in dirs]):
        if os.path.isfile(c):
            return c
    return None


def scan_script(path, kind, depth, seen, dirs):
    real = os.path.realpath(path)
    if real in seen:
        return
    seen.add(real)
    if trusted_script(real):
        return
    if depth > MAX_DEPTH:
        m = mentions_adb_in_file(real)
        if m or m is None:
            deny(f'{path} is sourced or run too many levels deep to check and it may run adb: '
                 'run the adb commands directly.')
        return
    text = read_script(real)
    if text is None:
        return
    kind = file_kind(real) if kind == 'auto' else kind
    if kind in ('py', 'js'):
        if ADB_MENTION.search(text):
            scan_code(text)
        return
    scan_shell(text)
    here = [os.path.dirname(real), os.path.dirname(os.path.dirname(real))] + dirs
    mentions = bool(ADB_MENTION.search(text))
    text = substitute(text, assignments(text))
    for s in script_segments(text):
        for w in [s] + inner_shells(s):
            t = script_target(w)
            if not t or not t[1] or t[0].endswith('inline'):
                continue
            nested(t, here, depth, seen, dirs, mentions)


def nested(t, here, depth, seen, dirs, parent_mentions):
    kind, arg = t
    if kind == 'auto-path':
        kind = 'auto'
        f = find_script(arg, here)
        if not f or not file_kind(f):
            return
    found = find_script(arg, here) if '$' not in arg and '`' not in arg else \
        (find_script(arg.rsplit('/', 1)[-1], here) if '/' in arg and '$' not in arg.rsplit('/', 1)[-1] else None)
    if found:
        scan_script(found, kind, depth + 1, seen, dirs)
    elif parent_mentions and '$' not in arg and '`' not in arg:
        deny(f'Cannot read {arg} (run by a script that uses adb) to check its adb commands.')


def command_script_dirs(cmd, cwd):
    """Where a relative script path may point: the working directory, and any `cd` in the command."""
    dirs = [cwd]
    for s in segments(cmd):
        if s[0] == 'cd' and len(s) > 1 and '$' not in s[1]:
            dirs.append(os.path.join(dirs[-1], os.path.expanduser(s[1])))
        elif s[0] in ('pushd',) and len(s) > 1 and '$' not in s[1]:
            dirs.append(os.path.join(dirs[-1], os.path.expanduser(s[1])))
    proj = os.environ.get('CLAUDE_PROJECT_DIR')
    return dirs + ([proj] if proj else [])


def check_script_run(w, cmd, cwd, seen):
    """A simple command that runs a local script (or inline python/node code): its adb commands."""
    t = script_target(w)
    if not t:
        return
    kind, arg = t
    if kind.endswith('inline'):
        if ADB_MENTION.search(arg or ''):
            scan_code(arg)
        return
    if not arg:  # stdin: `bash <<EOF`, `bash < x.sh`
        m = re.search(r'(?:^|[\s;&|(])' + re.escape(os.path.basename(w[0])) + r'\b[^;&|\n]*?<(?!<)\s*([^\s;&|<>]+)', cmd)
        if m and kind in ('sh', 'py', 'js'):
            arg = m.group(1).strip('\'"')
        else:
            for h in HEREDOC.finditer(cmd):
                if ADB_MENTION.search(h.group(3)):
                    scan_shell(h.group(3)) if kind == 'sh' else scan_code(h.group(3))
            return
    arg = substitute(arg, assignments(cmd))
    dirs = command_script_dirs(cmd, cwd)
    if '$' in arg or '`' in arg:
        if ADB_MENTION.search(HEREDOC.sub('', cmd)) or any(ADB_MENTION.search(h.group(3)) for h in HEREDOC.finditer(cmd)):
            deny('Cannot tell which script file this runs (variable in the path), and the command uses adb: '
                 'give the script path plainly.')
        return
    found = find_script(arg, dirs)
    if kind == 'auto-path':
        if found and file_kind(found):
            scan_script(found, 'auto', 0, seen, dirs)
        return  # an ordinary program, or a file that is not a script
    if found:
        scan_script(found, kind, 0, seen, dirs)
        return
    # Not there yet: the same command may be writing it (`cat > x.sh <<EOF ... EOF; bash x.sh`).
    bodies = [h.group(3) for h in HEREDOC.finditer(cmd)]
    for b in bodies:
        if ADB_MENTION.search(b):
            scan_shell(b)
            scan_code(b)
    if ADB_MENTION.search(HEREDOC.sub('', cmd)) and not bodies:
        deny(f'Cannot read {arg} to check its adb commands (not there when this command starts): '
             'write the script file first, in its own command, or run the adb commands directly.')


def check_command(cmd, cwd, roots):
    check_written(redirect_targets(cmd), cwd, cmd)
    check_bypass_env(cmd)
    heredoc_phone_shell(cmd)
    seen = set()
    todo = segments(cmd)
    while todo:
        w = todo.pop(0)
        todo.extend(inner_shells(w))
        check_script_run(w, cmd, cwd, seen)
        if prog(w) in ('bash', 'sh', 'zsh', 'dash') and '-c' in w and w.index('-c') + 1 < len(w):
            check_written(redirect_targets(w[w.index('-c') + 1]), cwd, cmd)
        check_written(write_targets(cmd, w), cwd, cmd)
        p = prog(w)
        if p in ('bash', 'sh', 'zsh', 'dash', 'source', '.') and len(w) > 1 and not w[1].startswith('-'):
            todo.append(w[1:])  # bash scripts/release.sh ...
            continue
        if p in ('eas', 'eas-cli'):
            check_eas(w)
        elif p == 'release.sh' or w[0].endswith('scripts/release.sh'):
            check_release_sh(w)
        elif p == 'gh':
            check_gh(w)
        elif p in ('node', 'ship.mjs'):
            check_ship(w)
        elif p in ('npm', 'yarn', 'pnpm', 'bun'):
            check_package_add(p, w)
        elif p == 'git':
            check_git(w)
        elif p == 'rm':
            check_rm(w, cwd, roots)
        elif is_adb(w[0]):
            check_adb(w)


# ---------- blind testing: an accidental-tuning guard, not a security boundary ----------
# docs/BLIND-TESTING.md. Cases and transcripts (blind/cases, blind/runs) are hidden from sessions that
# fix things, so nobody tunes to them. A session that writes the cases (file .blind-role in the project
# folder, git-ignored) is kept from reading the app's internals, so the cases are written blind. Neither
# stops a determined reader; both stop the accident (a grep that lands on a case, a read of a prompt).

HIDDEN_BLIND = re.compile(r'(^|/)blind/(cases|runs)(/|$)')
HIDDEN_GLOB = re.compile(r'blind/(cases|runs|\*)')
BLIND_WHY = ('blind/cases and blind/runs hold the hidden test cases and their transcripts: a session that fixes '
             'things must not read them, or it would tune to them. Read blind/findings/ instead (what failed, '
             'in other words), and fix the class of problem.')
# What a blind-role session may touch inside the project: nothing else is read (an allowlist, so a new
# internal folder is hidden too). The listed internals: src, bench, prompts, docs/requirements.yml,
# docs/retest, modules, android, ios, __tests__.
BLIND_OK_DIRS = ('blind', 'fastlane/metadata', '.claude')
BLIND_OK_FILES = {'README.md', 'store.config.json', '.blind-role', 'docs/BLIND-TESTING.md'}
BLIND_OK_SCRIPTS = re.compile(r'^scripts/(blind-|claude-guard)')
BLIND_WRITE_OK = ('blind', '.blind-role')
BLIND_SEARCH = {'rg', 'ag', 'ack', 'fd', 'find', 'tree', 'grep', 'egrep', 'fgrep'}
BLIND_GIT_READS = {'grep', 'show', 'cat-file', 'blame', 'diff', 'ls-files', 'ls-tree', 'archive'}


def blind_role(proj):
    return bool(proj) and os.path.exists(os.path.join(proj, '.blind-role'))


def blind_rel(path, cwd, proj):
    """path relative to the project folder, or None when it is outside it."""
    full = os.path.realpath(os.path.join(cwd, os.path.expanduser(path)))
    root = os.path.realpath(proj)
    if full == root:
        return ''
    return os.path.relpath(full, root) if full.startswith(root + os.sep) else None


def blind_allowed(rel, write=False):
    if rel is None:
        return True  # outside the project: not the app
    if write:
        return rel == '' or rel.split(os.sep)[0] in BLIND_WRITE_OK
    return (rel == '' or rel in BLIND_OK_FILES or any(rel == d or rel.startswith(d + '/') for d in BLIND_OK_DIRS)
            or bool(BLIND_OK_SCRIPTS.match(rel)))


def blind_deny_role(rel):
    top = rel.split(os.sep)[0]
    deny(f'Blind role: {top}/ is app internals ({rel}). The cases you write must come from what a user can see, '
         'not from the code or its prompts, or the tests only measure what the app already does. '
         'You may read blind/, the store listing (fastlane/metadata/) and the README. Describe the behaviour you want '
         'to test as a user would, and let the run show what the app does.')


def blind_check(tool, inp, cwd, proj):
    """Hidden cases and transcripts for everyone; internals hidden from the blind writer."""
    role = blind_role(proj)
    paths, globs, write = [], [], tool in ('Write', 'Edit', 'MultiEdit', 'NotebookEdit')
    if tool in ('Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit'):
        paths = [inp.get('file_path') or inp.get('notebook_path') or '']
    elif tool in ('Grep', 'Glob'):
        paths = [inp.get('path') or '']
        globs = [inp.get('glob') or '', inp.get('pattern') if tool == 'Glob' else '']
        if role and not inp.get('path'):
            deny('Blind role: search with an explicit path under blind/ (a search of the whole project reads '
                 'the app\'s code, which the blind writer must not see).')
    for g in filter(None, globs):
        if not role and HIDDEN_GLOB.search(g):
            deny(BLIND_WHY)
    for pth in filter(None, paths):
        full = os.path.realpath(os.path.join(cwd, os.path.expanduser(pth)))
        if not role and HIDDEN_BLIND.search(full + '/'):
            deny(BLIND_WHY)
        if role:
            rel = blind_rel(pth, cwd, proj)
            if not blind_allowed(rel, write):
                if write:
                    deny(f'Blind role: you only write under blind/ ({rel}); the app is not yours to change here.')
                blind_deny_role(rel)


def blind_check_command(cmd, cwd, proj):
    role = blind_role(proj)
    for w in segments(cmd):
        p = prog(w)
        words = [a for a in w[1:] if a and not re.search(r'\s', a)]  # prose (a message) has spaces: not a path
        skip = False
        paths = []
        for a in words:
            if skip:
                skip = False
                continue
            if a in ('-m', '--message', '-b', '--body', '-t', '--title'):
                skip = True
                continue
            if a.startswith('-') and '=' not in a:
                continue
            paths.append(a.split('=', 1)[1] if a.startswith('-') else a)
        for a in paths:
            if not role and HIDDEN_BLIND.search(a.strip('/') + '/') and not a.startswith('http'):
                deny(BLIND_WHY)
            if not role and HIDDEN_BLIND.search(os.path.join(cwd, a).replace('\\', '/') + '/') and os.path.exists(os.path.join(cwd, a)):
                deny(BLIND_WHY)
        if not role:
            continue
        top = set(os.listdir(os.path.realpath(proj)))
        writes = p in ('tee', 'touch', 'cp', 'mv', 'install', 'ln', 'mkdir', 'rm')
        explicit_ok = False
        for i, a in enumerate(paths):
            rel = blind_rel(a, cwd, proj)
            if not rel or rel.split(os.sep)[0] not in top:
                continue  # outside the project, the project itself, or not a path at all (a word)
            if not blind_allowed(rel, write=writes and i == len(paths) - 1):
                if writes and i == len(paths) - 1:
                    deny(f'Blind role: you only write under blind/ ({rel}); the app is not yours to change here.')
                blind_deny_role(rel)
            explicit_ok = True
        if p == 'git':
            sub = next((x for x in w[1:] if not x.startswith('-')), '')
            if sub in BLIND_GIT_READS or (sub == 'log' and any(x in ('-p', '--patch', '-S', '-G') for x in w)):
                spec = w[w.index('--') + 1:] if '--' in w else []
                if not spec or not all(blind_allowed(blind_rel(x, cwd, proj)) and blind_rel(x, cwd, proj) != '' for x in spec):
                    deny('Blind role: git ' + sub + ' would show the app\'s code. Name a path under blind/ after "--".')
        elif p in BLIND_SEARCH and not (p in ('grep', 'egrep', 'fgrep') and not any(x in w for x in ('-r', '-R', '--recursive', '-d'))):
            if not explicit_ok:
                deny('Blind role: search with an explicit path under blind/ (a search of the project reads the app\'s code).')
        elif p == 'gh' and 'api' in w:
            m = re.search(r'/contents/([^\s?]*)', ' '.join(w))
            if m and not blind_allowed(m.group(1).rstrip('/')):
                blind_deny_role(m.group(1))


# ---------- file edits ----------

def project_root_of(path):
    """The app's root (the folder with app.json) above path, if any."""
    d = os.path.dirname(path)
    while d and d != '/':
        if os.path.isfile(os.path.join(d, 'app.json')) and os.path.isfile(os.path.join(d, 'package.json')):
            return d
        d = os.path.dirname(d)
    return None


NOTE_FIX = 'make it a check script, a test or a hook that runs silently instead'
REASON = re.compile(r'not a script because:[ \t]*\S.{8,}', re.I)


def claude_home():
    return os.path.realpath(os.path.expanduser(os.environ.get('CLAUDE_CONFIG_DIR') or '~/.claude'))


def check_instruction_file(path, text=''):
    """Notes Claude would load in later sessions. In the repo: never. Claude's own memory and
    instruction files: only with a line saying why it can't be a script (Claude checks itself)."""
    path = os.path.realpath(path)
    home = claude_home()
    if path.startswith(home + '/'):
        rel = os.path.relpath(path, home)
        notes = re.match(r'^projects/[^/]+/memory/', rel) or rel in RULE_FILES or rel.startswith('rules/')
        if notes and not REASON.search(text or ''):
            deny(f"A note for later sessions ({rel}): first check whether it can be a silent script, "
                 f"test or hook, and if so {NOTE_FIX}. If it truly can't, put a line "
                 "'Not a script because: <reason>' in what you write.")
        return
    if not project_root_of(path):
        return  # outside the app (e.g. the owner's own files)
    if os.path.basename(path) in RULE_FILES or re.search(r'(^|/)\.(claude|cursor)/(rules|memory)/', path):
        deny(f'No auto-loaded rule files here: {NOTE_FIX}.')


def write_targets(cmd, w):
    """Files a simple command writes: tee, cp, mv, install, ln, touch (redirections are found separately)."""
    p = prog(w)
    args = [a for a in w[1:] if not a.startswith('-')]
    if p in ('tee', 'touch'):
        return args
    if p in ('cp', 'mv', 'install', 'ln') and len(args) >= 2:
        return [args[-1]]
    return []


def redirect_targets(cmd):
    cmd = HEREDOC.sub(lambda m: m.group(0).split('\n', 1)[0], cmd)
    try:
        lex = shlex.shlex(cmd, posix=False, punctuation_chars='();<>|&\n')
        lex.whitespace = ' \t\r'
        lex.whitespace_split = True
        toks = list(lex)
    except ValueError:
        return []
    out = []
    for i, t in enumerate(toks[:-1]):
        if t in ('>', '>>', '>|', '&>', '&>>') or re.fullmatch(r'\d?>>?', t):
            nxt = toks[i + 1].strip('\'"')
            if not re.match(r'^&?\d$', nxt) and nxt != '/dev/null':
                out.append(nxt)
    return out


def check_written(targets, cwd, text=''):
    for t in targets:
        if any(c in t for c in '$`'):
            continue  # variables: can't tell statically
        check_instruction_file(os.path.join(cwd, os.path.expanduser(t)), text)


def check_edit(path, text=''):
    if not path:
        return
    check_instruction_file(path, text)
    root = project_root_of(path)
    if not root:
        return
    rel = os.path.relpath(path, root)
    if rel.split(os.sep)[0] in ('ios', 'android'):
        deny(f'{rel.split(os.sep)[0]}/ is generated (prebuild): change app.json or a config '
                 'plugin in plugins/ instead.')


def main():
    try:
        data = json.load(sys.stdin)
    except ValueError:
        return 0
    tool = data.get('tool_name', '')
    inp = data.get('tool_input') or {}
    cwd = data.get('cwd') or os.getcwd()
    try:
        proj = os.environ.get('CLAUDE_PROJECT_DIR') or cwd
        blind_check(tool, inp, cwd, proj)
        if tool == 'Bash':
            blind_check_command(inp.get('command', ''), cwd, proj)
            roots = [os.path.realpath(r) for r in (proj, cwd, '/tmp', os.environ.get('TMPDIR', '/tmp'))]
            top = os.popen(f'git -C {shlex.quote(cwd)} rev-parse --show-toplevel 2>/dev/null').read().strip()
            if top:
                roots.append(os.path.realpath(top))
            check_command(inp.get('command', ''), cwd, roots)
        elif tool in ('Write', 'Edit', 'MultiEdit', 'NotebookEdit'):
            text = inp.get('content') or inp.get('new_string') or inp.get('new_source') or ''
            text += ''.join(e.get('new_string', '') for e in inp.get('edits') or [] if isinstance(e, dict))
            check_edit(inp.get('file_path') or inp.get('notebook_path') or '', text)
    except Verdict as v:
        if v.kind == 'ask' and owner_approved(getattr(v, 'approval', None), data.get('transcript_path')):
            return 0
        if v.kind == 'deny':
            print('Blocked: ' + v.reason, file=sys.stderr)
            return 2
        print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecision': 'ask',
                                                 'permissionDecisionReason': v.reason}}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
