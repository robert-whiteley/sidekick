import type { ResultCard } from '@/engine/cards';
import { reclaimSpace, scheduleReclaim } from './reclaim';
import { oneRunAtATime } from './one-run';
import { contradicts, isStaleSuggestion, newFacts } from './fact-extraction';
import { withRealDates } from './followup-logic';
import SidekickNative, { type JournalEntry } from '../../modules/sidekick-native';
import { isDownloaded, modelPath } from '@/engine/downloads';
import { EMBEDDER_FILE } from '@/engine/models';
import { dataDir } from '@/engine/paths';
import { here, placeName } from '@/engine/places';
import { consentModeNow } from '@/engine/region';
import { getSettings } from '@/engine/settings';
import { withScreenRecency } from './screen-memory-logic';
import { guardWrite, mayGrowMemory } from '@/engine/storage-guard';
import {
  agreesNow,
  CONSENT_LINE_CHARS,
  isConsentQuestion,
  lineFate,
  type ConsentAsk,
  type OwnerLine,
} from './consent';
import { EMBED_DIMS, getDb, vecParam } from './db';
import { embedPhoto, photoInHand } from './embedder-turn';
import { deleteActivity } from './activity';
import { containsExact, likeOf, needlesOf } from './forget-scope-logic';
import { afterMomentsDeleted, beforeMomentsDeleted, clearTimeline } from './timeline';
import { appendSeen, captureText } from './photo-text';
import { OCR_FOUND, OCR_NO_TEXT, readPendingPhotoText, readTextOf } from './photo-ocr';
import {
  embedDocument,
  embedFitting,
  embedderChanged,
  embedQuery,
  exchangeText,
  ftsQuery,
  fuseRankings,
  imageHits,
  PHOTO_EMBED_BATCH,
  QUESTION_CATCH_UP,
  TEXT_EMBED_BATCH,
  mentionedName,
  timeWindow,
  askedPart,
  pickRecalled,
} from './search-logic';
import { robustZ, Z_SURE } from './fusion-logic';
import { parseTimeRange } from './time-range';
import { widerWindows } from './widen-logic';
import {
  addEvidence,
  addresseeOf,
  findNameCues,
  fullNameFromContacts,
  ADDRESS_WINDOW_MS,
  type NameCue,
  replySettled,
  type Utterance,
} from './names';
import {
  addToCentroid,
  chooseSpeaker,
  claimPending,
  cosine,
  ownerCentroid,
  ownerWithoutVoice,
  PENDING_CLIP_MS,
  type PendingClip,
  voiceFromPending,
  type Speaker,
} from './voices';
import {
  applyAutoName,
  assignLabel,
  collectPersonInfo,
  type KeptLine,
  NOT_BROADCAST,
} from './people';
import {
  BROADCAST_LABEL,
  speakerLabelSql,
  CONVERSATION_GAP_MS,
  nextLabelNo,
  type PersonRef,
  speakerLabel,
} from './people-logic';
import { isUnsavedId, UnsavedVoices } from './unsaved-voices';
import { liveTranscript } from '@/engine/live-transcript';
import { labelOfSpeaker, notesFollowLabel } from './conversation-notes';
import { noteFix } from '@/engine/location-track';
import { momentIdsAtNamedPlace } from './places-store';
import { AckPolicy, takeJournal } from './journal-take';
import { errorLabel } from '@/engine/log';

export type Moment = {
  id: number;
  kind: string;
  at: number;
  text: string;
  speakerId: number | null;
  speakerName: string | null;
  isOwner: boolean;
  photoPath: string | null;
  /** For captured photos: who was heard nearby. */
  withPeople?: string[];
  /** Offline place name ("Leeds, GB") when location was on. */
  place: string | null;
  /** The line's saved audio (speech), while it is kept. */
  audioPath?: string | null;
};

type Row = Record<string, unknown>;
const toMoment = (r: Row): Moment => ({
  id: r.id as number,
  kind: r.kind as string,
  at: r.at as number,
  text: r.text as string,
  speakerId: (r.speaker_id as number | null) ?? null,
  speakerName: (r.name as string | null) ?? null,
  isOwner: r.is_owner === 1,
  photoPath: (r.photo_path as string | null) ?? null,
  place: (r.place as string | null) ?? null,
  audioPath: (r.audio_path as string | null) ?? null,
});

/** Stores where a moment happened (coordinates + offline place name). */
async function tagPlace(id: number, p: { lat: number; lon: number } | null) {
  if (!p) return;
  const db = await getDb();
  await db.execute('UPDATE moments SET lat = ?, lon = ?, place = ? WHERE id = ?', [
    p.lat,
    p.lon,
    placeName(p),
    id,
  ]);
}

const entryPlace = (e: { lat?: number; lon?: number }) =>
  e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null;

/** Tells the native listener the owner's voice (barge-in is owner-only). Older builds: no-op. */
const pushOwnerVoice = (centroid: number[] | null) =>
  SidekickNative.listenSetOwnerVoice?.(centroid);

/** The owner's learned voice (null until it has been heard), e.g. to mark "You" in a recording. */
export async function ownerVoice(): Promise<number[] | null> {
  return ownerCentroid(await speakers());
}

/** Sends the owner's current voice to the native listener (at start and after deletions). */
export async function syncOwnerVoice() {
  pushOwnerVoice(ownerCentroid(await speakers()));
}

/** When the owner last asked for consent ("is it OK if I take notes?"). */
let lastConsentAsk = 0;
/** The owner's last short line heard in consent mode (consent.ts agreesNow). */
let lastOwnerLine: OwnerLine | null = null;

/** The longest a consent reading may hold the journal up; after it, nothing is kept (as before). */
const CONSENT_READ_MS = 20_000;

/**
 * The model's one-letter reading of a consent question or its reply (consent.ts), in its own
 * throwaway chat, after any answer being written. A pass that fails or is too slow gives no
 * letter, which is no consent.
 */
const consentReader: ConsentAsk = async (prompt, system, maxTokens) => {
  const { askLlmInBackground } = await import('@/engine/llm');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve(''), CONSENT_READ_MS);
  });
  try {
    return await Promise.race([
      askLlmInBackground(prompt, null, { system, maxTokens }).then((r) => r.text),
      late,
    ]);
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/** A voice to match against: stored (with whether it agreed to notes) or unsaved (in memory). */
type Known = Speaker & { consented: boolean };

/** When each stored voice was last heard in this app session (conversation context). */
const lastHeard = new Map<number, number>();

/** Voices that haven't agreed (consent mode): told apart for the conversation, never stored. */
const unsaved = new UnsavedVoices();

/** Stored voices only (the owner's voice, people pages). */
async function speakers(): Promise<Known[]> {
  const db = await getDb();
  const r = await db.execute('SELECT id, centroid, count, is_owner, consented_at FROM speakers');
  const out: Known[] = [];
  for (const x of r.rows) {
    const centroid = JSON.parse(x.centroid as string) as number[];
    if (!centroid.length) continue; // voiceprint removed (forgetUnagreedVoices)
    const id = x.id as number;
    out.push({
      id,
      centroid,
      count: x.count as number,
      isOwner: x.is_owner === 1,
      consented: x.consented_at != null,
      lastAt: lastHeard.get(id),
    });
  }
  return out;
}

/**
 * The stored voices with what each is called ("You", a name, "Person 3"), read only: for telling
 * speakers apart on the captions screen, where nothing is learned or stored.
 */
export async function knownVoices(): Promise<
  { id: number; centroid: number[]; isOwner: boolean; label: string }[]
> {
  const [voices, people] = await Promise.all([speakers(), listSpeakers()]);
  const byId = new Map(people.map((p) => [p.id, p]));
  return voices.map((v) => ({
    id: v.id,
    centroid: v.centroid,
    isOwner: v.isOwner,
    label: speakerLabel(
      byId.get(v.id) ?? { id: v.id, name: null, isOwner: v.isOwner, labelNo: null },
    ),
  }));
}

/** Stored voices and the unsaved ones of the conversation going on. */
async function voicesNow(now: number): Promise<Known[]> {
  return [...(await speakers()), ...unsaved.all(now).map((v) => ({ ...v, consented: false }))];
}

/** Unsaved voices for the live transcript (labels only; nothing stored). */
export function unsavedPeople(now = Date.now()): PersonRef[] {
  return unsaved.people(now);
}

/** The label number a new voice gets: past every stored and on-screen one. */
async function newLabelNo(now: number): Promise<number> {
  const db = await getDb();
  const r = await db.execute('SELECT label_no FROM speakers WHERE is_owner = 0');
  return nextLabelNo([
    ...r.rows.map((x) => (x.label_no as number | null) ?? null),
    ...unsaved.labels(now),
  ]);
}

/** Stores a new voice; [labelNo] keeps the label it had on screen while unsaved. */
async function storeVoice(
  centroid: number[],
  count: number,
  isOwner: boolean,
  consentedAt: number | null,
  labelNo?: number,
): Promise<Known> {
  const db = await getDb();
  // The owner's voice learned again after Forget my voice: the same row, so their lines stay theirs.
  const forgotten = isOwner
    ? ((await db.execute("SELECT id FROM speakers WHERE is_owner = 1 AND centroid = '[]' LIMIT 1"))
        .rows[0]?.id as number | undefined)
    : undefined;
  if (forgotten != null)
    await db.execute('UPDATE speakers SET centroid = ?, count = ? WHERE id = ?', [
      JSON.stringify(centroid),
      count,
      forgotten,
    ]);
  const id =
    forgotten ??
    (
      await db.execute(
        'INSERT INTO speakers (is_owner, centroid, count, consented_at) VALUES (?, ?, ?, ?)',
        [isOwner ? 1 : 0, JSON.stringify(centroid), count, consentedAt],
      )
    ).insertId!;
  if (isOwner) pushOwnerVoice(centroid);
  else {
    if (labelNo != null)
      await db.execute(
        'UPDATE speakers SET label_no = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM speakers WHERE label_no = ? AND is_owner = 0)',
        [labelNo, id, labelNo],
      );
    // Every new voice is "Person N" right away, stable for that voice.
    await assignLabel(id);
  }
  return { id, centroid, count, isOwner, consented: consentedAt != null };
}

/**
 * Who said a line, and whether it is kept. A voice is written to the database only with a line of
 * theirs that is kept: in consent mode, voices that haven't agreed stay in memory (unsaved) for
 * the conversation, so lines are still told apart on screen, and their voiceprint is never stored.
 * Owner clips teach the owner's voice; a wake-word clip that doesn't sound like the owner doesn't
 * count as theirs. [trusted]: push-to-talk, certainly the owner.
 */
async function hearVoice(
  voice: number[] | null,
  claimsOwner: boolean,
  durationMs: number | undefined,
  at: number,
  opts: { trusted?: boolean; consentMode: boolean; text?: string; ownerHeard?: boolean },
): Promise<{ speaker: Known | null; owner: boolean; kept: boolean }> {
  // Whether this line is a yes to the owner asking: read once, and only for a line it could
  // change (another voice that has not agreed). Outside consent mode the patterns alone are read.
  let agreed: Promise<boolean> | undefined;
  const fate = async (isOwner: boolean, s: { consented: boolean } | null) => {
    const open = !isOwner && !!s && !s.consented;
    const agrees = open
      ? await (agreed ??= agreesNow({
          text: opts.text,
          at,
          askedAt: lastConsentAsk,
          last: lastOwnerLine,
          ask: opts.consentMode ? consentReader : null,
        }))
      : false;
    return lineFate({
      consentMode: opts.consentMode,
      isOwner,
      hasVoice: !!s,
      consented: s?.consented ?? false,
      agrees,
    });
  };
  if (!voice) {
    // No voiceprint: the owner's only if their voice isn't known yet (or push-to-talk, or the
    // barge-in check found it); never "You" on the line's claim alone.
    const ownerKnown = !!ownerCentroid(await speakers());
    const owner = ownerWithoutVoice(claimsOwner, !!opts.trusted, !!opts.ownerHeard, ownerKnown);
    return { speaker: null, owner, kept: (await fate(owner, null)).keep };
  }
  const db = await getDb();
  const all = await voicesNow(at);
  console.log(
    // The closest few only: one entry per voice ever heard made this line grow without end.
    `[voice] ${claimsOwner ? 'owner clip' : 'clip'} sims (of ${all.length}): ${all
      .map((x) => ({ x, sim: cosine(voice, x.centroid) }))
      .sort((p, q) => q.sim - p.sim)
      .slice(0, 5)
      .map(({ x, sim }) => `${x.id}${x.isOwner ? '*' : ''}=${sim.toFixed(2)}`)
      .join(' ')}`,
  );
  const choice = chooseSpeaker(
    voice,
    claimsOwner,
    durationMs,
    !!opts.trusted,
    all,
    undefined,
    at,
    !!opts.ownerHeard,
  );

  if (choice.kind === 'none') {
    if (choice.owner) return { speaker: null, owner: true, kept: true };
    // Short unmatched clips that sound alike may add up to a new person.
    const found = voiceFromPending(voice, durationMs, pendingClips, all, at);
    if (!found) return { speaker: null, owner: false, kept: (await fate(false, null)).keep };
    const f = await fate(false, { consented: false });
    const count = found.group.length + 1;
    const s: Known = f.keep
      ? await storeVoice(found.centroid, count, false, f.consentNow ? at : null)
      : { ...unsaved.add(found.centroid, count, await newLabelNo(at), at), consented: false };
    if (s.id > 0) lastHeard.set(s.id, at);
    pendingClips = pendingClips.filter((p) => !found.group.includes(p));
    await giveClips(found.group, s);
    console.log(`[voice] ${count} short lines together are a new voice ${s.id}`);
    await claimWaitingClips(s, [...all, s]);
    return { speaker: s, owner: false, kept: f.keep };
  }

  if (choice.kind === 'join') {
    const s = choice.speaker as Known;
    const f = await fate(s.isOwner, s);
    if (isUnsavedId(s.id)) {
      if (!f.keep) {
        unsaved.heard(s.id, at, choice.learn ? voice : undefined);
        return { speaker: s, owner: false, kept: false };
      }
      // It agreed (or consent mode went off): stored from now on, under the label it had.
      const u = unsaved.take(s.id)!;
      const c = choice.learn ? addToCentroid(u, voice) : u.centroid;
      const saved = await storeVoice(
        c,
        u.count + (choice.learn ? 1 : 0),
        false,
        f.consentNow ? at : null,
        u.labelNo,
      );
      lastHeard.set(saved.id, at);
      liveTranscript.respeak(u.id, saved.id);
      return { speaker: saved, owner: false, kept: true };
    }
    lastHeard.set(s.id, at);
    if (f.consentNow) {
      await db.execute('UPDATE speakers SET consented_at = ? WHERE id = ?', [at, s.id]);
      s.consented = true;
    }
    // Nothing of a line that isn't kept is learned into a stored voiceprint.
    if (choice.learn && f.keep) {
      const c = addToCentroid(s, voice);
      await db.execute('UPDATE speakers SET centroid = ?, count = count + 1 WHERE id = ?', [
        JSON.stringify(c),
        s.id,
      ]);
      if (s.isOwner) pushOwnerVoice(c);
    }
    return { speaker: s, owner: s.isOwner, kept: f.keep };
  }

  const f = await fate(choice.owner, { consented: false });
  const s: Known = f.keep
    ? await storeVoice(voice, 1, choice.owner, f.consentNow ? at : null)
    : { ...unsaved.add(voice, 1, await newLabelNo(at), at), consented: false };
  if (s.id > 0) lastHeard.set(s.id, at);
  if (!choice.owner) await claimWaitingClips(s, [...all, s]);
  return { speaker: s, owner: choice.owner, kept: f.keep };
}

/** Short clips nobody matched yet (in memory only), re-checked when a new voice appears. */
let pendingClips: PendingClip[] = [];

/** Waits for a voice to claim it; ones past PENDING_CLIP_MS are dropped (only ever used within it). */
function addPendingClip(c: PendingClip) {
  pendingClips = pendingClips.filter((p) => c.at - p.at <= PENDING_CLIP_MS);
  pendingClips.push(c);
}

/** Earlier "Someone" lines become [s]'s: on screen, and in memory when both are stored. */
async function giveClips(clips: PendingClip[], s: Speaker) {
  const db = await getDb();
  for (const c of clips) {
    if (c.momentId != null && !isUnsavedId(s.id))
      await db.execute('UPDATE moments SET speaker_id = ? WHERE id = ? AND speaker_id IS NULL', [
        s.id,
        c.momentId,
      ]);
    liveTranscript.relabel(c.at, s.id);
  }
}

/** Relabels earlier "Someone" lines that clearly belong to a voice that just became known. */
async function claimWaitingClips(joined: Speaker, all: Speaker[]) {
  const { claimed, waiting } = claimPending(pendingClips, joined, all, Date.now());
  pendingClips = waiting;
  if (!claimed.length) return;
  await giveClips(claimed, joined);
  console.log(`[voice] ${claimed.length} earlier short line(s) now voice ${joined.id}`);
}

/**
 * Consent mode: voiceprints of people who never agreed and have no kept line are removed (older
 * builds stored one for every voice heard). A person the user named or wrote notes about keeps
 * their page, without the voiceprint; the rest are deleted. Returns how many were cleaned.
 */
export async function forgetUnagreedVoices(): Promise<number> {
  if (!consentModeNow()) return 0;
  const db = await getDb();
  const orphan =
    "is_owner = 0 AND consented_at IS NULL AND centroid <> '[]' AND NOT EXISTS (SELECT 1 FROM moments m WHERE m.speaker_id = speakers.id)";
  const kept = "(name IS NOT NULL OR notes <> '')";
  const del = await db.execute(`DELETE FROM speakers WHERE ${orphan} AND NOT ${kept}`);
  const wiped = await db.execute(
    `UPDATE speakers SET centroid = '[]', count = 0 WHERE ${orphan} AND ${kept}`,
  );
  const n = (del.rowsAffected ?? 0) + (wiped.rowsAffected ?? 0);
  if (n) console.log(`[voice] removed ${n} stored voice(s) that never agreed to notes`);
  return n;
}

/**
 * Settings → Forget my voice: the owner's learned voice is deleted, here and in the native
 * listener. Their questions and memories stay theirs; the voice is learned again from their next
 * spoken questions, and until then any voice may interrupt an answer (as before it was learned).
 */
export async function forgetOwnerVoice() {
  const db = await getDb();
  await db.execute("UPDATE speakers SET centroid = '[]', count = 0 WHERE is_owner = 1");
  pushOwnerVoice(null);
}

/** A push-to-talk clip is always the owner: use it to learn their voice. */
export async function learnOwnerVoice(voice: number[]) {
  await hearVoice(voice, true, undefined, Date.now(), { trusted: true, consentMode: false });
}

let ingesting: Promise<number> | null = null;

/**
 * Moves everything the listener heard into memory, applying consent rules. Runs one at a time
 * (the timer and each transcript event both call it); every line also goes to the live transcript.
 */
export async function ingestJournal(): Promise<number> {
  while (ingesting) await ingesting.catch(() => 0);
  ingesting = ingestJournalNow();
  try {
    return await ingesting;
  } finally {
    ingesting = null;
  }
}

const journalAcks = new AckPolicy();

/** Which people rows are kept with no memory left: the owner's, and ones the user wrote on. */
const KEPT_PERSON =
  "is_owner = 1 OR (name IS NOT NULL AND name_auto = 0) OR notes <> '' OR EXISTS (SELECT 1 FROM facts f WHERE f.speaker_id = speakers.id AND f.status = 'saved') OR EXISTS (SELECT 1 FROM followups u WHERE u.person_id = speakers.id AND u.status IN ('approved', 'done'))";
let prunedAt = 0;
const PRUNE_EVERY_MS = 60_000;

/**
 * People with no memory left are removed (their lines were deleted, by hand or by retention, or
 * were given to another voice): the People list showed several with "0 memories". A person the
 * user named, wrote notes about, or has a saved fact or approved to-do for is kept. Runs inside
 * the journal drain, so never between a new voice being stored and its first line.
 */
export async function pruneEmptyPeople(): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    `DELETE FROM speakers WHERE NOT EXISTS (SELECT 1 FROM moments m WHERE m.speaker_id = speakers.id) AND NOT (${KEPT_PERSON})`,
  );
  const n = r.rowsAffected ?? 0;
  if (n) console.log(`[voice] removed ${n} voice(s) with no memories left`);
  return n;
}

async function ingestJournalNow(): Promise<number> {
  if (Date.now() - prunedAt >= PRUNE_EVERY_MS) {
    prunedAt = Date.now();
    await pruneEmptyPeople().catch((e) => console.log(`[voice] prune failed: ${errorLabel(e)}`));
  }
  // Phone storage full: the lines stay in the journal (on the phone) until there is space.
  if (!mayGrowMemory()) return 0;
  const batch = takeJournal(SidekickNative);
  const lines = batch.lines;
  if (!lines.length) return 0;
  const db = await getDb();
  const consentMode = consentModeNow();
  let added = 0;
  let failed = false;
  const kept: KeptLine[] = [];
  for (const line of lines) {
    let e: JournalEntry;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    try {
      if (batch.replayed > 0 && e.kind !== 'location') {
        // Handed out before (the app was killed or a write failed while saving): skip saved ones.
        const seen = await db.execute('SELECT 1 FROM moments WHERE kind = ? AND at = ? LIMIT 1', [
          e.kind,
          e.at,
        ]);
        if (seen.rows.length) continue;
      }
      if (e.kind === 'location') {
        // The location track (while listening); not a moment.
        await noteFix(e).catch(() => false);
        continue;
      }
      if (e.kind === 'answer') {
        const r = await db.execute('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)', [
          'answer',
          e.at,
          `Q: ${e.question}\nA: ${e.text}`,
        ]);
        await tagPlace(r.insertId!, entryPlace(e));
        added++;
        continue;
      }
      const heard = await hearVoice(e.voice, e.owner, e.durationMs, e.at, {
        consentMode,
        text: e.text,
        ownerHeard: e.ownerVoice,
      });
      const s = heard.speaker;
      const isOwner = heard.owner;
      if (isOwner && isConsentQuestion(e.text)) lastConsentAsk = e.at;
      // The owner's last short line: read for a consent question in any language only when a
      // line of another voice that would be dropped follows it (consent.ts agreesNow).
      if (isOwner && consentMode && e.text && e.text.trim().length <= CONSENT_LINE_CHARS)
        lastOwnerLine = { text: e.text, at: e.at };
      if (!heard.kept) {
        // Not kept: nor is their voice recording, nor their voiceprint (memory only).
        if (e.audioPath) SidekickNative.deleteFile(e.audioPath);
        if (!s && e.voice)
          addPendingClip({ at: e.at, voice: e.voice, momentId: null, durationMs: e.durationMs });
        liveTranscript.put({
          at: e.at,
          text: e.text,
          speakerId: s?.id ?? null,
          isOwner,
          saved: false,
        });
        continue;
      }
      const ins = await db.execute(
        'INSERT INTO moments (kind, at, text, speaker_id, audio_path) VALUES (?, ?, ?, ?, ?)',
        [e.kind, e.at, e.text, s?.id ?? null, e.audioPath ?? null],
      );
      await tagPlace(ins.insertId!, entryPlace(e));
      if (!s && !isOwner && e.voice)
        addPendingClip({
          at: e.at,
          voice: e.voice,
          momentId: ins.insertId!,
          durationMs: e.durationMs,
        });
      kept.push({ id: ins.insertId!, at: e.at, speakerId: s?.id ?? null, isOwner, text: e.text });
      liveTranscript.put({
        at: e.at,
        text: e.text,
        speakerId: s?.id ?? null,
        isOwner,
        saved: true,
      });
      added++;
    } catch (err) {
      // Kept on the phone and tried again at the next drain (a full disk, a locked database).
      failed = true;
      console.log(`[memory] journal line not saved: ${errorLabel(err)}`);
    }
  }
  if (journalAcks.done(failed)) batch.ack();
  try {
    await suggestNamesFrom(kept);
  } catch (err) {
    console.log(`[memory] name suggestions failed: ${errorLabel(err)}`);
  }
  try {
    await collectPersonInfo(kept);
  } catch (err) {
    console.log(`[memory] person notes failed: ${errorLabel(err)}`);
  }
  return added;
}

// --- Names ---

/** "Sam, can you…" cues waiting for Sam's answer (in memory only; see replySettled). */
let waitingCues: { line: KeptLine; cue: NameCue }[] = [];

/** Voiced lines within the addressing window around [at]. */
async function utterancesNear(at: number): Promise<Utterance[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.at, m.speaker_id, s.is_owner FROM moments m JOIN speakers s ON s.id = m.speaker_id WHERE ${NOT_BROADCAST} AND m.at BETWEEN ? AND ?`,
    [at - ADDRESS_WINDOW_MS, at + ADDRESS_WINDOW_MS],
  );
  return r.rows.map((x) => ({
    at: x.at as number,
    speakerId: x.speaker_id as number,
    isOwner: x.is_owner === 1,
  }));
}

async function nameAddressee(line: KeptLine, cue: NameCue, nearby: Utterance[]) {
  const target = addresseeOf(line, nearby, cue.replyExpected);
  if (target != null) await suggestName(target, await expandName(cue.name));
}

/**
 * Looks for "I'm Sam" / "thanks, Sam" in newly kept lines: a strong self-introduction names the
 * voice automatically (marked auto); anything else is recorded as a suggestion. "Sam, can you…"
 * waits for the voice that answers (lines arrive one at a time, before the answer is heard).
 */
async function suggestNamesFrom(lines: KeptLine[]) {
  for (const line of lines) {
    for (const cue of findNameCues(line.text)) {
      if (cue.who === 'speaker') {
        const target = line.isOwner ? null : line.speakerId;
        if (target == null) continue;
        const name = await expandName(cue.name);
        if (!(cue.strong && (await applyAutoName(target, name)))) await suggestName(target, name);
      } else if (cue.replyExpected) waitingCues.push({ line, cue });
      else await nameAddressee(line, cue, await utterancesNear(line.at));
    }
  }
  if (!waitingCues.length) return;
  // The newest line heard; a cue whose answer never comes is settled a minute later at most.
  const newest = Math.max(Date.now() - 60_000, ...lines.map((l) => l.at));
  const still: typeof waitingCues = [];
  for (const w of waitingCues) {
    const nearby = await utterancesNear(w.line.at);
    if (replySettled(w.line, nearby, newest)) await nameAddressee(w.line, w.cue, nearby);
    else still.push(w);
  }
  waitingCues = still;
}

/** "Sam" → "Sam Jones" when contacts are on and exactly one contact is called Sam. */
async function expandName(name: string): Promise<string> {
  if (!getSettings().sourceContacts) return name;
  const db = await getDb();
  const r = await db.execute('SELECT name FROM contacts');
  return fullNameFromContacts(
    name,
    r.rows.map((x) => x.name as string),
  );
}

/**
 * Adds evidence that voice [speakerId] is called [name] ([weight] cues). Shown as "Is this Sam?";
 * once the evidence adds up (several cues, or context plus a cue), applied as an auto name the
 * user can undo. Never for the owner, a named voice, a broadcast voice, or a name the user said
 * no to. [fromContext]: the model's reading of a conversation, which alone never applies a name.
 */
export async function suggestName(
  speakerId: number,
  name: string,
  weight = 1,
  fromContext = false,
) {
  const db = await getDb();
  const r = await db.execute(
    'SELECT name, is_owner, suggested_name, suggested_count, dismissed_names, heard_as FROM speakers WHERE id = ?',
    [speakerId],
  );
  const row = r.rows[0];
  if (!row || row.name || row.is_owner === 1 || row.heard_as === 'broadcast') return;
  if (
    String(row.dismissed_names ?? '')
      .split('|')
      .includes(name)
  )
    return;
  const next = addEvidence(
    { name: (row.suggested_name as string | null) ?? null, count: row.suggested_count as number },
    name,
    weight,
    fromContext,
  );
  if (!next) return;
  if (next.apply && (await applyAutoName(speakerId, name))) return;
  await db.execute('UPDATE speakers SET suggested_name = ?, suggested_count = ? WHERE id = ?', [
    name,
    next.count,
    speakerId,
  ]);
}

/** "Is this Sam?" → yes. */
export async function acceptSuggestedName(speakerId: number) {
  const db = await getDb();
  const before = await labelOfSpeaker(speakerId);
  await db.execute(
    'UPDATE speakers SET name = suggested_name, suggested_name = NULL, suggested_count = 0 WHERE id = ? AND suggested_name IS NOT NULL',
    [speakerId],
  );
  await notesFollowLabel(speakerId, before);
}

/** "Is this Sam?" → no; never suggest that name for this voice again. */
export async function dismissSuggestedName(speakerId: number) {
  const db = await getDb();
  await db.execute(
    "UPDATE speakers SET dismissed_names = dismissed_names || '|' || suggested_name, suggested_name = NULL, suggested_count = 0 WHERE id = ? AND suggested_name IS NOT NULL",
    [speakerId],
  );
}

// --- Names from context ---

export type NameConversation = {
  /** The newest line read (a later read only runs once there is a newer one). */
  lastId: number;
  /** The conversation's first line: one model reading per voice per conversation counts. */
  startId: number;
  lines: { who: string; text: string }[];
  /** "Person 3" → speaker id, for unnamed voices only. */
  labels: Map<string, number>;
};

/**
 * The conversation going on now (or the latest one): its last [limit] heard lines, back to a
 * 10-minute gap. Null if nothing new since [afterId] or no unnamed voice in it.
 */
export async function currentConversationForNames(
  limit: number,
  afterId: number,
): Promise<NameConversation | null> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.at, m.text, m.speaker_id, s.name, s.is_owner, s.label_no, s.heard_as FROM moments m
     LEFT JOIN speakers s ON s.id = m.speaker_id
     WHERE m.kind = 'speech' AND length(m.text) > 0 ORDER BY m.at DESC LIMIT ?`,
    [limit],
  );
  const rows = r.rows;
  if (!rows.length || (rows[0].id as number) <= afterId) return null;
  let cut = rows.length;
  for (let k = 1; k < rows.length; k++) {
    if ((rows[k - 1].at as number) - (rows[k].at as number) > CONVERSATION_GAP_MS) {
      cut = k;
      break;
    }
  }
  const convo = rows.slice(0, cut).reverse();
  const lines: { who: string; text: string }[] = [];
  const labels = new Map<string, number>();
  for (const x of convo) {
    const id = x.speaker_id as number | null;
    let who: string;
    if (id == null) who = 'Someone';
    else if (x.is_owner === 1) who = 'Me';
    else if (x.name) who = x.name as string;
    // A TV or radio voice is not someone to work out a name for.
    else if (x.heard_as === 'broadcast') who = BROADCAST_LABEL;
    else {
      who = `Person ${(x.label_no as number | null) ?? id}`;
      labels.set(who, id);
    }
    lines.push({ who, text: (x.text as string).slice(0, 300) });
  }
  if (!labels.size) return null;
  return { lastId: rows[0].id as number, startId: convo[0].id as number, lines, labels };
}

/**
 * What an unnamed voice said or did ("asked for bread"), its label until a name is known; the
 * latest reading, with more context, wins. Stored voices only: a voice that hasn't agreed (consent
 * mode) has no row, so nothing about it is kept.
 */
export async function setSpeakerDescription(
  speakerId: number,
  description: string,
  /** Another person in the conversation is described alike: "Person (…) 2" (clashNumbers). */
  no: number | null = null,
) {
  const db = await getDb();
  const before = await labelOfSpeaker(speakerId);
  await db.execute(
    'UPDATE speakers SET description = ?, description_no = ? WHERE id = ? AND name IS NULL AND is_owner = 0',
    [description, no, speakerId],
  );
  await notesFollowLabel(speakerId, before);
}

// --- Inferred facts ---

/**
 * The owner's own lines not yet read for facts (oldest first). [toAssistant]: said to Sidekick
 * after the wake word (a request or question to it, which the fact prompt is told about).
 */
/** Typed questions older than this are not read for facts (the first pass after an update). */
const TYPED_FACTS_MS = 2 * 86_400_000;

/**
 * The owner's lines not yet read for facts: what they said aloud (in their voice), and what
 * they typed to Sidekick in the chat (the question side of a saved exchange, last two days). A
 * fact typed in passing ("my sister's birthday is 4 March, what should I get her?") was never
 * suggested: only heard lines were read.
 */
export async function ownerLinesToScan(
  limit: number,
  now = Date.now(),
): Promise<{ id: number; text: string; at: number; toAssistant: boolean }[]> {
  const db = await getDb();
  const r = await db.execute(
    "SELECT m.id, m.text, m.at, m.kind FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id WHERE m.facts_scanned = 0 AND length(m.text) > 0 AND ((s.is_owner = 1 AND m.kind IN ('speech', 'question')) OR (m.kind = 'answer' AND m.at >= ?)) ORDER BY m.at LIMIT ?",
    [now - TYPED_FACTS_MS, limit],
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    text: x.kind === 'answer' ? askedPart(x.text as string) : (x.text as string),
    at: x.at as number,
    toAssistant: x.kind !== 'speech',
  }));
}

export async function markFactsScanned(ids: number[]) {
  if (!ids.length) return;
  const db = await getDb();
  await db.execute(
    `UPDATE moments SET facts_scanned = 1 WHERE id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
}

/**
 * Saves model-proposed facts for approval. Each is first dated from when it was said ([at]:
 * "tomorrow" becomes that day's date), then dropped if it has no value, says nothing new, or
 * goes against a fact the owner saved (fact-extraction.ts newFacts).
 */
export async function suggestFacts(
  facts: (string | { text: string; at?: number; told?: boolean })[],
) {
  const now = Date.now();
  const dated = facts.map((f) => {
    const { text, at = now, told = false } = typeof f === 'string' ? { text: f } : f;
    return { text: withRealDates(text, new Date(at)), at, told };
  });
  const fresh = newFacts(
    dated.map((d) => d.text),
    await savedFacts(),
  );
  // Said to the assistant by the owner: kept as told, like the remember tool. Overheard: suggested.
  for (const text of fresh) {
    const d = dated.find((x) => x.text === text)!;
    await saveFact(text, d.told ? 'saved' : 'suggested', d.at);
  }
}

/** Saves a photo question: the original image is kept so detail questions can re-read it. */
export async function rememberPhotoQuestion(
  tmpPhoto: string,
  question: string,
  answer: string,
): Promise<number | undefined> {
  // Phone storage full: not remembered (the answer was still given).
  if (!mayGrowMemory()) return undefined;
  const db = await getDb();
  const at = Date.now();
  let photoPath: string | null = null;
  if (getSettings().rememberPhotos) {
    photoPath = `${dataDir()}/photos/${at}.jpg`;
    SidekickNative.copyFile(tmpPhoto, photoPath);
  }
  const r = await db.execute(
    'INSERT INTO moments (kind, at, text, photo_path) VALUES (?, ?, ?, ?)',
    ['photo', at, exchangeText(question, answer), photoPath],
  );
  await tagPlace(r.insertId!, here());
  return r.insertId!;
}

/**
 * A picture Sidekick drew (picture.ts): kept with its request so the chat history shows it again.
 * Kind 'picture', never treated as something the user saw: no photo description, image vector
 * or OCR (marked done here), and never re-read to answer "what did I see".
 */
export async function rememberPicture(
  question: string,
  answer: string,
  tmpPath: string,
): Promise<number | undefined> {
  if (!mayGrowMemory()) return undefined;
  const db = await getDb();
  const at = Date.now();
  const photoPath = `${dataDir()}/pictures/${at}.png`;
  SidekickNative.copyFile(tmpPath, photoPath);
  const r = await db.execute(
    'INSERT INTO moments (kind, at, text, photo_path, image_embedded, photo_ocr) VALUES (?, ?, ?, ?, 1, ?)',
    ['picture', at, exchangeText(question, answer), photoPath, OCR_NO_TEXT],
  );
  return r.insertId;
}

/**
 * Called with the id of every newly captured moment, e.g. to tag it with the place. Other
 * features register here instead of editing the capture code.
 */
export const afterMomentSaved: ((momentId: number) => Promise<void>)[] = [
  (id) => tagPlace(id, here()),
  // The photo's text (OCR, ~1 s): searchable right away. Not awaited, so saving isn't held up.
  (id) => {
    void readTextOf(id).catch(() => {});
    return Promise.resolve();
  },
];

/** Voices heard this long before a capture count as "who was around". */
export const AROUND_MS = 2 * 60_000;

/**
 * One-tap capture: keeps the original photo (always — the user asked for it), with an optional
 * voice note, and records who was heard nearby in the last two minutes.
 */
export async function capturePhoto(
  tmpPhoto: string,
  note: string | null,
  at = Date.now(),
): Promise<number> {
  // Throws StorageFullError (shown to the user) when the phone is out of space.
  guardWrite('photo');
  const db = await getDb();
  const photoPath = `${dataDir()}/photos/${at}.jpg`;
  SidekickNative.copyFile(tmpPhoto, photoPath);
  const r = await db.execute(
    'INSERT INTO moments (kind, at, text, photo_path) VALUES (?, ?, ?, ?)',
    ['photo', at, captureText(note), photoPath],
  );
  const id = r.insertId!;
  await db.execute(
    `INSERT OR IGNORE INTO moment_people (moment_id, speaker_id)
     SELECT DISTINCT ?, speaker_id FROM moments
     WHERE speaker_id IS NOT NULL AND at >= ? AND at <= ?`,
    [id, at - AROUND_MS, at],
  );
  for (const hook of afterMomentSaved) await hook(id).catch(() => {});
  return id;
}

/** Names of the people recorded as around a moment ("You" for the owner). */
export async function peopleAround(momentId: number): Promise<string[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT s.id, s.name, s.is_owner, s.label_no, s.description, s.description_no FROM moment_people p JOIN speakers s ON s.id = p.speaker_id
     WHERE p.moment_id = ? ORDER BY s.is_owner DESC, s.id`,
    [momentId],
  );
  return r.rows.map((x) =>
    speakerLabel({
      id: x.id as number,
      name: (x.name as string | null) ?? null,
      isOwner: x.is_owner === 1,
      labelNo: (x.label_no as number | null) ?? null,
      description: (x.description as string | null) ?? null,
      descriptionNo: (x.description_no as number | null) ?? null,
    }),
  );
}

/** The newest saved photo not yet described (photos whose text OCR found are left to OCR). */
export async function nextUndescribedPhoto(): Promise<{ id: number; photoPath: string } | null> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.photo_path FROM moments m
     LEFT JOIN photo_descriptions d ON d.moment_id = m.id
     WHERE m.photo_path IS NOT NULL AND m.kind NOT IN ('frame', 'picture') AND d.moment_id IS NULL AND m.photo_ocr != ${OCR_FOUND}
     ORDER BY m.at DESC LIMIT 1`,
  );
  const row = r.rows[0];
  return row ? { id: row.id as number, photoPath: row.photo_path as string } : null;
}

/** The newest stored camera keyframe without a caption yet (see engine/describe-photos.ts). */
export async function nextUncaptionedFrame(): Promise<{ id: number; photoPath: string } | null> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.photo_path FROM moments m
     LEFT JOIN photo_descriptions d ON d.moment_id = m.id
     WHERE m.kind = 'frame' AND m.photo_path IS NOT NULL AND d.moment_id IS NULL
     ORDER BY m.at DESC LIMIT 1`,
  );
  const row = r.rows[0];
  return row ? { id: row.id as number, photoPath: row.photo_path as string } : null;
}

/** Stores what was read from a photo (or marks it done with null), and queues re-embedding. */
export async function savePhotoDescription(momentId: number, description: string | null) {
  const db = await getDb();
  if (description) {
    const r = await db.execute('SELECT text FROM moments WHERE id = ?', [momentId]);
    const old = (r.rows[0]?.text as string | undefined) ?? '';
    await db.execute('UPDATE moments SET text = ?, embedded = 0 WHERE id = ?', [
      appendSeen(old, description),
      momentId,
    ]);
  }
  await db.execute('INSERT OR REPLACE INTO photo_descriptions (moment_id, at) VALUES (?, ?)', [
    momentId,
    Date.now(),
  ]);
}

/** Saves a question and its answer; returns the moment's id (Edit / Try again remove it). */
export async function rememberExchange(
  question: string,
  answer: string,
  at = Date.now(),
  card?: ResultCard,
  /** What the reply showed besides its words (a draft card, a quiet line, buttons): JSON. */
  shown?: object,
): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    'INSERT INTO moments (kind, at, text, card, shown) VALUES (?, ?, ?, ?, ?)',
    [
      'answer',
      at,
      exchangeText(question, answer),
      card ? JSON.stringify(card) : null,
      shown ? JSON.stringify(shown) : null,
    ],
  );
  await tagPlace(r.insertId!, here());
  return r.insertId!;
}

/** A saved reply's draft card changed (sent, cancelled, edited): its last state is kept. */
export async function saveShownDraft(id: number, draft: object) {
  await saveShown(id, { draft });
}

/** Changes to what saved replies showed run one after the other: each reads what the last wrote. */
let shownWork: Promise<unknown> = Promise.resolve();
function inShownTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = shownWork.then(work);
  shownWork = next.catch(() => {});
  return next;
}

const parsedShown = (raw: unknown): Record<string, unknown> => {
  try {
    const v = JSON.parse((raw as string | null) ?? '') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** Adds [part] to what saved reply [id] showed besides its words (moments.shown). */
export const saveShown = (id: number, part: object): Promise<void> =>
  inShownTurn(async () => {
    const db = await getDb();
    const r = await db.execute('SELECT shown FROM moments WHERE id = ?', [id]);
    if (r.rows.length === 0) return;
    await db.execute('UPDATE moments SET shown = ? WHERE id = ?', [
      JSON.stringify({ ...parsedShown(r.rows[0].shown), ...part }),
      id,
    ]);
  });

/** Takes the offers to search the web out of saved replies whose words [may] no longer go out. */
export const dropShownOffers = (may: (words: string[]) => boolean): Promise<void> =>
  inShownTurn(async () => {
    const db = await getDb();
    const r = await db.execute(
      `SELECT id, text, shown FROM moments WHERE shown LIKE '%"webAsk"%' OR shown LIKE '%"lookupOffer"%'`,
    );
    for (const row of r.rows) {
      const { webAsk, lookupOffer, ...rest } = parsedShown(row.shown);
      if (!webAsk && !lookupOffer) continue;
      const ask = (webAsk ?? {}) as { question?: string; query?: string };
      const asked = /^Q: ([\s\S]*?)\nA: /.exec(row.text as string)?.[1] ?? '';
      if (may([asked, ask.question ?? '', ask.query ?? ''])) continue;
      await db.execute('UPDATE moments SET shown = ? WHERE id = ?', [
        JSON.stringify(rest),
        row.id as number,
      ]);
    }
  });

type SavedMedia = { momentId?: number; momentAt?: number; alternates?: SavedMedia[] };

/**
 * Moments are being deleted ([where]): the saved replies that showed one of them (its picture,
 * what was said in it) stop showing it, or it would come back from the reply.
 */
async function forgetShownMoments(where: string, params: (number | string)[]) {
  const db = await getDb();
  const r = await db.execute(`SELECT id, shown FROM moments WHERE shown LIKE '%"momentAt"%'`);
  if (!r.rows.length) return;
  const going = await db.execute(`SELECT id, at FROM moments WHERE ${where}`, params);
  const ids = new Set(going.rows.map((x) => x.id as number));
  const times = new Set(going.rows.map((x) => x.at as number));
  const kept = (all: SavedMedia[]): SavedMedia[] =>
    all
      .filter((m) => (m.momentId != null ? !ids.has(m.momentId) : !times.has(m.momentAt ?? 0)))
      .map((m) => (m.alternates ? { ...m, alternates: kept(m.alternates) } : m));
  for (const row of r.rows) {
    const shown = parsedShown(row.shown);
    if (ids.has(row.id as number) || !Array.isArray(shown.media)) continue;
    const next = JSON.stringify({ ...shown, media: kept(shown.media as SavedMedia[]) });
    if (next !== row.shown)
      await db.execute('UPDATE moments SET shown = ? WHERE id = ?', [next, row.id as number]);
  }
}

/** One saved moment, or null when it is gone. */
export async function momentOf(id: number): Promise<Moment | null> {
  const db = await getDb();
  const r = await db.execute(`${MOMENT_SELECT} WHERE m.id = ?`, [id]);
  return r.rows.length ? toMoment(r.rows[0]) : null;
}

/** A saved fact of the owner by its words, and its words by its id (undefined: gone). */
export async function factIdOf(text: string): Promise<number | undefined> {
  const db = await getDb();
  const r = await db.execute(
    "SELECT id FROM facts WHERE text = ? AND speaker_id IS NULL AND status = 'saved' LIMIT 1",
    [text],
  );
  return r.rows[0]?.id as number | undefined;
}
export async function factOf(id: number): Promise<string | undefined> {
  const db = await getDb();
  const r = await db.execute('SELECT text FROM facts WHERE id = ?', [id]);
  return r.rows[0]?.text as string | undefined;
}

/**
 * A saved answer's words are replaced. [shown]: what goes with the new ones, when another version
 * of the answer is shown (Try again kept both); 'same' when it is the same answer put right, which
 * keeps its card, sources and buttons.
 */
export const rewriteExchange = (
  id: number,
  question: string,
  answer: string,
  shown: { card?: ResultCard; shown?: object } | 'same' = {},
): Promise<void> =>
  inShownTurn(async () => {
    const db = await getDb();
    const text = exchangeText(question, answer);
    if (shown === 'same')
      await db.execute(
        "UPDATE moments SET text = ?, embedded = 0 WHERE id = ? AND kind = 'answer'",
        [text, id],
      );
    else
      await db.execute(
        "UPDATE moments SET text = ?, card = ?, shown = ?, embedded = 0 WHERE id = ? AND kind = 'answer'",
        [
          text,
          shown.card ? JSON.stringify(shown.card) : null,
          shown.shown ? JSON.stringify(shown.shown) : null,
          id,
        ],
      );
  });

/**
 * Saves a fact about the owner. A relative day in it ("my appointment is tomorrow at 9") is
 * written as its real date, counted from [saidAt] (when it was said; now for "remember that…"),
 * so the fact still reads right on a later day.
 */
export async function saveFact(
  text: string,
  status: 'saved' | 'suggested' = 'saved',
  saidAt = Date.now(),
) {
  const db = await getDb();
  await db.execute('INSERT INTO facts (text, status, at) VALUES (?, ?, ?)', [
    withRealDates(text, new Date(saidAt)),
    status,
    saidAt,
  ]);
}

/**
 * A fact told again with another value takes the place of the saved facts it replaces
 * ([replaced]: their ids; fact-extraction.ts replacedBy), in one step.
 */
export async function replaceFacts(replaced: number[], text: string, saidAt = Date.now()) {
  const db = await getDb();
  for (const id of replaced) await db.execute('DELETE FROM facts WHERE id = ?', [id]);
  await saveFact(text, 'saved', saidAt);
}

/** A suggested fact the owner approved; dated from when it was suggested, if it wasn't yet. */
export async function approveFact(id: number) {
  const db = await getDb();
  const r = await db.execute('SELECT text, at FROM facts WHERE id = ?', [id]);
  const row = r.rows[0];
  if (!row) return;
  const text = withRealDates(row.text as string, new Date(row.at as number));
  // Approved against a saved fact about exactly the same thing: the new value takes its place.
  const old = await db.execute(
    "SELECT id, text FROM facts WHERE status = 'saved' AND speaker_id IS NULL AND id != ?",
    [id],
  );
  for (const o of old.rows)
    if (contradicts(text, o.text as string, new Date(row.at as number)))
      await db.execute('DELETE FROM facts WHERE id = ?', [o.id as number]);
  await db.execute("UPDATE facts SET text = ?, status = 'saved' WHERE id = ?", [text, id]);
}

/** A new embedder file may place text slightly differently: re-embed every memory once. */
async function reembedIfModelChanged() {
  const db = await getDb();
  const r = await db.execute("SELECT value FROM meta WHERE key = 'embedder'");
  if (!embedderChanged((r.rows[0]?.value as string | undefined) ?? null, EMBEDDER_FILE.name))
    return;
  // Old vectors stay searchable until each is replaced.
  await db.execute('UPDATE moments SET embedded = 0');
  await db.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('embedder', ?)", [
    EMBEDDER_FILE.name,
  ]);
}

/** Gives saved photos a vector of the image itself, so they're found by what they show. */
async function embedPendingPhotos(
  limit = PHOTO_EMBED_BATCH,
  isBusy: () => boolean = () => false,
): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, photo_path FROM moments WHERE photo_path IS NOT NULL AND image_embedded = 0 ORDER BY id DESC LIMIT ?',
    [limit],
  );
  let done = 0;
  for (const row of r.rows) {
    // One photo per native call, so a question waiting for the embedder gets it within one photo.
    if (isBusy()) break;
    const id = row.id as number;
    const path = row.photo_path as string;
    try {
      if (SidekickNative.fileExists(path)) {
        const t0 = Date.now();
        const v = await embedPhoto(path);
        // vec0 tables ignore OR REPLACE: delete first so re-embedding works.
        await db.execute('DELETE FROM photos_vec WHERE id = ?', [id]);
        await db.execute('INSERT INTO photos_vec (id, embedding) VALUES (?, ?)', [id, vecParam(v)]);
        console.log(`[embed] photo ${id}, ${Date.now() - t0} ms`);
      }
    } catch (e) {
      // A photo that can't be read is skipped rather than retried forever.
      console.log(`[embed] photo ${id} failed: ${errorLabel(e)}`);
    }
    await db.execute('UPDATE moments SET image_embedded = 1 WHERE id = ?', [id]);
    done++;
  }
  return done;
}

/**
 * Embeds moments that don't have a vector yet: text always; photos (slow: the vision encoder) and
 * photo text reading only when [opts.photos] (idle time, never while a question waits). Photo
 * work stops as soon as [opts.isBusy] says a question started.
 */
export async function embedPending(
  limit = 64,
  opts: { photos?: boolean; isBusy?: () => boolean; noWait?: boolean } = {},
): Promise<number> {
  // One run at a time: overlapping runs picked the same rows and embedded each photo 2-3 times,
  // queueing on the embedder (slow questions, battery drain). Idle-time callers skip when a run
  // is going; a question's text-only catch-up waits for it (photo runs yield to questions).
  // Phone storage full: vectors wait (search still works on what is stored).
  if (!mayGrowMemory()) return 0;
  return (await embedOnce(opts.noWait || opts.photos !== false, limit, opts)) ?? 0;
}

const embedOnce = oneRunAtATime(
  (limit: number, opts: { photos?: boolean; isBusy?: () => boolean }) =>
    embedPendingNow(limit, opts),
);

async function embedPendingNow(
  limit: number,
  opts: { photos?: boolean; isBusy?: () => boolean },
): Promise<number> {
  const photosToo = opts.photos ?? true;
  const isBusy = opts.isBusy ?? (() => false);
  if (photosToo) await readPendingPhotoText(8, isBusy).catch(() => 0);
  if (!isDownloaded(EMBEDDER_FILE)) return 0;
  await reembedIfModelChanged();
  const photos = photosToo ? await embedPendingPhotos(PHOTO_EMBED_BATCH, opts.isBusy) : 0;
  // A few at a time, newest first, with a look in between whether a question came: 64 in one call
  // held the model for about 20 s, and the question waited for it (Pixel 5, 27 Dec, after a restore).
  let texts = 0;
  while (texts < limit && !isBusy()) {
    const n = await embedTexts(Math.min(TEXT_EMBED_BATCH, limit - texts));
    texts += n;
    if (n < TEXT_EMBED_BATCH) break;
  }
  return photos + texts;
}

/** Gives the newest [limit] notes without a vector theirs; returns how many. */
async function embedTexts(limit: number): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    "SELECT id, text, place FROM moments WHERE embedded = 0 AND text != '' ORDER BY id DESC LIMIT ?",
    [limit],
  );
  if (!r.rows.length) return 0;
  const t0 = Date.now();
  const vecs = await embedFitting(
    (texts) => SidekickNative.embed(modelPath(EMBEDDER_FILE), texts, EMBED_DIMS),
    r.rows.map((x) =>
      embedDocument(x.place ? `${x.text as string} (in ${x.place as string})` : (x.text as string)),
    ),
  );
  await db.transaction(async (tx) => {
    for (let i = 0; i < r.rows.length; i++) {
      // vec0 tables ignore OR REPLACE (re-embedding after OCR failed): delete first.
      await tx.execute('DELETE FROM moments_vec WHERE id = ?', [r.rows[i].id as number]);
      await tx.execute('INSERT INTO moments_vec (id, embedding) VALUES (?, ?)', [
        r.rows[i].id as number,
        vecParam(vecs[i]),
      ]);
      await tx.execute('UPDATE moments SET embedded = 1 WHERE id = ?', [r.rows[i].id as number]);
    }
  });
  console.log(`[embed] ${r.rows.length} items, ${Date.now() - t0} ms`);
  return r.rows.length;
}

/** How many memories still need a vector (0 if the embedder isn't downloaded). */
export async function countPendingEmbeds(): Promise<number> {
  if (!isDownloaded(EMBEDDER_FILE)) return 0;
  await reembedIfModelChanged();
  const db = await getDb();
  const r = await db.execute(
    "SELECT COUNT(*) AS n FROM moments WHERE (embedded = 0 AND text != '') OR (photo_path IS NOT NULL AND image_embedded = 0)",
  );
  return (r.rows[0]?.n as number | undefined) ?? 0;
}

const MOMENT_SELECT =
  // Unnamed voices show as their automatic label ("Person 3") in lists and prompts.
  // A voice from a broadcast is never shown as a person.
  `SELECT m.*, CASE WHEN s.heard_as = 'broadcast' AND s.name IS NULL THEN '${BROADCAST_LABEL}' ELSE ${speakerLabelSql('s')} END AS name, s.is_owner FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id`;

/** Hybrid search: meaning (vectors) + exact words (FTS5), narrowed by time words in the question. */
export async function searchMemory(
  question: string,
  k = 8,
  now = new Date(),
  opts: {
    words?: boolean;
    chat?: boolean;
    /**
     * Only the notes that really match (a word of the question found in them, or a vector far
     * above the crowd), never the merely nearest: for a question that is not about the owner's
     * memories, where the nearest notes are about something else and only make the prompt long.
     */
    sure?: boolean;
    /** Told when nothing matched in the time asked and the match is from a wider look (widen-logic.ts). */
    onWiden?: (w: { asked: string | null; window: string; at: number }) => void;
  } = {},
): Promise<Moment[]> {
  const db = await getDb();
  const win = timeWindow(question, now);
  const lists: number[][] = [];
  // The ones that really match (a word found in them, or a vector far above the crowd), not
  // only the nearest: a wider look is made only for those.
  const sure = new Set<number>();
  // words: exact words only (FTS5), without loading the memory-search model (see assistant.ts).
  // Nor while a photo has that model: its seconds can't be cut short, and most questions need no note.
  if (!opts.words && !photoInHand() && isDownloaded(EMBEDDER_FILE)) {
    try {
      // The embedder is loaded for the question anyway: first catch up on memories still waiting
      // for an idle-time batch, so every memory is searchable by meaning, not only by words.
      // Capped: at ~0.34 s per memory on a Pixel 5, the newest 4 add at most ~1.4 s; idle time does
      // the rest, and until then they are found by their words.
      // Text only: a photo vector takes 10-80 s, so photos are left to idle time.
      // Not for a question that only takes along what surely matches ([opts.sure]): after a restore
      // thousands wait, and each such question paid for this before its first word.
      if (!opts.sure) await embedPending(QUESTION_CATCH_UP, { photos: false, noWait: true });
      const [qv] = await SidekickNative.embed(
        modelPath(EMBEDDER_FILE),
        [embedQuery(question)],
        EMBED_DIMS,
      );
      const r = await db.execute(
        'SELECT id, distance FROM moments_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance',
        [vecParam(qv), win ? 200 : k * 3],
      );
      lists.push(r.rows.map((x) => x.id as number));
      const z = robustZ(r.rows.map((x) => -(x.distance as number)));
      r.rows.forEach((x, i) => z[i] >= Z_SURE && sure.add(x.id as number));
      // The same question vector against the photos themselves (one shared space).
      const p = await db.execute(
        'SELECT id FROM photos_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance',
        [vecParam(qv), imageHits(!!win)],
      );
      lists.push(p.rows.map((x) => x.id as number));
    } catch (e) {
      console.log(`[memory] vector search failed: ${errorLabel(e)}`);
    }
  }
  const fq = ftsQuery(question);
  if (fq) {
    const r = await db.execute(
      'SELECT rowid AS id FROM moments_fts WHERE moments_fts MATCH ? ORDER BY rank LIMIT ?',
      [fq, k * 3],
    );
    lists.push(r.rows.map((x) => x.id as number));
    for (const x of r.rows) sure.add(x.id as number);
  }
  console.log(`[memory] search lists (text vec, photo vec, words): ${lists.map((l) => l.length)}`);
  let ids = fuseRankings(lists);
  // Screen text: how recently it was seen is part of the ranking ("that page I just read"), on
  // the same timeline as everything else (screen-memory-logic.ts rankWithRecency).
  ids = await withScreenRecency(db, ids, now.getTime());
  if (win) {
    const r = await db.execute('SELECT id FROM moments WHERE at >= ? AND at < ? ORDER BY at DESC', [
      win.from,
      win.to,
    ]);
    const inWin = new Set(r.rows.map((x) => x.id as number));
    const ranked = ids.filter((id) => inWin.has(id));
    let wider: number[] = [];
    if (!ranked.length && sure.size) {
      // Nothing matched inside the time asked, but something really matches outside it: the
      // window is widened in code (a day, a week, a month, everything), narrowest first.
      const when = await db.execute(
        `SELECT id, at FROM moments WHERE id IN (${[...sure].map(() => '?').join(',')})`,
        [...sure],
      );
      const at = new Map(when.rows.map((x) => [x.id as number, x.at as number]));
      for (const rung of widerWindows(win, now.getTime())) {
        wider = ids.filter(
          (id) => sure.has(id) && (at.get(id) ?? -1) >= rung.from && (at.get(id) ?? -1) < rung.to,
        );
        if (wider.length) {
          opts.onWiden?.({
            asked: parseTimeRange(question, now)?.label ?? null,
            window: rung.label,
            at: at.get(wider[0]) ?? now.getTime(),
          });
          break;
        }
      }
    }
    // Nothing matched by content inside the window: fall back to the window's most recent moments.
    ids = ranked.length ? ranked : wider.length ? wider : [...inWin];
  }
  ids = await narrowByPlaceOrPerson(question, ids);
  if (opts.sure) ids = ids.filter((id) => sure.has(id));
  ids = ids.slice(0, k * 3);
  if (!ids.length) return [];
  const r = await db.execute(
    `${MOMENT_SELECT} WHERE m.id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  const byId = new Map(r.rows.map((x) => [x.id as number, toMoment(x)]));
  // Sidekick's own text answers are not evidence: recalling them makes an old "I don't know"
  // (or an old mistake) repeat itself. Photo answers stay, since they describe what was seen.
  // The memory route lets a few through ([opts.chat], CHAT_RECALL_MAX), after the other notes:
  // "what did you tell me about cooking chicken" is answered from that earlier exchange, and
  // the answer can quote it and open it in the chat.
  const found = pickRecalled(
    ids.map((id) => byId.get(id)).filter((m): m is Moment => !!m),
    k,
    !!opts.chat,
  );
  for (const m of found) if (m.kind === 'photo') m.withPeople = await peopleAround(m.id);
  return found;
}

/**
 * "What did Sam say", "what did I see in Leeds": keep only moments with that named person (as the
 * speaker or around a photo) or at that place. Falls back to their most recent moments when no
 * ranked result matches, and to the unfiltered results when the name has no moments at all.
 */
async function narrowByPlaceOrPerson(question: string, ids: number[]): Promise<number[]> {
  const db = await getDb();
  const places = (
    await db.execute('SELECT DISTINCT place FROM moments WHERE place IS NOT NULL')
  ).rows.map((x) => x.place as string);
  const people = (await db.execute('SELECT id, name FROM speakers WHERE name IS NOT NULL')).rows;
  let wanted: Set<number> | null = null;
  // A place the user named ("the gym"): moments recorded inside it.
  const atNamed = await momentIdsAtNamedPlace(question).catch(() => null);
  if (atNamed?.length) wanted = new Set(atNamed);
  const place = atNamed?.length ? null : mentionedName(question, places);
  if (place) {
    const r = await db.execute(
      'SELECT id FROM moments WHERE place = ? ORDER BY at DESC LIMIT 500',
      [place],
    );
    wanted = new Set(r.rows.map((x) => x.id as number));
  }
  const person = mentionedName(
    question,
    people.map((x) => x.name as string),
  );
  if (person) {
    const pid = people.filter((x) => x.name === person).map((x) => x.id as number);
    const marks = pid.map(() => '?').join(',');
    const r = await db.execute(
      `SELECT id FROM moments WHERE speaker_id IN (${marks})
       UNION SELECT moment_id FROM moment_people WHERE speaker_id IN (${marks})
       UNION SELECT rowid FROM moments_fts WHERE moments_fts MATCH ?
       ORDER BY 1 DESC LIMIT 500`,
      [...pid, ...pid, `"${person.replace(/"/g, '')}"`],
    );
    const byPerson = new Set(r.rows.map((x) => x.id as number));
    wanted = wanted ? new Set([...wanted].filter((id) => byPerson.has(id))) : byPerson;
  }
  if (!wanted || !wanted.size) return ids;
  const kept = ids.filter((id) => wanted.has(id));
  return kept.length ? kept : [...wanted];
}

/** The last photo taken or sent in the app that is still kept ("the photo I just took"). */
export async function latestPhoto(): Promise<Moment | null> {
  const db = await getDb();
  const r = await db.execute(
    `${MOMENT_SELECT} WHERE m.kind = 'photo' AND m.photo_path IS NOT NULL ORDER BY m.at DESC LIMIT 1`,
  );
  return r.rows.length ? toMoment(r.rows[0]) : null;
}

export async function recentMoments(limit = 100, offset = 0): Promise<Moment[]> {
  const db = await getDb();
  const r = await db.execute(`${MOMENT_SELECT} ORDER BY m.at DESC LIMIT ? OFFSET ?`, [
    limit,
    offset,
  ]);
  return r.rows.map(toMoment);
}

/** What was said and asked between [from] and [to], oldest first ("what did we talk about today"). */
export async function momentsBetween(from: number, to: number, limit = 400): Promise<Moment[]> {
  const db = await getDb();
  const r = await db.execute(
    `${MOMENT_SELECT} WHERE m.at >= ? AND m.at < ? AND m.kind IN ('speech', 'answer', 'question')
     AND length(m.text) > 0 ORDER BY m.at DESC LIMIT ?`,
    [from, to, limit],
  );
  return r.rows.map(toMoment).reverse();
}

export async function savedFacts(): Promise<
  { id: number; text: string; status: string; at: number }[]
> {
  const db = await getDb();
  // The owner's facts only; facts about other people are on their pages (people.ts).
  const r = await db.execute(
    'SELECT id, text, status, at FROM facts WHERE speaker_id IS NULL ORDER BY at DESC',
  );
  // Suggestions saved by older versions that today's checks reject ("My name is [Name].",
  // "Please provide the conversation…") are dropped, not shown.
  const stale = r.rows.filter(
    (x) => x.status === 'suggested' && isStaleSuggestion(x.text as string),
  );
  for (const x of stale) await db.execute('DELETE FROM facts WHERE id = ?', [x.id as number]);
  return r.rows
    .filter((x) => !stale.includes(x))
    .map((x) => ({
      id: x.id as number,
      text: x.text as string,
      status: x.status as string,
      at: x.at as number,
    }));
}

export async function listSpeakers() {
  const db = await getDb();
  const r = await db.execute(
    'SELECT s.id, s.name, s.is_owner, s.consented_at, s.suggested_name, s.label_no, s.description, s.description_no, s.name_auto, s.notes, s.heard_as, COUNT(m.id) AS n FROM speakers s LEFT JOIN moments m ON m.speaker_id = s.id GROUP BY s.id ORDER BY n DESC',
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    name: (x.name as string | null) ?? null,
    isOwner: x.is_owner === 1,
    consented: x.consented_at != null,
    suggestedName: (x.suggested_name as string | null) ?? null,
    labelNo: (x.label_no as number | null) ?? null,
    description: (x.description as string | null) ?? null,
    descriptionNo: (x.description_no as number | null) ?? null,
    /** Named automatically from "my name is …" (not yet confirmed by the user). */
    nameAuto: x.name_auto === 1,
    notes: (x.notes as string | null) ?? '',
    /** A voice from a TV, radio or video: kept apart from people (People shows them folded). */
    broadcast: x.heard_as === 'broadcast',
    moments: x.n as number,
  }));
}

/** One person, for their page. */
export async function getSpeaker(id: number) {
  return (await listSpeakers()).find((s) => s.id === id) ?? null;
}

export async function speakerMoments(id: number, limit = 100): Promise<Moment[]> {
  const db = await getDb();
  const r = await db.execute(`${MOMENT_SELECT} WHERE m.speaker_id = ? ORDER BY m.at DESC LIMIT ?`, [
    id,
    limit,
  ]);
  return r.rows.map(toMoment);
}

export async function nameSpeaker(id: number, name: string) {
  const db = await getDb();
  const before = await labelOfSpeaker(id);
  // The user's own name for the voice: no longer auto, and any pending guess is dropped.
  await db.execute(
    "UPDATE speakers SET name = ?, name_auto = 0, suggested_name = NULL, suggested_count = 0, heard_as = CASE WHEN ? IS NOT NULL AND heard_as = 'broadcast' THEN 'met' ELSE heard_as END WHERE id = ?",
    [name.trim() || null, name.trim() || null, id],
  );
  await notesFollowLabel(id, before);
}

// --- Deleting ---

/** The photo and audio files of the moments being deleted go with them. */
async function deletePhotos(where: string, params: (number | string)[]) {
  const db = await getDb();
  const r = await db.execute(
    `SELECT photo_path, audio_path FROM moments WHERE (photo_path IS NOT NULL OR audio_path IS NOT NULL) AND ${where}`,
    params,
  );
  for (const x of r.rows) {
    if (x.photo_path) SidekickNative.deleteFile(x.photo_path as string);
    if (x.audio_path) SidekickNative.deleteFile(x.audio_path as string);
  }
}

async function deleteMoments(where: string, params: (number | string)[]) {
  const db = await getDb();
  // Never in the way of the delete itself.
  await inShownTurn(() => forgetShownMoments(where, params)).catch((e) =>
    console.log(`[memory] answers that showed a deleted moment not changed: ${errorLabel(e)}`),
  );
  await deletePhotos(where, params);
  // Thumbnails and fast vectors of camera and video frames (frame_meta, video_segments and the
  // moments' other rows go with the moments by their foreign keys).
  await beforeMomentsDeleted(where, params);
  for (const table of ['moments_vec', 'photos_vec']) {
    await db.execute(
      `DELETE FROM ${table} WHERE id IN (SELECT id FROM moments WHERE ${where})`,
      params,
    );
  }
  await db.execute(`DELETE FROM moments WHERE ${where}`, params);
  await afterMomentsDeleted();
  scheduleReclaim();
}

/** One video read from a link or file: its text, its frames and its listing, all of it. */
export async function forgetVideo(sourceId: number) {
  const ids =
    '(SELECT moment_id FROM video_segments WHERE source_id = ? UNION SELECT moment_id FROM frame_meta WHERE video_source = ?)';
  await deleteMoments(`id IN ${ids}`, [sourceId, sourceId]);
  const db = await getDb();
  await db.execute('DELETE FROM video_sources WHERE id = ?', [sourceId]);
}

export const deleteMoment = (id: number) => deleteMoments('id = ?', [id]);
/** A time span: its memories, and what Sidekick did then (activity.ts). */
export const deleteRange = async (from: number, to: number) => {
  await deleteMoments('at >= ? AND at < ?', [from, to]);
  await deleteActivity(from, to);
  for (const f of afterRangeDeleted) await Promise.resolve(f(from, to)).catch(() => {});
};
/**
 * Told which stretch of time was deleted, to clear what the running chat still holds from it (its
 * turns, the last reply, the things "that" can mean): left in, the next request was sorted
 * after an exchange the owner had just had deleted (assistant.ts).
 */
export const afterRangeDeleted: ((from: number, to: number) => void | Promise<void>)[] = [];
/** How many memories are from [from, to) (for the delete confirmation). */
export async function countMoments(from: number, to: number): Promise<number> {
  const db = await getDb();
  const r = await db.execute('SELECT COUNT(*) AS n FROM moments WHERE at >= ? AND at < ?', [
    from,
    to,
  ]);
  return (r.rows[0]?.n as number | undefined) ?? 0;
}
/** Everything one data source added (e.g. kind 'file'). */
export const deleteKind = (kind: string) => deleteMoments('kind = ?', [kind]);

export async function deleteSpeaker(id: number) {
  await deleteMoments('speaker_id = ?', [id]);
  const db = await getDb();
  await db.execute('DELETE FROM speakers WHERE id = ?', [id]);
  await syncOwnerVoice();
}

/** Told what was forgotten (the identifying strings), to clear what is kept elsewhere in memory. */
export const afterFactsForgotten: ((needles: string[]) => void | Promise<void>)[] = [];

/** Most memories a single code may take with it; a string common to more is only matched whole. */
const FORGET_MAX_PER_CODE = 25;

/**
 * Forgetting a fact reaches everywhere it was kept, not only the facts list: the lines where it
 * was said and the answers that gave it back (their text, search index and embedding), the
 * conversation notes (summaries), text read from photos and video frames, the record of what
 * Sidekick did, and the running chat (afterFactsForgotten). A saved note of the owner's own is
 * theirs to delete from Notes and is not touched.
 */
export async function forgetFactEverywhere(texts: string[]) {
  const needles = [...new Set(texts.flatMap(needlesOf))];
  if (!needles.length) return;
  const db = await getDb();
  // LIKE only narrows the rows read; a row goes only when the exact fact or code stands in it
  // (containsExact), so a near miss ("133071", "A3307B") is never removed.
  const hits = async (sql: string, n: string, col: string) =>
    (await db.execute(sql, [likeOf(n)])).rows.filter((r) => containsExact(r[col] as string, n));
  for (const n of needles) {
    const whole = texts.some((t) => needlesOf(t)[0] === n);
    const moments = await hits(
      "SELECT id, text FROM moments WHERE lower(text) LIKE ? ESCAPE '\\'",
      n,
      'text',
    );
    if (moments.length > 0 && (whole || moments.length <= FORGET_MAX_PER_CODE)) {
      const ids = moments.map((r) => r.id as number);
      for (let k = 0; k < ids.length; k += 200) {
        const part = ids.slice(k, k + 200);
        await deleteMoments(`id IN (${part.map(() => '?').join(',')})`, part);
      }
    } else if (moments.length > FORGET_MAX_PER_CODE) continue;
    for (const r of await hits(
      "SELECT id, item || ' ' || note AS t FROM activity WHERE lower(item || ' ' || note) LIKE ? ESCAPE '\\'",
      n,
      't',
    ))
      await db.execute('DELETE FROM activity WHERE id = ?', [r.id as number]);
    for (const r of await hits(
      "SELECT key, value FROM meta WHERE key = 'conversationNotes.live' AND lower(value) LIKE ? ESCAPE '\\'",
      n,
      'value',
    ))
      await db.execute('DELETE FROM meta WHERE key = ?', [r.key as string]);
    for (const r of await hits(
      "SELECT id, text FROM gallery WHERE lower(text) LIKE ? ESCAPE '\\'",
      n,
      'text',
    ))
      await db.execute("UPDATE gallery SET text = '' WHERE id = ?", [r.id as number]);
  }
  for (const f of afterFactsForgotten) await Promise.resolve(f(needles)).catch(() => {});
}

export async function deleteFact(id: number) {
  const db = await getDb();
  const r = await db.execute('SELECT text FROM facts WHERE id = ?', [id]);
  await db.execute('DELETE FROM facts WHERE id = ?', [id]);
  const text = r.rows[0]?.text as string | undefined;
  if (text) await forgetFactEverywhere([text]);
}

export async function deleteEverything() {
  SidekickNative.journalDrain();
  SidekickNative.screenClearPending?.();
  await deleteMoments('1 = 1', []);
  const db = await getDb();
  await db.execute('DELETE FROM speakers');
  unsaved.clear();
  lastHeard.clear();
  pushOwnerVoice(null);
  SidekickNative.clearLearnedVoice?.(); // the voice learned passively in voice chat
  await db.execute('DELETE FROM facts');
  await db.execute('DELETE FROM followups');
  await db.execute('DELETE FROM contacts');
  // The record of what Sidekick did.
  await db.execute('DELETE FROM activity');
  // Phone search's photo index (the photos themselves are not touched).
  await db.execute('DELETE FROM gallery_vec');
  await db.execute('DELETE FROM gallery');
  // Scenes, the videos read from links, and the fast frame vectors.
  await clearTimeline();
  liveTranscript.clear();
  await reclaimSpace({ force: true });
}

/** Applies the retention setting. */
export async function applyRetention(now = Date.now()) {
  const days = getSettings().retentionDays;
  if (days <= 0) return;
  await deleteMoments('at < ?', [now - days * 86_400_000]);
  // The record of what Sidekick did is kept as long as memories are.
  await deleteActivity(0, now - days * 86_400_000);
}

/** Everything as JSON + original photos in one zip; returns the file path. */
export async function exportEverything(): Promise<string> {
  const db = await getDb();
  const moments = (
    await db.execute(
      `SELECT id, kind, at, text, speaker_id, photo_path FROM moments${getSettings().screenInBackup ? '' : " WHERE kind != 'screen'"} ORDER BY at`,
    )
  ).rows;
  const people = (
    await db.execute(
      'SELECT id, name, is_owner, consented_at, label_no, description, notes FROM speakers',
    )
  ).rows;
  const facts = (await db.execute('SELECT id, text, status, at, speaker_id FROM facts')).rows;
  const followups = (
    await db.execute(
      'SELECT id, kind, title, due_at, all_day, when_text, status, created_at, person_id FROM followups',
    )
  ).rows;
  const activity = (
    await db.execute('SELECT at, tool, kind, app, item, status, note, by FROM activity ORDER BY at')
  ).rows;
  // What the camera and link videos added beyond the moments: frame details, scenes, videos.
  const frames = (
    await db.execute(
      'SELECT moment_id, src, lens, w, h, sharp, dark, motion, ocr_text, caption, scene_id, video_source, video_ms FROM frame_meta ORDER BY moment_id',
    )
  ).rows;
  const scenes = (
    await db.execute(
      'SELECT id, start_at, end_at, place, lat, lon, key_moment_id, n_frames, caption, kind FROM scenes ORDER BY start_at',
    )
  ).rows;
  const videos = (
    await db.execute(
      'SELECT id, kind, url, title, channel, duration_ms, ingested_at, captions, state FROM video_sources ORDER BY id',
    )
  ).rows;
  const videoSegments = (
    await db.execute(
      'SELECT moment_id, source_id, t_start_ms, t_end_ms FROM video_segments ORDER BY source_id, t_start_ms',
    )
  ).rows;
  const json = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      // What Sidekick did for you (Memory → Activity).
      activity,
      frames,
      scenes,
      videos,
      videoSegments,
      moments: moments.map((m) => ({
        ...m,
        photo_path: m.photo_path ? `photos/${String(m.photo_path).split('/').pop()}` : null,
      })),
      people,
      facts,
      followups,
    },
    null,
    2,
  );
  const photos = moments.map((m) => m.photo_path as string | null).filter((p): p is string => !!p);
  const dest = `${SidekickNative.getDeviceInfo().filesDir}/exports/sidekick-export-${Date.now()}.zip`;
  return SidekickNative.exportZip(json, photos, dest);
}
