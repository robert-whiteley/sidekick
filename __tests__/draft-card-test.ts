import { draftRequest, PENDING } from '@/engine/approval-logic';
import { partialArgs } from '@/engine/tools-logic';

describe('partialArgs', () => {
  it('returns only values whose closing quote has arrived', () => {
    expect(partialArgs('{"tool":"reminder","args":{"title":"Call mum","when":"tomo')).toEqual({
      title: 'Call mum',
    });
  });
  it('reads numbers and booleans once complete', () => {
    expect(partialArgs('{"args":{"minutes":15,"loud":true,"x":')).toEqual({
      minutes: 15,
      loud: true,
    });
  });
});

describe('draftRequest', () => {
  it('shows missing required fields as pending, never blank', () => {
    const d = draftRequest('reminder', ['title', 'when'], { title: 'Call mum' });
    expect(d.content).toContain('when: ' + PENDING);
    expect(d.content).not.toContain('title: ' + PENDING);
  });
});
