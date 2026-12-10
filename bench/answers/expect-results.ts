/** The recorded pass rates of bench=expect per group (docs/research/expected-behaviours.md). */
import { type Group } from './expect-scenarios';

export const RESULTS: { group: Group; n: number; before: string; after: string }[] = [];
