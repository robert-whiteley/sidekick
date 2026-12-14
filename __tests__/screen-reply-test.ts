import {
  cleanDraft,
  deliveryLine,
  REPLY_CONTEXT_CHARS,
  REPLY_DELIVERIES,
  replyPrompt,
} from '@/engine/screen-reply-logic';

describe('reply drafts', () => {
  it('the prompt carries the end of the conversation and the instruction', () => {
    const screen = `${'old\n'.repeat(2000)}Sam: lunch Thursday?`;
    const p = replyPrompt(screen, 'say yes and suggest 3pm');
    expect(p).toContain('Sam: lunch Thursday?');
    expect(p).toContain('say yes and suggest 3pm');
    expect(p.length).toBeLessThan(REPLY_CONTEXT_CHARS + 600);
  });

  it('with no instruction it asks for a short friendly reply', () => {
    expect(replyPrompt('Sam: hi', '  ')).toContain('short, friendly reply');
  });

  it('cleans the model’s wrapping off the draft', () => {
    expect(cleanDraft('Sure! Here’s a reply: “Yes, 3pm works.”')).toBe('Yes, 3pm works.');
    expect(cleanDraft('Reply: Sounds good')).toBe('Sounds good');
    expect(cleanDraft('  "Yes"  ')).toBe('Yes');
  });

  it('is delivered only by routes that need the user’s own next tap', () => {
    expect([...REPLY_DELIVERIES].sort()).toEqual(['clipboard', 'keyboard', 'share']);
    for (const d of REPLY_DELIVERIES) expect(deliveryLine(d).length).toBeGreaterThan(10);
  });
});
