/**
 * "Tell me about X in about 100 words" got ~65 words on the phone (vc13): no token cap or stop
 * cut it, the model stopped there. The length asked is read in code and given as sentences too.
 */
import { askedWords, lengthPart } from '@/engine/prompts';

describe('a length asked in words', () => {
  it('is read from digits or words', () => {
    expect(askedWords('Tell me about Rome in about 100 words')).toBe(100);
    expect(askedWords('Write a 250-word summary of the plot')).toBe(250);
    expect(askedWords('Describe the moon in two hundred words')).toBe(200);
    expect(askedWords('a hundred and fifty words on whales please')).toBe(150);
    expect(askedWords('explain gravity in fifty words')).toBe(50);
  });
  it('is not read where no length is asked', () => {
    expect(askedWords('How many words are in the Bible?')).toBeNull();
    expect(askedWords('What does 5 words mean')).toBeNull();
    expect(askedWords('Give me 3 cups of flour in grams')).toBeNull();
    expect(lengthPart('What is the capital of Peru?')).toBe('');
  });
  it('becomes sentences in the prompt, so a small model keeps to it', () => {
    expect(lengthPart('Tell me about Rome in about 100 words')).toBe(
      'Length asked: about 100 words, so write about 7 sentences of about 15 words each, all of it.\n',
    );
    expect(lengthPart('in 20 words')).toMatch(/about 1 sentence of/);
  });
});
