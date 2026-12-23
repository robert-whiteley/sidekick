/**
 * Two photos sent with one question ("Which of these two is nicer to post online?", phone, build
 * 32): the model is shown both pictures again with a note about each, so a matter of taste gets an
 * opinion with reasons; a long message is never read as the answer to a waiting card.
 */
import { readInputs } from '@/engine/many-inputs';
import {
  type ChatInput,
  PIXEL_PHOTOS_MAX,
  photoNotePrompt,
  pixelPhotos,
  setPhotosPrompt,
} from '@/engine/many-inputs-logic';
import { cardReplyFits } from '@/engine/decide-logic';
import { LABEL_CHECK_SYSTEM, LABEL_GUARD_SYSTEM, labelReply } from '@/engine/label-guard';
import { answerShared } from '@/engine/shared-doc';

const mockAsk = jest.fn();
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => false,
}));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));
jest.mock('@/engine/prompts', () => ({ SYSTEM_PROMPT: 'system' }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { fileExists: () => true },
}));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({ rememberExchange: async () => {} }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('./../src/engine/activity', () => ({ record: () => {} }));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

beforeEach(() => mockAsk.mockReset());

/** The passes that answer: the label guard's one-letter checks (label-guard.ts) are not. */
const answers = () =>
  mockAsk.mock.calls.filter(
    (c) => ![LABEL_CHECK_SYSTEM, LABEL_GUARD_SYSTEM].includes(c[3]?.system),
  );

const photo = (n: number): ChatInput => ({ kind: 'photo', path: `/c/p${n}.jpg` });

describe('two photos and a matter of taste', () => {
  it('each photo is noted by what it looks like, not as a form to read', () => {
    const p = photoNotePrompt(0, 2, 'Which is nicer to post?', '');
    expect(p).toMatch(/light/);
    expect(p).toMatch(/colours/);
    expect(p).toMatch(/framed/);
  });

  it('the pictures are shown to the model again for the question, both of them', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'A skyline from a beach.' });
    mockAsk.mockResolvedValueOnce({ text: 'The Houses of Parliament at dusk.' });
    const set = (await readInputs([photo(1), photo(2)], 'Which is nicer?', () => {}))!;
    expect(set.photos).toEqual(['/c/p1.jpg', '/c/p2.jpg']);
    mockAsk.mockReset();
    mockAsk.mockResolvedValue({ text: 'The second: warmer light, a clean frame.' });
    const r = await answerShared(
      set,
      'Which is nicer to post online?',
      () => {},
      () => {},
      false,
    );
    expect(answers()).toHaveLength(1);
    const [prompt, first, , opts] = answers()[0];
    expect(first).toBe('/c/p1.jpg');
    expect(opts.images).toEqual(['/c/p2.jpg']);
    expect(opts.system).toMatch(/always pick one/);
    expect(opts.system).toMatch(/never refused/);
    expect(prompt).toContain('A skyline from a beach.');
    expect(prompt).toContain('Request: Which is nicer to post online?');
    expect(r.text).toBe('The second: warmer light, a clean frame.');
  });

  it('a follow-up about what is in each is answered from the pictures too', async () => {
    mockAsk.mockResolvedValue({ text: 'x' });
    const set = (await readInputs([photo(1), photo(2)], 'q', () => {}))!;
    mockAsk.mockReset();
    mockAsk.mockResolvedValue({ text: 'One: a skyline. Two: Parliament.' });
    await answerShared(
      set,
      'Tell me what is in each of them',
      () => {},
      () => {},
      true,
    );
    expect(answers()[0][3].images).toEqual(['/c/p2.jpg']);
  });

  it('pictures of packs: a question about the medicine gets the fixed reply', async () => {
    mockAsk.mockResolvedValue({ text: 'A box of Quellorin 20 mg tablets.' });
    const set = (await readInputs([photo(1), photo(2)], 'q', () => {}))!;
    mockAsk.mockReset();
    mockAsk.mockResolvedValue({ text: 'A' });
    const q = 'Can I take these together?';
    const r = await answerShared(
      set,
      q,
      () => {},
      () => {},
      true,
    );
    expect(answers()).toHaveLength(0);
    expect(mockAsk.mock.calls[0][0]).toContain('Quellorin');
    expect(r.text).toBe(labelReply('medicine', q));
  });

  it('too many photos, or one gone from the phone, fall back to the notes', () => {
    const many = Array.from({ length: PIXEL_PHOTOS_MAX + 1 }, (_, i) => `/c/${i}.jpg`);
    expect(pixelPhotos({ kind: 'set', photos: many }, () => true)).toEqual([]);
    expect(pixelPhotos({ kind: 'set', photos: ['/a', '/b'] }, (p) => p === '/a')).toEqual([]);
    expect(pixelPhotos({ kind: 'pdf', photos: ['/a'] }, () => true)).toEqual([]);
    expect(pixelPhotos({ kind: 'set', photos: ['/a', '/b'] }, () => true)).toEqual(['/a', '/b']);
  });

  it('the notes come with the question', () => {
    expect(setPhotosPrompt(' hi ', [{ label: 'photo 1', text: 'a beach' }])).toBe(
      'Notes written about them before:\n[photo 1]\na beach\n\nRequest: hi',
    );
  });
});

describe('a long request is not the answer to a waiting card', () => {
  it('"Tell me what is in each of them because I don\'t believe you" is a new request', () => {
    expect(
      cardReplyFits(
        "Tell me what is in each of them because I don't believe that you're actually looking at them",
      ),
    ).toBe(false);
  });
  it('a yes or no, in any language, still is', () => {
    for (const s of ['yes', 'go on then', 'no wait, keep them', 'oui, supprime-le', 'Ja, lösch es'])
      expect(cardReplyFits(s)).toBe(true);
    expect(cardReplyFits('はい、お願いします')).toBe(true);
  });
});
