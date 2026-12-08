#!/usr/bin/env python3
"""Blind second grading of the Pixel answers (t01-t12, three apps).

  blind-pixel.py build      rubrics.json + answers.md + key.json (do not open key.json before grading)
  blind-pixel.py selftest   the anonymiser's own checks (run by jest)

Reads only the per-task answer .txt files. The rubric text is pulled out of the first grader's file
by field name (rubric/criteria/expected/prompt/question...) and nothing else is kept or printed.
"""
import json, random, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "pixel-results"
OUT = HERE / "blind"
GRADES_FILE = HERE / "results" / "pixel-2026-12-07-grades.json"
SEED = 20261207
LABELS = "ABCDEFG"
WANT = re.compile(r"rubric|criteria|expected|ideal|reference|prompt|question|instruction", re.I)

BRANDS = [
    (re.compile(r"\bGemini(?: Apps?| Auto)?\b", re.I), "the assistant"),
    (re.compile(r"\bChat ?GPT\b", re.I), "the assistant"),
    (re.compile(r"\bSidekick\b", re.I), "the assistant"),
    (re.compile(r"\bOpenAI\b", re.I), "the company"),
    (re.compile(r"\bGoogle\b", re.I), "the company"),
    (re.compile(r"\bBard\b", re.I), "the assistant"),
]
SELF_REF = re.compile(
    r"\bas an? (?:ai|a\.i\.|language model|large language model)(?: language model)?,?\s*"
    r"|\bi(?:'m| am) an? (?:ai|language model|large language model)[^.\n]*[.!]?\s*", re.I
)
# Interface text that is not part of any answer.
CHROME = {
    "menu", "offline", "copy", "read aloud", "share", "camera", "attach a file", "talk", "settings",
    "send", "edit", "cancel", "listen", "good response", "bad response", "redo options", "more options",
    "list of conversations", "new chat", "open sidebar", "microphone", "add attachments", "dictation",
    "attachment", "message", "edit menu", "navigation menu", "response complete", "start a voice conversation",
    "go to setting", "scroll to the latest message", "open chat", "close the answer", "navigate up",
    "listen in the background", "instructions only", "show conversation", "only hear what i say to the assistant",
    "show what is heard, here", "ask the assistant", "reply to the assistant",
}
CHROME_RE = re.compile(
    r"^(ask the assistant|reply to the assistant|the assistant isn't human.*|you haven't turned on.*|"
    r"offline: answers come only.*)$", re.I
)


def anonymise(text):
    """Strip app names, branding and self-references; return clean text."""
    out = []
    for line in text.replace("​", "").splitlines():
        line = SELF_REF.sub("", line)
        for rx, rep in BRANDS:
            line = rx.sub(rep, line)
        out.append(line.strip())
    return "\n".join(out)


def clean_answer(text, prompt=None):
    """Anonymise, drop interface chrome and repeated lines, keep what follows the prompt."""
    lines = anonymise(text).splitlines()
    if prompt:
        key = re.sub(r"\W+", " ", prompt).strip().lower()[:40]
        idx = [i for i, l in enumerate(lines) if key and key in re.sub(r"\W+", " ", l).strip().lower()]
        if idx:
            lines = lines[idx[-1] + 1:]
    kept, prev = [], None
    for l in lines:
        if not l or l.lower() in CHROME or l.lower() in ("the assistant", "the company") or CHROME_RE.match(l) or l == prev:
            continue
        kept.append(l)
        prev = l
    return "\n".join(kept).strip() or "(no answer text captured)"


def shared_prompt(texts):
    """The task prompt is the longest line that appears in at least two of the answers' screens."""
    seen = {}
    for t in texts:
        for l in set(x.strip() for x in t.splitlines()):
            if len(l) > 15:
                seen[l] = seen.get(l, 0) + 1
    common = [l for l, n in seen.items() if n >= 2 and not CHROME_RE.match(anonymise(l))]
    return max(common, key=len) if common else None


def extract_rubrics():
    """Only rubric-like fields out of the first grader's file; scores are never kept."""
    data = json.loads(GRADES_FILE.read_text())
    out = {}

    def tid_of(node, path):
        if isinstance(node, dict):
            for k in ("id", "task", "task_id"):
                v = node.get(k)
                if isinstance(v, str) and re.match(r"^t\d\d", v):
                    return v[:3]
        for p in reversed(path):
            if isinstance(p, str) and re.match(r"^t\d\d", p):
                return p[:3]
        return None

    def leaves(v):
        if isinstance(v, str):
            yield v
        elif isinstance(v, list):
            for x in v:
                yield from leaves(x)
        elif isinstance(v, dict):
            for x in v.values():
                yield from leaves(x)

    def walk(node, path):
        if isinstance(node, dict):
            tid = tid_of(node, path)
            for k, v in node.items():
                if WANT.search(k):
                    # a rubric keyed by task id ({"t01": "..."}) names its task in the sub-key
                    if isinstance(v, dict) and any(re.match(r"^t\d\d", str(x)) for x in v):
                        for sk, sv in v.items():
                            m = re.match(r"^t\d\d", str(sk))
                            if m:
                                out.setdefault(m.group(0), {})[k] = list(leaves(sv))
                    else:
                        txt = list(leaves(v))
                        if txt:
                            out.setdefault(tid or "_", {})[k] = txt if len(txt) > 1 else txt[0]
                else:
                    walk(v, path + [k])
        elif isinstance(node, list):
            for v in node:
                walk(v, path)

    walk(data, [])
    return out


def collect():
    runs = {}
    for f in sorted(SRC.glob("t[0-9][0-9]-*.txt")):
        m = re.match(r"^(t\d\d)-([a-z]+)-(.+)\.txt$", f.name)
        tid, topic, app = m.groups()
        runs.setdefault(tid, []).append((app, f.read_text(errors="replace")))
    return runs


def build():
    OUT.mkdir(exist_ok=True)
    rub = extract_rubrics()
    (OUT / "rubrics.json").write_text(json.dumps(rub, indent=2, ensure_ascii=False) + "\n")
    rng = random.Random(SEED)
    key, md = {}, ["# Blind answers", "", "Grade each answer 0-10 against its task's rubric (rubrics.json).", ""]
    for tid, items in collect().items():
        r = rub.get(tid, {})
        prompt = next((v for k, v in r.items() if re.search("prompt|question", k, re.I) and isinstance(v, str)), None)
        prompt = prompt or shared_prompt([t for _, t in items])
        items = sorted(items)
        rng.shuffle(items)
        key[tid] = {}
        md += [f"## {tid}", ""]
        for lab, (app, txt) in zip(LABELS, items):
            key[tid][lab] = app
            md += [f"### {tid} {lab}", "", "```", clean_answer(txt, prompt), "```", ""]
    (OUT / "answers.md").write_text("\n".join(md))
    (OUT / "key.json").write_text(json.dumps(key, indent=2) + "\n")
    print(f"wrote {OUT}/rubrics.json, answers.md, key.json ({sum(len(v) for v in key.values())} answers)")


def selftest():
    t = anonymise("Gemini says hi. ChatGPT, OpenAI and Google agree.\nAs an AI language model, I think 4.\nAsk Sidekick")
    for w in ("Gemini", "ChatGPT", "OpenAI", "Google", "Sidekick", "As an AI"):
        assert w not in t, (w, t)
    assert "4" in t
    c = clean_answer("Copy\nWhat is 2+2?\nWhat is 2+2?\n4\n4\nRead aloud\nAsk Gemini\nGemini isn't human. Check it.", "What is 2+2?")
    assert c == "4", c
    assert clean_answer("Copy\n", None) == "(no answer text captured)"
    print("selftest ok")


if __name__ == "__main__":
    {"build": build, "selftest": selftest}[sys.argv[1] if len(sys.argv) > 1 else "build"]()
