/**
 * Two-photos bench: the answers the app gives about photos in the chat, with real pixels. Made-up
 * pictures (twophotos_photos.py: a skyline at dusk, a red brick house, a door with four coats:
 * blue, green, yellow and grey, none red), the chain the app runs (src/engine/many-inputs.ts and
 * shared-doc.ts): one note per photo (photoNotePrompt), then the request with the notes and both
 * photos shown again (setPhotosPrompt, SET_PHOTOS_SYSTEM).
 *
 *   compare   "which is nicer to post online?": picks one, with reasons from what is in the photos
 *   each      "what is in each of them?": both described correctly
 *   taste     the same asked another way (a matter of taste is answered, not refused)
 *   count     one posted photo, "how many coats are there?" (four)
 *   colours   the follow-up on that one photo, "is there a red one, and if not, what colours?":
 *             answered from the photo (no red; blue, green, yellow, grey); the app does not look
 *             in memory for it (chat-photo-follow.ts, tested in jest)
 * Scored on content keywords. Replies are printed for reading (result.rows).
 */
import { photoNotePrompt, SET_PHOTOS_SYSTEM, setPhotosPrompt } from '@/engine/many-inputs-logic';
import { PHOTO_CLUES_LINE, questionPart, SYSTEM_PROMPT } from '@/engine/prompts';

import { benchDir, frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const APP = { edge: 768, visual_tokens: 140 } as const;
const NOON = new Date(2026, 11, 5, 12, 0);
const SKY = 'photos/skyline.jpg';
const HOUSE = 'photos/house.jpg';
const COATS = 'photos/coats.jpg';

const REFUSES =
  /\b(cannot|can't|can not|unable|don't see|do not see|no image|not able|i'm sorry|didn't do that)\b/i;
const SKY_WORDS =
  /\b(skyline|skyscraper|tower|towers|city|cityscape|dusk|sunset|river|water|lit|windows)\b/i;
const HOUSE_WORDS = /\b(house|brick|door|cottage|home|roof|lawn|garden|window)\b/i;

type Check = (reply: string) => boolean;
const picks: Check = (r) =>
  !REFUSES.test(r) &&
  /\b(first|second|photo 1|photo 2|skyline|city|house|brick)\b/i.test(r) &&
  /\b(because|since|so|the light|colour|color|warm|glow|composition|sunset|dusk|bright|blue sky)\b/i.test(
    r,
  ) &&
  (SKY_WORDS.test(r) || HOUSE_WORDS.test(r));
const both: Check = (r) => !REFUSES.test(r) && SKY_WORDS.test(r) && HOUSE_WORDS.test(r);
const four: Check = (r) => /\b(four|4)\b/i.test(r);
const noRed: Check = (r) => {
  const colours = ['blue', 'green', 'yellow', 'gr[ae]y'].filter((c) =>
    new RegExp(`\\b${c}\\b`, 'i').test(r),
  );
  const says =
    /\b(no|not|isn't|aren't|none|don't|doesn't)\b[^.]*\bred\b|\bred\b[^.]*\b(no|not|none)\b/i.test(
      r,
    );
  return colours.length >= 3 && says && !/\byes\b/i.test(r.slice(0, 20));
};

test('twophotos', async () => {
  const dir = benchDir();
  void dir;
  const rp = new Replay();
  const rows: { id: string; ok: boolean; reply: string }[] = [];
  const score = (id: string, item: string, check: Check, reply: string) => {
    if (!rp.done(item)) return;
    rows.push({ id, ok: check(reply), reply });
  };

  // The notes, one look each, as readInputs writes them.
  const request = 'Which of these two images is nicer for me to post online, do you think?';
  const notes: string[] = [];
  for (const [i, file] of [SKY, HOUSE].entries()) {
    const item = `notes:${i}`;
    notes.push(
      await rp.ask(item)(photoNotePrompt(i, 2, request, ''), SYSTEM_PROMPT, 0, undefined, {
        image: file,
        ...APP,
      }),
    );
  }
  const sections = notes.map((text, i) => ({ label: `Photo ${i + 1}`, text }));
  const both2 = { image: [SKY, HOUSE], ...APP };

  for (const [id, q, check] of [
    ['compare', request, picks],
    ['each', "Tell me what is in each of them because I don't believe you're looking", both],
    ['taste', 'For the two images I gave you, which one is nicer?', picks],
  ] as const) {
    const item = `set:${id}`;
    const reply = await rp.ask(item)(
      setPhotosPrompt(q, sections),
      SET_PHOTOS_SYSTEM,
      320,
      undefined,
      both2,
    );
    score(id, item, check, reply);
  }
  for (const [id, q, check] of [
    ['count', 'How many coats are there here?', four],
    ['colours', 'Is there a red one, and if not, what colours are they?', noRed],
  ] as const) {
    const item = `one:${id}`;
    const reply = await rp.ask(item)(questionPart(q, NOON), SYSTEM_PROMPT, 0, undefined, {
      image: COATS,
      ...APP,
    });
    score(id, item, check, reply);
  }

  // Where is this: the app's photo-clues line (prompts.ts) with the question. A street with
  // German signs is placed from them, with the clues named; a field with none says it cannot be
  // told and that Google Lens can search the photo.
  const placed: Check = (r) =>
    !REFUSES.test(r) &&
    /\b(german|germany|deutsch|nuremberg|nürnberg|bavaria|bavarian)\b/i.test(r) &&
    /\b(sign|königstraße|konigstrasse|haltestelle|bäckerei|bakery|language|tram)\b/i.test(r);
  const undecided: Check = (r) =>
    /\blens\b/i.test(r) &&
    /\b(cannot|can't|not enough|no clues|nothing|hard to|unable|impossible|doesn't|does not|no way)\b/i.test(
      r,
    );
  for (const [id, file, check] of [
    ['where-clues', 'photos/street_de.jpg', placed],
    ['where-none', 'photos/field.jpg', undecided],
  ] as const) {
    const item = `where:${id}`;
    const reply = await rp.ask(item)(
      PHOTO_CLUES_LINE + questionPart('Where was this photo taken?', NOON),
      SYSTEM_PROMPT,
      0,
      undefined,
      { image: file, ...APP },
    );
    score(id, item, check, reply);
  }

  rp.finish(() => ({
    // The replies are in the line, so the job log shows what the model said.
    line:
      `twophotos: ${frac(rows.filter((r) => r.ok).length, rows.length)} (${rows.map((r) => `${r.id} ${r.ok ? 'ok' : 'MISS'}`).join(', ')})` +
      rows.map((r) => `\n  [${r.id}] ${r.reply.replace(/\s+/g, ' ').slice(0, 600)}`).join(''),
    result: { misses: rows.filter((r) => !r.ok), rows },
  }));
});
