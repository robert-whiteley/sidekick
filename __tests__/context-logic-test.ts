import { contextLabel, quickContext } from '@/features/ask/context-logic';

const off = { hearing: false, seeing: false };

test('the label says which senses are on', () => {
  expect(contextLabel({ hearing: true, seeing: false })).toBe('Context: hearing on, seeing off');
  expect(contextLabel({ hearing: false, seeing: true })).toBe('Context: hearing off, seeing on');
  expect(contextLabel(off, false)).toBe('Context: seeing off');
});

test('long press: off and remembered, then the last combination back', () => {
  const both = { hearing: true, seeing: true };
  expect(quickContext(both, null)).toEqual({ next: off, remember: both });
  expect(quickContext(off, both).next).toEqual(both);
  expect(quickContext(off, null).next).toEqual({ hearing: true, seeing: false });
  expect(quickContext(off, null, false).next).toEqual({ hearing: false, seeing: true });
});
