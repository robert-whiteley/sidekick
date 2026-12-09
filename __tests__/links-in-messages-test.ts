import { parseInline } from '@/ui/markdown-logic';

const links = (t: string) => parseInline(t).filter((s) => s.href);

test('phone numbers and email addresses in a message are tappable', () => {
  expect(links('Call +44 20 7946 0958 today')[0]).toMatchObject({ href: 'tel:+442079460958' });
  expect(links('Ring (415) 555-0132.')[0]).toMatchObject({ href: 'tel:4155550132' });
  expect(links('Write to ann.lee@example.com now')[0]).toMatchObject({
    href: 'mailto:ann.lee@example.com',
  });
});

test('dates and short numbers are not phone numbers', () => {
  expect(links('On 2026-12-09 I paid 12345')).toHaveLength(0);
  expect(links('Room 101 at 10.30')).toHaveLength(0);
});

test('web links still work', () => {
  expect(links('see https://example.com/a.')[0]).toMatchObject({ href: 'https://example.com/a' });
});
