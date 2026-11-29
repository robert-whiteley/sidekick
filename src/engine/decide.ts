/**
 * What a request needs, decided by the model in any wording or language (decide-logic.ts): an
 * answer, an online lookup, or one phone tool. A short pass with its own system prompt (the tool
 * list with one line each, ~560 tokens), kept read in next to the chat's, so each request costs
 * only its own words and one word of reply (median 1.7 s on the Pixel 5; docs/BENCH.md).
 */
import { askLlm } from './llm';
import {
  catalogSystem,
  decidePrompt,
  DECIDE_TOOLS,
  NOT_WITH_FILE,
  parseClassify,
  parseReply,
  REPLY_SYSTEM,
  replyPrompt,
  type Decision,
} from './decide-logic';

/**
 * The decision for [question]. What is offered follows the app's state, never the words: "draft"
 * (send or cancel) only while a draft waits, "edit_photo" only with a photo, "look" (what the
 * live camera sees now) only while it is on, and the request says when a photo comes with it. "make_picture" is always
 * offered: without the picture model (or on iPhone) its answer says so and offers the download, so
 * a drawing request is never sent to a web search instead. A lookup is offered even with online lookup off:
 * then the answer is offline and the chat offers a web search in the browser instead.
 */
export async function decideRequest(
  question: string,
  opts: {
    draftOpen?: boolean;
    photo?: boolean;
    /** A file is attached in the chat (a question about it is an answer). */
    file?: boolean;
    /** The live camera is on: "look" (what it sees now) is offered. */
    live?: boolean;
    /** The chat's last exchange, when recent: read only when the model says the request replies to it. */
    previous?: { q: string; a: string };
  } = {},
): Promise<{ decision: Decision; ms: number; reply: string }> {
  const t0 = Date.now();
  // With a file attached, a question about a document is about that file: tools that read the
  // camera, the phone or a typed sum aren't offered (NOT_WITH_FILE).
  const tools = DECIDE_TOOLS.filter(
    (t) =>
      (t.name !== 'draft' || opts.draftOpen) &&
      (t.name !== 'edit_photo' || opts.photo) &&
      // The camera's view now only while the live camera is on; with a photo sent, a question
      // is about that photo, not the camera or an earlier photo.
      (t.name !== 'look' || (opts.live && !opts.photo)) &&
      (t.name !== 'last_photo' || !opts.photo) &&
      !(opts.file && NOT_WITH_FILE.has(t.name)),
  );
  const sort = async (previous?: { q: string; a: string }) => {
    const { text } = await askLlm(
      decidePrompt(question, previous, opts.photo, opts.file),
      null,
      () => {},
      {
        system: catalogSystem(tools),
        maxTokens: 5,
        scratch: true,
        cacheSystem: true,
      },
    );
    return { decision: parseClassify(text, tools), reply: text.trim().slice(0, 30) };
  };
  // With a recent exchange, the model first says whether the request replies to it (REPLY_SYSTEM).
  let follow = false;
  let first = '';
  if (opts.previous) {
    const { text } = await askLlm(replyPrompt(question, opts.previous), null, () => {}, {
      system: REPLY_SYSTEM,
      maxTokens: 3,
      scratch: true,
      // Not kept read in: the phone keeps two system prompts (the chat's and the sorter's), and a
      // third kept one pushed them out (a queued question's sort took 30 s on the emulator). Asked
      // under the sorter's prompt instead, its examples moved the sorter's own picks.
      cacheSystem: false,
    });
    follow = parseReply(text);
    first = `${text.trim().slice(0, 10)} > `;
  }
  const r = await sort(follow ? opts.previous : undefined);
  if (follow && r.decision.kind === 'do') r.decision = { ...r.decision, previous: opts.previous };
  r.reply = first + r.reply;
  return { decision: r.decision, ms: Date.now() - t0, reply: r.reply };
}
