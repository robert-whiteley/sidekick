import { plainLiveLook } from '../src/engine/tools-logic';

describe('a plain live look needs no argument pass', () => {
  test.each([
    'What is this?',
    "What's this",
    'what am I looking at',
    'Hey Sidekick, what am I looking at right now?',
    'What do you see?',
    'what can you see at the moment',
    'Describe what you see',
  ])('%s is a plain live look', (q) => expect(plainLiveLook(q)).toBe(true));

  test.each([
    'What did I just see?',
    'What was this yesterday?',
    'what is this sign say about parking',
    'How many cars do you see?',
    'show me the towel',
    'what is this? no, the other one',
    'where did I leave my keys',
    'what is this in French',
  ])('%s goes to the model', (q) => expect(plainLiveLook(q)).toBe(false));
});
