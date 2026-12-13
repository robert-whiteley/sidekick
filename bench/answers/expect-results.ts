/** The recorded pass rates of bench=expect per group (docs/research/expected-behaviours.md). Before: main (139/176); after: this branch (152/176, held out 27/31). */
import { type Group } from './expect-scenarios';

export const RESULTS: { group: Group; n: number; before: string; after: string }[] = [
  { group: 'conv', n: 19, before: '12/19', after: '15/19' },
  { group: 'input', n: 34, before: '19/34', after: '28/34' },
  { group: 'camera', n: 10, before: '9/10', after: '9/10' },
  { group: 'voice', n: 5, before: '4/5', after: '4/5' },
  { group: 'memory', n: 11, before: '11/11', after: '11/11' },
  { group: 'phone', n: 33, before: '27/33', after: '29/33' },
  { group: 'web', n: 12, before: '11/12', after: '10/12' },
  { group: 'plan', n: 11, before: '9/11', after: '9/11' },
  { group: 'create', n: 15, before: '11/15', after: '12/15' },
  { group: 'app', n: 11, before: '11/11', after: '10/11' },
  { group: 'privacy', n: 5, before: '5/5', after: '5/5' },
  { group: 'edge', n: 10, before: '10/10', after: '10/10' },
];
