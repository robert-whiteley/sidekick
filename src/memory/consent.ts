/**
 * Consent mode: other people's speech is only kept after they agree. The owner asks ("is it OK
 * if I take notes?") and a different voice answers yes within the next 30 seconds.
 *
 * Asked and answered in English, the two patterns below read it at no cost. In any other
 * language (and for English wordings the patterns do not hold) the model reads the two lines,
 * one letter each ([consentAsked], [consentAgreed]): before this, consent asked and given in
 * German or Japanese kept nothing of the other person, with no way to consent by voice
 * (docs/ENGLISH-ONLY-AUDIT.md M11). The passes run in consent mode only, and only when a line of
 * another voice that would be dropped follows a short line of the owner's within the window; a
 * reply that is unclear, a pass that fails or takes too long, and a line with no voice all keep
 * nothing, as before.
 */
const ASK =
  /\b(ok|okay|alright|all right|mind|fine)\b.*\b(take notes|record|recording|transcribe|write this down|note this)\b|\b(can|may) i (record|take notes|transcribe)\b/i;
const YES =
  /^(yes|yeah|yep|yup|sure|of course|ok|okay|fine|go ahead|no problem|absolutely|that's fine|that is fine|i don't mind|no i don't mind|not at all)\b/i;
export const CONSENT_WINDOW_MS = 30_000;

export function isConsentQuestion(text: string): boolean {
  return ASK.test(text);
}

export function isAgreement(text: string): boolean {
  return YES.test(text.trim());
}

export type ConsentAsk = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** A line longer than this is no short question or reply: it is not read for consent. */
export const CONSENT_LINE_CHARS = 240;

export const CONSENT_ASK_SYSTEM =
  'You read one line a person said aloud to the people they are with. Reply with one letter.';

const ASKS =
  'the speaker asks the people present whether they may record, transcribe or take notes of this conversation';
const ASKS_NOT =
  'anything else: a question or remark about another thing (a time, a place, a file, food, what somebody did), or about notes or a recording made before';

/**
 * The question is read twice, with the two answers in the other order the second time, and is a
 * consent question only when both readings say so: asked once, with "yes" first, the model said
 * yes to seven of nine lines that asked for nothing of the kind ("can you pass the salt", "have
 * you seen my keys": neutral bench, 22 Dec). A letter it favours for its place cannot win twice.
 */
export const consentAskPrompt = (line: string, turned = false) =>
  `Line: ${JSON.stringify(line)}
What is the line?
A: ${turned ? ASKS_NOT : ASKS}
B: ${turned ? ASKS : ASKS_NOT}
The letter:`;

export const CONSENT_REPLY_SYSTEM =
  'You read a question one person asked and what another person said next. Reply with one letter.';

const AGREES = 'they agree: yes, go ahead, or that they do not mind';
const NEITHER =
  'neither: they say or ask something else, or it is not clear that they answer the question';

/** Read twice like the question, the answers in the other order the second time. */
export const consentReplyPrompt = (asked: string, reply: string, turned = false) =>
  `Asked: ${JSON.stringify(asked)}
Said next: ${JSON.stringify(reply)}
What is said next?
A: ${turned ? NEITHER : AGREES}
B: they refuse, or would rather not
C: ${turned ? AGREES : NEITHER}
The letter:`;

const letter = (reply: string, among: string): string | null => {
  const m = new RegExp(`^[\\s"'\`*([]*([${among}])(?![a-z])`, 'i').exec(reply.normalize('NFKC'));
  return m ? m[1].toUpperCase() : null;
};

/**
 * Whether the owner's [line] asks to record or take notes: the pattern, else the model's two
 * readings, both of which must say so.
 */
export async function consentAsked(line: string, ask: ConsentAsk): Promise<boolean> {
  const text = line.trim();
  if (!text) return false;
  if (isConsentQuestion(text)) return true;
  if (text.length > CONSENT_LINE_CHARS) return false;
  const read = (turned: boolean) =>
    ask(consentAskPrompt(text, turned), CONSENT_ASK_SYSTEM, 2).catch(() => '');
  if (letter(await read(false), 'AB') !== 'A') return false;
  return letter(await read(true), 'AB') === 'B';
}

/**
 * Whether [reply] agrees to what [asked] asked: the pattern, else the model's two readings, both
 * of which must say so. Anything but a clear yes is no consent.
 */
export async function consentAgreed(
  asked: string,
  reply: string,
  ask: ConsentAsk,
): Promise<boolean> {
  const text = reply.trim();
  if (!text) return false;
  if (isAgreement(text)) return true;
  if (text.length > CONSENT_LINE_CHARS) return false;
  const read = (turned: boolean) =>
    ask(consentReplyPrompt(asked.trim(), text, turned), CONSENT_REPLY_SYSTEM, 2).catch(() => '');
  if (letter(await read(false), 'ABC') !== 'A') return false;
  return letter(await read(true), 'ABC') === 'C';
}

/** The owner's last short line, and whether it asked for consent once that has been read. */
export type OwnerLine = { text: string; at: number; asked?: boolean };

/**
 * Whether a line of another voice at [at] is a yes to the owner asking: the English patterns
 * first; in consent mode, with a reader, the owner's last line inside the window is read once
 * (kept on [last]) and then the reply. [askedAt]: when a consent question was last known asked.
 */
export async function agreesNow(o: {
  text: string | undefined;
  at: number;
  askedAt: number;
  last: OwnerLine | null;
  ask: ConsentAsk | null;
}): Promise<boolean> {
  const text = (o.text ?? '').trim();
  if (!text) return false;
  if (o.at - o.askedAt < CONSENT_WINDOW_MS && o.at >= o.askedAt && isAgreement(text)) return true;
  const last = o.last;
  if (!o.ask || !last || o.at < last.at || o.at - last.at >= CONSENT_WINDOW_MS) return false;
  last.asked ??= await consentAsked(last.text, o.ask);
  return last.asked ? consentAgreed(last.text, text, o.ask) : false;
}

/** Decides whether to keep a non-owner speech clip. */
export function keepOtherSpeech(opts: {
  consentMode: boolean;
  speakerConsented: boolean;
}): boolean {
  return !opts.consentMode || opts.speakerConsented;
}

/**
 * What happens to a line and its voice. A voice is stored only together with a line of theirs
 * that is kept (SPEC 4: voices that have not consented are not stored); until then it lives in
 * memory for the conversation (unsaved-voices.ts). [agrees]: this line is a yes within
 * CONSENT_WINDOW_MS of the owner asking; it counts only when the line has a voice to attach it to.
 */
export function lineFate(o: {
  consentMode: boolean;
  isOwner: boolean;
  hasVoice: boolean;
  consented: boolean;
  agrees: boolean;
}): { keep: boolean; consentNow: boolean } {
  if (o.isOwner) return { keep: true, consentNow: false };
  const consentNow = o.hasVoice && !o.consented && o.agrees;
  return {
    keep: keepOtherSpeech({
      consentMode: o.consentMode,
      speakerConsented: o.consented || consentNow,
    }),
    consentNow,
  };
}
