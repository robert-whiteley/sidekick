import { chatAsText, type ChatMessage, sharedCount } from '@/features/ask/chat-logic';
import { docBlocks } from '@/files/doc-blocks';
import { toPdf } from '@/files/pdf-write';

const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
const msgs: ChatMessage[] = [
  { id: 'u1', role: 'user', text: 'What is the capital of Australia?', at: at(4, 9) },
  { id: 'a1', role: 'assistant', text: 'Canberra.', at: at(4, 9) },
  { id: 'u2', role: 'user', text: 'A secret', at: at(4, 10), offRecord: true },
  { id: 'a2', role: 'assistant', text: 'Kept off the record.', at: at(4, 10), offRecord: true },
  { id: 'u3', role: 'user', text: 'And of Canada?', at: at(5, 8) },
  { id: 'a3', role: 'assistant', text: 'Ottawa.', at: at(5, 8) },
  { id: 'u4', role: 'user', text: 'Thanks', at: at(5, 8) },
  { id: 'a4', role: 'assistant', text: 'Writing', at: at(5, 8), pending: true },
];

describe('a stretch of the chat as text', () => {
  it('who said what, in order, a line for each day, nothing off the record or unfinished', () => {
    const t = chatAsText(msgs);
    const lines = t.split('\n\n');
    expect(lines).toHaveLength(7);
    expect(lines[1]).toBe('You: What is the capital of Australia?');
    expect(lines[2]).toBe('Sidekick: Canberra.');
    expect(lines[4]).toBe('You: And of Canada?');
    expect(t).not.toContain('secret');
    expect(t).not.toContain('Writing');
    expect(sharedCount(msgs)).toBe(5);
  });

  it('from a message on', () => {
    const t = chatAsText(msgs, 'u3');
    expect(t).not.toContain('Canberra');
    expect(t.split('\n\n').slice(1)).toEqual([
      'You: And of Canada?',
      'Sidekick: Ottawa.',
      'You: Thanks',
    ]);
    expect(sharedCount(msgs, 'u3')).toBe(3);
    expect(sharedCount(msgs, 'a4')).toBe(0);
  });

  it('the PDF form has a heading for each day and makes a PDF', () => {
    const rich = chatAsText(msgs, undefined, true);
    const blocks = docBlocks(rich);
    expect(blocks.filter((b) => b.type === 'heading')).toHaveLength(2);
    expect(blocks.some((b) => b.type === 'paragraph' && b.text === 'You: And of Canada?')).toBe(
      true,
    );
    const pdf = toPdf(blocks);
    expect(new TextDecoder('latin1').decode(pdf.bytes.slice(0, 5))).toBe('%PDF-');
    expect(pdf.replaced).toBe(0);
  });
});
