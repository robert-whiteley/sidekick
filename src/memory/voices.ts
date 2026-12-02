/** Speaker clustering from voiceprints, with no enrolment. Pure functions; tested. */

export type Speaker = {
  id: number;
  centroid: number[];
  count: number;
  isOwner: boolean;
  /** When this voice was last heard (ms), if known: voices of the conversation going on count more. */
  lastAt?: number;
};

/**
 * Same-voice threshold for 3D-Speaker CAM++ cosine similarity. On LibriSpeech (20 speakers) 0.55
 * merged two people ~0.01% of the time; the highest score between different people was 0.60.
 */
export const SAME_VOICE = 0.55;

/**
 * The owner talking over Sidekick (native OwnerBarge.BARGE_IN_VOICE in Turns.kt; the check runs
 * there). The clip then holds what the echo canceller left of Sidekick's own voice, which pulls
 * every voiceprint away from its speaker: on the phone (Pixel 5, vc13) the owner scored 0.82–0.85
 * on clean clips but 0.40–0.51 over Sidekick, so with SAME_VOICE they never interrupted; another
 * voice over Sidekick scored 0.10. 0.30 is 0.10 under the owner's lowest and 0.20 over the other
 * voice. Only for this check: memory keeps SAME_VOICE.
 */
export const BARGE_IN_VOICE = 0.3;

/** Whether a voice heard over Sidekick, at [similarity] to the owner's, may stop it. */
export const ownerBargesIn = (similarity: number | null): boolean =>
  similarity != null && similarity >= BARGE_IN_VOICE;

/**
 * Shortest clip that may start a new person. Short first clips caused most duplicate "persons"
 * (25 for 20 real speakers); from 2.5 s a voiceprint is near-reliable. Shorter unmatched clips stay
 * unattributed ("Someone") instead.
 */
export const NEW_VOICE_MIN_MS = 2500;

/** Under this a voiceprint is too noisy to learn from or to count as the owner (native 1.5 s). */
export const RELIABLE_VOICE_MS = 1500;

/**
 * A line under RELIABLE_VOICE_MS that claims to be the owner's (a question or follow-up) counts
 * as theirs ("You") only from this similarity to their voice (native OwnerAsk.SHORT_VOICE, which
 * also decides whether it may ask). Such lines used to stay the owner's unchecked, and a two-word
 * bystander line in the follow-up window showed as "You" (phone, vc17). Lower than the full-line
 * floors, as a short voiceprint is noisier; other voices scored 0.03–0.10 on full lines.
 */
export const SHORT_OWNER_VOICE = 0.2;

/**
 * Looser match for a clip too short to start a new person (under NEW_VOICE_MIN_MS). Short clips
 * give noisier voiceprints, so instead of showing them as "Someone" they join a known other voice
 * when it is clearly the closest: at least SHORT_CLIP_SIM and SHORT_CLIP_MARGIN above every other
 * voice, the owner included. Never the owner (only a full match may count as the owner, who can
 * interrupt answers). The centroid is not updated from such clips.
 */
export const SHORT_CLIP_SIM = 0.45;
export const SHORT_CLIP_MARGIN = 0.1;

/**
 * Conversation context. A voice that has just started (a few clips, so a noisy centroid) scores
 * lower against its own person's next lines than an older, well-learned voice that sounds alike,
 * or than SAME_VOICE: one person's lines were split between a new voice and an older one (café
 * test: the waiter's lines went to a voice from an earlier test at 0.55–0.76), or into two new
 * voices. So a voice of at most RECENT_YOUNG clips, heard in the last RECENT_MS, is joined from
 * RECENT_SIM and wins over an older voice unless that one scores RECENT_MARGIN more. Never the
 * owner. Tuned on the voice bench (docs/BENCH.md): splits 62 → 39, no measure worse on average.
 */
export const RECENT_MS = 10 * 60_000;
export const RECENT_SIM = 0.45;
export const RECENT_MARGIN = 0.1;
export const RECENT_YOUNG = 3;

/** The thresholds above, together (the voice bench sweeps them). */
export type VoiceRules = {
  sameVoice: number;
  newVoiceMinMs: number;
  reliableMs: number;
  /** A short line's floor to count as the owner's, once their voice is known. */
  shortOwnerVoice: number;
  shortClipSim: number;
  shortClipMargin: number;
  /** A voice heard this recently (ms) belongs to the conversation going on. */
  recentMs: number;
  /** Same-voice threshold for a young voice of the conversation going on (never the owner). */
  recentSim: number;
  /** That voice wins over an older one that scores at most this much more. */
  recentMargin: number;
  /** Clips a voice may have to count as young (still learning). */
  recentYoung: number;
};

export const VOICE_RULES: VoiceRules = {
  sameVoice: SAME_VOICE,
  newVoiceMinMs: NEW_VOICE_MIN_MS,
  reliableMs: RELIABLE_VOICE_MS,
  shortOwnerVoice: SHORT_OWNER_VOICE,
  shortClipSim: SHORT_CLIP_SIM,
  shortClipMargin: SHORT_CLIP_MARGIN,
  recentMs: RECENT_MS,
  recentSim: RECENT_SIM,
  recentMargin: RECENT_MARGIN,
  recentYoung: RECENT_YOUNG,
};

/** Whether an unmatched clip is long enough to become a new person. */
export const canStartNewVoice = (durationMs: number | undefined, rules = VOICE_RULES) =>
  (durationMs ?? 0) >= rules.newVoiceMinMs;

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Whether [s] is a voice still being learned in the conversation going on at [now]. */
const isNewHere = (s: Speaker, now: number | undefined, rules: VoiceRules) =>
  !s.isOwner &&
  s.count <= rules.recentYoung &&
  now != null &&
  s.lastAt != null &&
  now - s.lastAt <= rules.recentMs;

/**
 * The known speaker this voice belongs to, or null for a new voice. [now] (ms) turns on
 * conversation context: voices heard in the conversation going on are preferred (RECENT_MS).
 */
export function matchSpeaker(
  voice: number[],
  speakers: Speaker[],
  rules = VOICE_RULES,
  now?: number,
): Speaker | null {
  let best: Speaker | null = null;
  let bestSim = rules.sameVoice;
  let recent: Speaker | null = null;
  let recentSim = -1;
  for (const s of speakers) {
    const sim = cosine(voice, s.centroid);
    if (sim >= bestSim) {
      best = s;
      bestSim = sim;
    }
    if (isNewHere(s, now, rules) && sim >= rules.recentSim && sim > recentSim) {
      recent = s;
      recentSim = sim;
    }
  }
  if (recent && (!best || recentSim >= bestSim - rules.recentMargin)) return recent;
  return best;
}

/** The owner's voice (only it may interrupt a spoken answer), or null while not known yet. */
export const ownerCentroid = (speakers: Speaker[]): number[] | null =>
  speakers.find((s) => s.isOwner)?.centroid ?? null;

/** Running mean, so a speaker's centroid gets better with every clip. */
export function addToCentroid(s: Speaker, voice: number[]): number[] {
  const n = Math.min(s.count, 50); // cap the weight so the voice can drift (colds, mics)
  return s.centroid.map((c, i) => (c * n + voice[i]) / (n + 1));
}

/**
 * Whether a clip flagged as the owner (a question after the wake word) really is them. Anyone can
 * say the wake word, so once the owner's voice is known, a clip that doesn't sound like them is
 * matched like any other voice instead of being learned into the owner's voiceprint. Push-to-talk
 * clips skip this: holding the button is the owner.
 */
export function ownerClaimHolds(
  voice: number[],
  owner: Speaker | null,
  rules = VOICE_RULES,
): boolean {
  return !owner || cosine(voice, owner.centroid) >= rules.sameVoice;
}

export function matchShortClip(
  voice: number[],
  speakers: Speaker[],
  rules = VOICE_RULES,
): Speaker | null {
  let best: Speaker | null = null;
  let bestSim = -1;
  let second = -1;
  for (const s of speakers) {
    const sim = cosine(voice, s.centroid);
    if (sim > bestSim) {
      second = bestSim;
      best = s;
      bestSim = sim;
    } else if (sim > second) second = sim;
  }
  if (!best || best.isOwner || bestSim < rules.shortClipSim) return null;
  return bestSim - Math.max(second, 0) >= rules.shortClipMargin ? best : null;
}

/**
 * Who said a line, before anything is stored: join a known voice (and whether to learn from the
 * clip), start a new person, or nobody. [owner] is the line's claim to be the owner's (a question
 * after the wake word); the result says whether it still counts as theirs. [trusted]:
 * push-to-talk, certainly the owner. [ownerHeard]: the native barge-in check found the owner's
 * voice in the line (ownerVoiceHeard).
 */
export type SpeakerChoice =
  | { kind: 'none'; owner: boolean }
  | { kind: 'join'; speaker: Speaker; owner: boolean; learn: boolean }
  | { kind: 'new'; owner: boolean };

/**
 * Whether a line with no voiceprint counts as the owner's ("You"). Once the owner's voice is
 * known, a line is theirs only on a positive match, push-to-talk ([trusted]) or the barge-in
 * check ([ownerHeard]); with no voiceprint to match, it isn't. A bystander's one-word "Okay." in
 * the follow-up window, with no voiceprint, was labelled "You" (phone, vc18): the journal path
 * took the line's claim as it was.
 */
export const ownerWithoutVoice = (
  claimsOwner: boolean,
  trusted: boolean,
  ownerHeard: boolean,
  ownerKnown: boolean,
): boolean => claimsOwner && (trusted || ownerHeard || !ownerKnown);

export function chooseSpeaker(
  voice: number[] | null,
  claimsOwner: boolean,
  durationMs: number | undefined,
  trusted: boolean,
  all: Speaker[],
  rules = VOICE_RULES,
  /** When the line was said (ms): turns on conversation context (see matchSpeaker). */
  now?: number,
  ownerHeard = false,
): SpeakerChoice {
  const known = all.find((x) => x.isOwner) ?? null;
  if (!voice)
    return { kind: 'none', owner: ownerWithoutVoice(claimsOwner, trusted, ownerHeard, !!known) };
  const short = (s: Speaker | null): SpeakerChoice =>
    s ? { kind: 'join', speaker: s, owner: false, learn: false } : { kind: 'none', owner: false };
  if (!trusted && durationMs != null && durationMs < rules.reliableMs) {
    // Too short to trust: nothing is learned. A short question is the owner's while their voice
    // isn't known yet, and after only when it is near enough to it (SHORT_OWNER_VOICE); anyone
    // else's only joins a clearly closest known voice.
    if (ownerHeard && known) return { kind: 'none', owner: true };
    if (claimsOwner && (!known || shortOwnerMatch(voice, known, rules)))
      return { kind: 'none', owner: true };
    return short(matchShortClip(voice, all, rules));
  }
  if (ownerHeard && known) return ownerVoiceHeard(voice, known, rules);
  let owner = claimsOwner;
  if (owner && !trusted && !ownerClaimHolds(voice, known, rules)) owner = false;
  const s = owner ? known : matchSpeaker(voice, all, rules, now);
  if (s) return { kind: 'join', speaker: s, owner: s.isOwner, learn: true };
  // Too short to start a person: join a clearly closest known voice, else wait for one.
  if (!owner && !canStartNewVoice(durationMs, rules))
    return short(matchShortClip(voice, all, rules));
  return { kind: 'new', owner };
}

/** Whether a short clip is near enough to the owner's voice to count as theirs. */
export const shortOwnerMatch = (voice: number[], owner: Speaker, rules = VOICE_RULES): boolean =>
  cosine(voice, owner.centroid) >= rules.shortOwnerVoice;

/**
 * A line the native barge-in check found to be the owner's (talking over Sidekick, at
 * BARGE_IN_VOICE or more against their voice): it is theirs ("You"), though its voiceprint, pulled
 * away by what is left of Sidekick's voice in the clip, scores under SAME_VOICE (phone check, 1
 * Dec: 0.51 and 0.39, and the question showed as "Someone"). Learned from only when it is a clean
 * match, so Sidekick's voice never seeps into the owner's.
 */
export function ownerVoiceHeard(
  voice: number[],
  owner: Speaker,
  rules = VOICE_RULES,
): Extract<SpeakerChoice, { kind: 'join' }> {
  return {
    kind: 'join',
    speaker: owner,
    owner: true,
    learn: cosine(voice, owner.centroid) >= rules.sameVoice,
  };
}

/** A short clip nobody matched yet; re-checked when a new voice appears. */
export type PendingClip = {
  at: number;
  voice: number[];
  momentId: number | null;
  /** Clip length, so short clips can add up to a new voice (voiceFromPending). */
  durationMs?: number;
};
/** How long an unattributed short clip waits for its voice to become known. */
export const PENDING_CLIP_MS = 60_000;

/**
 * After a new voice joins, which waiting clips now clearly belong to it. Returns those clips and
 * the ones still waiting (older than PENDING_CLIP_MS are dropped).
 */
export function claimPending(
  pending: PendingClip[],
  joined: Speaker,
  speakers: Speaker[],
  now: number,
  rules = VOICE_RULES,
): { claimed: PendingClip[]; waiting: PendingClip[] } {
  const claimed: PendingClip[] = [];
  const waiting: PendingClip[] = [];
  for (const p of pending) {
    if (now - p.at > PENDING_CLIP_MS) continue;
    if (matchShortClip(p.voice, speakers, rules)?.id === joined.id) claimed.push(p);
    else waiting.push(p);
  }
  return { claimed, waiting };
}

/**
 * Similarity between two short clips for them to count as one new voice. Short clips are noisier
 * than a centroid, so this is a little under SAME_VOICE (tuned on the voice bench).
 */
export const GROUP_SIM = 0.5;

/**
 * A new person from short clips: when an unmatched clip sounds like waiting ones (each at least
 * [GROUP_SIM] alike) and together they are as long as one clip that may start a person
 * (NEW_VOICE_MIN_MS), they start that person. People who speak only in short turns ("Ready to
 * order?") would otherwise stay "Someone" for ever, and get no description. Returns the waiting
 * clips that join and the new voice's centroid, or null.
 */
export function voiceFromPending(
  voice: number[],
  durationMs: number | undefined,
  pending: PendingClip[],
  speakers: Speaker[],
  now: number,
  rules = VOICE_RULES,
  groupSim = GROUP_SIM,
): { group: PendingClip[]; centroid: number[] } | null {
  const group = pending.filter(
    (p) => now - p.at <= PENDING_CLIP_MS && cosine(voice, p.voice) >= groupSim,
  );
  if (!group.length) return null;
  const total = (durationMs ?? 0) + group.reduce((n, p) => n + (p.durationMs ?? 0), 0);
  if (total < rules.newVoiceMinMs) return null;
  const all = [voice, ...group.map((p) => p.voice)];
  const centroid = voice.map((_, i) => all.reduce((n, v) => n + v[i], 0) / all.length);
  // Together they may sound like someone already known: then it isn't a new person.
  if (matchSpeaker(centroid, speakers, rules)) return null;
  return { group, centroid };
}

// --- Turn-taking (people, as against a TV or radio playing: conversation-note-logic.ts) ---

/** Lines this close together are an exchange. */
export const TURN_MS = 20_000;

/**
 * The voices that took turns with the owner: they spoke right after the owner at least once,
 * and the owner spoke right after them at least once. Owner lines are what the owner said to
 * the room; what they said to Sidekick is not among the heard lines.
 */
export function tookTurnsWithOwner(
  lines: { at: number; isOwner: boolean; speakerId?: number | null }[],
): Set<number> {
  const answered = new Set<number>();
  const wasAnswered = new Set<number>();
  for (let i = 1; i < lines.length; i++) {
    const [a, b] = [lines[i - 1], lines[i]];
    if (b.at - a.at > TURN_MS) continue;
    if (a.isOwner && !b.isOwner && b.speakerId != null) answered.add(b.speakerId);
    if (!a.isOwner && b.isOwner && a.speakerId != null) wasAnswered.add(a.speakerId);
  }
  return new Set([...answered].filter((id) => wasAnswered.has(id)));
}
