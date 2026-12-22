/**
 * A message the person got and asks about (outward-check.ts receivedAsked, the send tools'
 * limits): it is answered in words, never sent and never refused as a message they meant to send,
 * while writing to someone to ask them stays a send tool's.
 */
import { pickedLine } from '@/engine/decide-logic';
import {
  parseReceived,
  RECEIVED_SYSTEM,
  receivedAsked,
  receivedPrompt,
} from '@/engine/outward-check';
import { toolByName } from '@/engine/tools-logic';

describe('a message received, sorted to a send tool', () => {
  it('is told from one to send by one letter, read from the model', async () => {
    const ask = jest.fn(async () => ' B');
    expect(await receivedAsked(ask, 'q')).toBe(true);
    expect(ask).toHaveBeenCalledWith(receivedPrompt('q'), RECEIVED_SYSTEM, 3);
    expect(await receivedAsked(async () => 'A', 'q')).toBe(false);
    expect(await receivedAsked(async () => Promise.reject(new Error('busy')), 'q')).toBe(false);
    expect(parseReceived('maybe')).toBe(null);
    expect(receivedPrompt(`${'x'.repeat(2000)} last words`)).toContain('last words');
  });
  it('is something the send tools say they cannot do, with writing to ask still theirs', () => {
    for (const tool of ['message', 'email', 'reply_message']) {
      const limits = toolByName(tool)?.limits;
      expect(limits?.reply).toBeUndefined();
      expect(pickedLine({ kind: 'do', tool })).toMatch(/it cannot judge .*;.* is what it does/);
    }
  });
});
