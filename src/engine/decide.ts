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
  type Decision,
} from './decide-logic';

/**
 * The decision for [question]. What is offered follows the app's state, never the words: "draft"
 * (send or cancel) only while a draft waits, "edit_photo" only with a photo, and the request says when
 * a photo comes with it. "make_picture" is always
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
    /** The chat's last exchange, when recent: read only when the model says the request is a follow-up. */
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
      !(opts.file && NOT_WITH_FILE.has(t.name)),
  );
  const sort = async (previous?: { q: string; a: string }) => {
    const { text } = await askLlm(
      decidePrompt(question, previous, opts.photo, opts.file, !!opts.previous),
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
  // Sorted on its own first; the last exchange is read only for a reply that needs it (FOLLOW_UP).
  let r = await sort();
  if (r.decision.kind === 'answer' && r.decision.followUp && opts.previous) {
    const again = await sort(opts.previous);
    const decision =
      again.decision.kind === 'do'
        ? { ...again.decision, previous: opts.previous }
        : again.decision;
    r = { decision, reply: `${r.reply} > ${again.reply}` };
  }
  if (r.decision.kind === 'answer' && r.decision.followUp) r.decision = { kind: 'answer' };
  return { decision: r.decision, ms: Date.now() - t0, reply: r.reply };
}
