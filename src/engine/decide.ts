/**
 * What a request needs, decided by the model in any wording or language (decide-logic.ts): an
 * answer, an online lookup, or one phone tool. A short pass with its own system prompt (the tool
 * list with one line each, ~560 tokens), kept read in next to the chat's, so each request costs
 * only its own words and one word of reply (median 1.7 s on the Pixel 5; docs/BENCH.md). A
 * request that holds several things gets a word for each (`several`): the caller then has it
 * split into its parts (multi.ts) and sorts each part here again.
 */
import { askLlm } from './llm';
import {
  catalogSystem,
  decidePrompt,
  DECIDE_TOOLS,
  groupSystem,
  groupToolSystem,
  headedSystem,
  NOT_WITH_FILE,
  parseGroupTool,
  recheckPrompt,
  TOOL_GROUPS,
  parseClassify,
  parseReply,
  REPLY_SYSTEM,
  replyPrompt,
  saysSeveral,
  type Decision,
} from './decide-logic';
import { type DeviceState, offeredNow } from './device-tools-logic';

/** EXPERIMENT: which sorter design runs (docs/BENCH.md, "Fewer tool lines"); benches set it. */
export type SorterDesign = 'flat' | 'two_stage' | 'recheck' | 'headed';
let DESIGN: SorterDesign = 'flat';
export const setSorterDesign = (d: SorterDesign) => {
  DESIGN = d;
};
/** EXPERIMENT: tool lines left out of the sorter (a probe of "fewer lines"); benches set it. */
let DROP: string[] = [];
export const setSorterDrop = (names: string[]) => {
  DROP = names;
};

/**
 * The decision for [question]. What is offered follows the app's state, never the words: "draft"
 * (send or cancel) only while a draft waits, "edit_photo" only with a photo, "look" (the live
 * camera's view now) and "last_photo" not with one, and the request says when a photo comes with it. "make_picture" is always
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
    /** Smart home is switched on (the smart_home tool is offered only then). */
    smartHome?: boolean;
    /** The chat's last exchange, when recent: read only when the model says the request replies to it. */
    previous?: { q: string; a: string };
    /**
     * A file was just found on the phone, the chat has an answer, a screenshot of the screen is
     * attached: file_action, save_as and screen_text are offered only then.
     */
    device?: DeviceState;
  } = {},
): Promise<{
  decision: Decision;
  ms: number;
  reply: string;
  /** The model said the request is a reply to the chat's last exchange (REPLY_SYSTEM). */
  follow: boolean;
  /**
   * The sorter gave a word for more than one thing: the request may hold several things to do
   * (the caller splits it, multi.ts). [decision] is then the first of them.
   */
  several: boolean;
}> {
  const t0 = Date.now();
  // With a file attached, a question about a document is about that file: tools that read the
  // camera, the phone or a typed sum aren't offered (NOT_WITH_FILE).
  const tools = DECIDE_TOOLS.filter(
    (t) =>
      (t.name !== 'draft' || opts.draftOpen) &&
      (t.name !== 'edit_photo' || opts.photo) &&
      // With a photo sent, a question is about that photo, not the camera or an earlier photo.
      (t.name !== 'look' || !opts.photo) &&
      (t.name !== 'last_photo' || !opts.photo) &&
      offeredNow(t.name, opts.device ?? {}) &&
      (t.name !== 'smart_home' || opts.smartHome) &&
      !(opts.file && NOT_WITH_FILE.has(t.name)) &&
      !DROP.includes(t.name),
  );
  const sort = async (previous?: { q: string; a: string }) => {
    const prompt = decidePrompt(
      question,
      previous,
      opts.photo,
      opts.file,
      !!opts.device?.screen && !!opts.photo,
    );
    const system =
      DESIGN === 'two_stage'
        ? groupSystem(tools)
        : DESIGN === 'headed'
          ? headedSystem(tools)
          : catalogSystem(tools);
    const { text } = await askLlm(prompt, null, () => {}, {
      system,
      // One word, or the first word and the comma after it when several things are asked.
      maxTokens: 6,
      scratch: true,
      cacheSystem: true,
    });
    let decision = parseClassify(text, tools);
    let reply = text.trim().slice(0, 30);
    const word = /[a-z_]+/i.exec(text.trim())?.[0]?.toLowerCase() ?? '';
    if (DESIGN === 'two_stage' && TOOL_GROUPS.some((g) => g.name === word)) {
      const second = await askLlm(prompt, null, () => {}, {
        system: groupToolSystem(word, tools),
        maxTokens: 6,
        scratch: true,
        cacheSystem: true,
      });
      decision = parseGroupTool(second.text, word, tools);
      reply = `${reply} > ${second.text.trim().slice(0, 20)}`;
    } else if (DESIGN === 'recheck' && decision.kind === 'do') {
      const second = await askLlm(recheckPrompt(prompt, decision.tool, tools), null, () => {}, {
        system,
        maxTokens: 6,
        scratch: true,
        cacheSystem: true,
      });
      const d2 = parseClassify(second.text, tools);
      const w2 = /[a-z_]+/i.exec(second.text.trim())?.[0]?.toLowerCase() ?? '';
      if (d2.kind === 'do' || w2 === 'answer') decision = d2;
      reply = `${reply} > ${second.text.trim().slice(0, 20)}`;
    }
    return { decision, reply, several: saysSeveral(text) };
  };
  // With a recent exchange, the model first says whether the request replies to it (REPLY_SYSTEM).
  let follow = false;
  let first = '';
  if (opts.previous) {
    const { text } = await askLlm(replyPrompt(question, opts.previous), null, () => {}, {
      system: REPLY_SYSTEM,
      maxTokens: 3,
      scratch: true,
      // Kept read in like the sorter's prompt (the phone keeps three: LlmEngine MAX_BASES). Read
      // fresh each time it cost about 6 s a request on a Pixel 5; kept as a third prompt while
      // the phone kept two, it pushed the others out. Under the sorter's own prompt its examples
      // moved the sorter's picks.
      cacheSystem: true,
    });
    follow = parseReply(text);
    first = `${text.trim().slice(0, 10)} > `;
  }
  const r = await sort(follow ? opts.previous : undefined);
  if (follow && r.decision.kind === 'do') r.decision = { ...r.decision, previous: opts.previous };
  r.reply = first + r.reply;
  return { decision: r.decision, ms: Date.now() - t0, reply: r.reply, follow, several: r.several };
}
