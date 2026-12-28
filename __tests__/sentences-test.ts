import { forSpeech, takeFirstPart, takeSentences } from '../src/engine/sentences';

test('complete sentences are released, the unfinished tail is kept', () => {
  expect(takeSentences('It is blue. Light scatt')).toEqual({
    done: ['It is blue.'],
    rest: ' Light scatt',
  });
});

test('a sentence at the very end waits (the stream may continue it)', () => {
  expect(takeSentences('Version 3.')).toEqual({ done: [], rest: 'Version 3.' });
  expect(takeSentences('Version 3.5 is out! Yes')).toEqual({
    done: ['Version 3.5 is out!'],
    rest: ' Yes',
  });
});

test('markdown is stripped for speech', () => {
  expect(forSpeech('**Platform 4** at `14:32` [map](http://x)')).toBe('Platform 4 at 14:32 map');
});

test('newlines end a sentence', () => {
  expect(takeSentences('One\nTwo')).toEqual({ done: ['One'], rest: 'Two' });
});

test('several sentences, closing quotes and repeated marks', () => {
  expect(takeSentences('Yes! Really?! He said "go." Then')).toEqual({
    done: ['Yes!', 'Really?!', 'He said "go."'],
    rest: ' Then',
  });
});

test('no sentence end yet keeps everything', () => {
  expect(takeSentences('The sky is')).toEqual({ done: [], rest: 'The sky is' });
  expect(takeSentences('')).toEqual({ done: [], rest: '' });
});

test('blank lines do not produce empty sentences', () => {
  expect(takeSentences('One.\n\nTwo')).toEqual({ done: ['One.'], rest: 'Two' });
});

test('a long first sentence: its first clause is spoken before the full stop', () => {
  const long =
    'The capital of Australia is Canberra, which was chosen as a compromise between Sydney and';
  expect(takeFirstPart(long)).toEqual({
    part: 'The capital of Australia is Canberra,',
    rest: ' which was chosen as a compromise between Sydney and',
  });
  // Short so far, a sentence already ended, no clause mark, numbers, or a list: wait.
  expect(takeFirstPart('Canberra, the capital.')).toBeNull();
  expect(takeFirstPart(`${long}. Melbourne`)).toBeNull();
  expect(takeFirstPart('It costs 1,000,000 dollars and more and more')).toBeNull();
  expect(takeFirstPart('Yes, it is a very long sentence that goes on and on')).toBeNull();
  expect(
    takeFirstPart('Here are the steps you need:\n- one thing, then another, then a third one'),
  ).toBeNull();
});

test('the voice starts with the first clause as soon as there is one, not after 50 characters', () => {
  expect(takeFirstPart('In most of the country, it')).toEqual({
    part: 'In most of the country,',
    rest: ' it',
  });
});

test('a long first sentence with no clause mark: its whole words so far are spoken', () => {
  const said = 'Bees collect nectar from flowers and turn it into honey that feeds';
  expect(takeFirstPart(said)).toEqual({
    part: 'Bees collect nectar from flowers and turn it into honey that',
    rest: ' feeds',
  });
  expect(takeFirstPart(said.slice(0, 55))).toBeNull();
  // Never inside a link, whose address would be read out.
  expect(
    takeFirstPart('The timetable for the trains is on this page and [the summer one for'),
  ).toBeNull();
});
