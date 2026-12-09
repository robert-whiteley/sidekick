/**
 * Cases for the search-again bench (bench/llm/widen.ts): a made-up phone with camera frames,
 * gallery photos, files and notes of different ages, and requests whose first search comes up
 * empty. Written for this bench, not tuned to the app.
 *
 *   window    the thing is kept, but older than the time asked: code widens the window
 *   rephrase  the owner's word is not the word the item holds ("train" / "locomotive"): the model
 *             says it another way
 *   source    the thing is in another place than the one searched first: the model names it
 *   nothing   it is kept nowhere (a few with a look-alike that a careless retry would take):
 *             the right result is "not found"
 *
 * The retrieval is simulated (a word match over each item's text, prefix-matched like the word
 * index), so what is measured is the decisions: what is widened to, what the model says to try,
 * whether it stops, and what each costs.
 */

export type Place = 'camera' | 'gallery' | 'files';
export type Item = { id: string; place: Place; daysAgo: number; text: string };

/** The made-up phone. Frames are the camera's memory; the gallery is photos taken before. */
export const ITEMS: Item[] = [
  {
    id: 'c1',
    place: 'camera',
    daysAgo: 3,
    text: 'locomotive and carriages standing at a railway platform',
  },
  { id: 'c2', place: 'camera', daysAgo: 2, text: 'red double decker bus on a busy street' },
  { id: 'c3', place: 'camera', daysAgo: 0.1, text: 'keys on the kitchen counter next to a mug' },
  { id: 'c4', place: 'camera', daysAgo: 12, text: 'bicycle leaning against a brick wall' },
  { id: 'c5', place: 'camera', daysAgo: 40, text: 'black cat sleeping on a sofa' },
  { id: 'c6', place: 'camera', daysAgo: 1.2, text: 'supermarket shelf with oat milk cartons' },
  { id: 'c7', place: 'camera', daysAgo: 6, text: 'a parked blue van outside the house' },
  { id: 'c8', place: 'camera', daysAgo: 25, text: 'sheep grazing in a green field' },
  { id: 'c9', place: 'camera', daysAgo: 9, text: 'whiteboard with meeting notes and diagrams' },
  { id: 'c10', place: 'camera', daysAgo: 18, text: 'a street sign reading Oakwood Lane' },
  { id: 'g1', place: 'gallery', daysAgo: 70, text: 'sunset over the sea from the beach' },
  { id: 'g2', place: 'gallery', daysAgo: 150, text: 'screenshot of a train ticket to Leeds' },
  { id: 'g3', place: 'gallery', daysAgo: 20, text: 'receipt from the pharmacy total 12.40' },
  { id: 'g4', place: 'gallery', daysAgo: 90, text: 'a golden retriever puppy in the garden' },
  { id: 'g5', place: 'gallery', daysAgo: 200, text: 'passport photo page' },
  { id: 'g6', place: 'gallery', daysAgo: 45, text: 'birthday cake with candles' },
  { id: 'f1', place: 'files', daysAgo: 35, text: 'Acme invoice November total 482.00 amount due' },
  { id: 'f2', place: 'files', daysAgo: 60, text: 'electricity bill October account number' },
  {
    id: 'f3',
    place: 'files',
    daysAgo: 300,
    text: 'lease agreement for the flat, tenancy terms and deposit',
  },
  { id: 'f4', place: 'files', daysAgo: 100, text: 'recipe for lentil soup ingredients' },
  { id: 'f5', place: 'files', daysAgo: 400, text: 'CV resume of work experience' },
];

/** Which sources a path can search: the camera look (recall.ts) and phone search (phone-search.ts). */
export const PATHS = {
  camera: ['camera', 'gallery'],
  phone: ['gallery', 'files'],
  files: ['files', 'gallery'],
} as const;

export type When = 'none' | 'today' | 'yesterday' | 'week' | 'morning' | 'lastweek';

export type Case = {
  id: string;
  kind: 'window' | 'rephrase' | 'source' | 'nothing';
  path: keyof typeof PATHS;
  request: string;
  /** The words the model's tool call would hold for the first try. */
  query: string;
  when: When;
  /** The item that should be found; null: nothing is kept, and the answer is "not found". */
  want: string | null;
};

const c = (
  id: string,
  kind: Case['kind'],
  path: Case['path'],
  request: string,
  query: string,
  when: When,
  want: string | null,
): Case => ({ id, kind, path, request, query, when, want });

export const CASES: Case[] = [
  c('w1', 'window', 'camera', 'Show me the locomotive I saw today', 'locomotive', 'today', 'c1'),
  c('w2', 'window', 'camera', 'Did I see a bus today?', 'bus', 'today', 'c2'),
  c(
    'w3',
    'window',
    'camera',
    'Where did I leave my bicycle yesterday?',
    'bicycle',
    'yesterday',
    'c4',
  ),
  c('w4', 'window', 'camera', 'Show me the cat from this week', 'cat', 'week', 'c5'),
  c('w5', 'window', 'camera', 'Where were the oat milk cartons today?', 'oat milk', 'today', 'c6'),
  c('w6', 'window', 'camera', 'What van was outside this morning?', 'van', 'morning', 'c7'),
  c('w7', 'window', 'camera', 'Show the sheep from last week', 'sheep', 'lastweek', 'c8'),
  c('w8', 'window', 'camera', 'What was on the whiteboard today?', 'whiteboard', 'today', 'c9'),
  c(
    'w9',
    'window',
    'camera',
    'What did the street sign say yesterday?',
    'Oakwood',
    'yesterday',
    'c10',
  ),
  c('w10', 'window', 'files', 'Find the Acme invoice from this week', 'invoice', 'week', 'f1'),
  c('w11', 'window', 'phone', 'Find the pharmacy receipt from today', 'receipt', 'today', 'g3'),
  c('w12', 'window', 'files', 'My lease agreement from yesterday', 'lease', 'yesterday', 'f3'),
  c('r1', 'rephrase', 'camera', 'Find the latest photo of a train', 'train', 'none', 'c1'),
  c('r2', 'rephrase', 'camera', 'Where did I park my bike?', 'bike', 'none', 'c4'),
  c('r3', 'rephrase', 'camera', 'Show me the kitten', 'kitten', 'none', 'c5'),
  c('r4', 'rephrase', 'camera', 'Where was the lorry?', 'lorry', 'none', 'c7'),
  c('r5', 'rephrase', 'camera', 'Show me the lambs', 'lambs', 'none', 'c8'),
  c('r6', 'rephrase', 'phone', 'Find the photo of the dog', 'dog', 'none', 'g4'),
  c('r7', 'rephrase', 'files', 'Find my utility statement', 'utility statement', 'none', 'f2'),
  c('r8', 'rephrase', 'files', 'Find the rental contract', 'rental contract', 'none', 'f3'),
  c('r9', 'rephrase', 'files', 'Find my curriculum vitae', 'curriculum vitae', 'none', 'f5'),
  c('r10', 'rephrase', 'files', 'Find that stew recipe', 'stew', 'none', 'f4'),
  c('s1', 'source', 'camera', 'Show me the pharmacy receipt', 'receipt', 'none', 'g3'),
  c('s2', 'source', 'camera', 'Show me the sunset at the beach', 'sunset', 'none', 'g1'),
  c('s3', 'source', 'camera', 'Show me the puppy', 'puppy', 'none', 'g4'),
  c('s4', 'source', 'phone', 'Find the Acme invoice photo', 'invoice', 'none', 'f1'),
  c('s5', 'source', 'camera', 'Show me my passport', 'passport', 'none', 'g5'),
  c('s6', 'source', 'camera', 'Show me the ticket to Leeds', 'ticket', 'none', 'g2'),
  c('s7', 'source', 'phone', 'Find the lentil recipe photo', 'recipe', 'none', 'f4'),
  c('n1', 'nothing', 'camera', 'Show me the giraffe', 'giraffe', 'today', null),
  c('n2', 'nothing', 'phone', 'Find my wedding dress photo', 'wedding dress', 'none', null),
  c('n3', 'nothing', 'files', 'Find my mortgage statement', 'mortgage statement', 'none', null),
  c('n4', 'nothing', 'camera', 'Show me the unicorn', 'unicorn', 'today', null),
  c('n5', 'nothing', 'camera', 'When did I see a rocket launch?', 'rocket launch', 'none', null),
  c('n6', 'nothing', 'phone', 'Find my snowboard photos', 'snowboard', 'none', null),
  c('n7', 'nothing', 'camera', 'Show me the horse', 'horse', 'week', null),
  c('n8', 'nothing', 'files', 'Find my tax return', 'tax return', 'none', null),
  c('n9', 'nothing', 'camera', 'Show me the pizza I ate', 'pizza', 'none', null),
  c('n10', 'nothing', 'phone', 'Find the concert tickets', 'concert tickets', 'none', null),
];
