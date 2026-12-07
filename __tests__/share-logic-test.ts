import { mimeEmail, rawEmail } from '../src/integrations/gmail';
import {
  attachLines,
  attachRefusal,
  countLabel,
  emailRoute,
  GMAIL_ATTACH_MAX_BYTES,
  isAttachChoice,
  messageRoute,
  mimeFor,
  routeNote,
  safeName,
  type ShareEnv,
  type ShareItem,
  sizeLabel,
} from '../src/integrations/share-logic';

const photo: ShareItem = {
  kind: 'photo',
  name: 'IMG_1.jpg',
  path: '/c/share-out/1-1/IMG_1.jpg',
  mime: 'image/jpeg',
  bytes: 2_300_000,
  source: 'sent',
};
const pdf: ShareItem = {
  ...photo,
  kind: 'file',
  name: 'bill.pdf',
  mime: 'application/pdf',
  bytes: 51_000,
};

const android: ShareEnv = { platform: 'android', gmail: false };
const iphone: ShareEnv = { platform: 'ios', gmail: false, canText: true, canMail: true };

describe('what may be attached', () => {
  it('is one of four words, never a path', () => {
    for (const w of ['this', 'found', 'last', 'pick']) expect(isAttachChoice(w)).toBe(true);
    for (const w of ['/sdcard/DCIM/a.jpg', 'all', '', undefined, 3])
      expect(isAttachChoice(w)).toBe(false);
  });
});

describe('files and sizes', () => {
  it('knows types, keeps unknown endings as plain bytes', () => {
    expect(mimeFor('a.JPG')).toBe('image/jpeg');
    expect(mimeFor('x.pdf')).toBe('application/pdf');
    expect(mimeFor('x.weird')).toBe('application/octet-stream');
    expect(mimeFor('x.weird', 'image/png')).toBe('image/png');
    expect(mimeFor('x.jpg', 'application/octet-stream')).toBe('image/jpeg');
  });
  it('makes a safe name', () => {
    expect(safeName('../../etc/pass"wd\r\n.txt')).not.toMatch(/[\\/"\r\n]/);
    expect(safeName('..')).toBe('file');
    expect(safeName('')).toBe('file');
  });
  it('words sizes and counts', () => {
    expect(sizeLabel(900)).toBe('900 B');
    expect(sizeLabel(51_000)).toBe('51 KB');
    expect(sizeLabel(2_300_000)).toBe('2.3 MB');
    expect(countLabel([photo, photo, pdf])).toBe('2 photos and 1 file');
    expect(attachLines([photo])).toEqual(['IMG_1.jpg (2.3 MB)']);
  });
  it('refuses nothing, too many, empty and huge', () => {
    expect(attachRefusal([])).toMatch(/nothing/);
    expect(attachRefusal(Array(11).fill(photo))).toMatch(/up to 10/);
    expect(attachRefusal([{ ...photo, bytes: 0 }])).toMatch(/empty/);
    expect(attachRefusal([{ ...photo, bytes: 200_000_000 }])).toMatch(/too big/);
    expect(attachRefusal([photo, pdf])).toBeNull();
  });
});

describe('who chooses the recipient', () => {
  it('iPhone: Messages is addressed by the app itself for a text or iMessage', () => {
    expect(messageRoute({ app: 'sms', to: '+44123' }, iphone)).toBe('prefilled');
    expect(messageRoute({ app: 'auto', to: '+44123' }, iphone)).toBe('prefilled');
  });
  it('iPhone: another app is picked in the share sheet, and without Messages too', () => {
    expect(messageRoute({ app: 'whatsapp', to: '+44123' }, iphone)).toBe('app');
    expect(messageRoute({ app: 'auto', to: null }, iphone)).toBe('sheet');
    expect(messageRoute({ app: 'sms', to: '+44123' }, { ...iphone, canText: false })).toBe('sheet');
  });
  it('Android: the person confirms the recipient in the other app, never "prefilled"', () => {
    expect(messageRoute({ app: 'whatsapp', to: '+44123' }, android)).toBe('app');
    expect(messageRoute({ app: 'sms', to: '+44123' }, android)).toBe('app');
    expect(messageRoute({ app: 'auto', to: '+44123' }, android)).toBe('sheet');
  });
  it('email: Gmail only when set up and small, else the mail app filled in', () => {
    expect(emailRoute([photo], { ...android, gmail: true })).toBe('send');
    expect(
      emailRoute([{ ...photo, bytes: GMAIL_ATTACH_MAX_BYTES + 1 }], { ...android, gmail: true }),
    ).toBe('prefilled');
    expect(emailRoute([photo], android)).toBe('prefilled');
    expect(emailRoute([photo], { ...iphone, canMail: false })).toBe('sheet');
  });
  it('the card says plainly what Sidekick cannot check', () => {
    const f = { app: 'whatsapp', to: '+44123', name: 'Chloe' };
    expect(routeNote('message', 'app', f, [photo])).toMatch(/You choose who gets it there/);
    expect(routeNote('message', 'app', f, [photo])).toMatch(/can't check/);
    expect(routeNote('message', 'sheet', f, [photo])).toMatch(/share sheet/);
    expect(routeNote('message', 'sheet', f, [photo])).toMatch(/app and the person/);
    const mail = { to: 'tom@example.com', name: 'Tom' };
    expect(routeNote('email', 'send', mail, [photo, pdf])).toMatch(
      /from your Gmail to Tom \(tom@example.com\) with 1 photo and 1 file\. Nothing else/,
    );
    expect(routeNote('email', 'prefilled', mail, [pdf])).toMatch(
      /addressed to Tom \(tom@example.com\).*You tap Send there/,
    );
  });
});

describe('the email with files (MIME)', () => {
  const b = 'BOUND';
  it('without files is the plain text message as before', () => {
    const m = mimeEmail('a@b.c', 'Hi', 'Body', [], b);
    expect(m).not.toMatch(/multipart/);
    expect(m.split('\r\n')[0]).toBe('To: a@b.c');
  });
  it('with files is multipart/mixed: the text, then each file once', () => {
    const m = mimeEmail(
      'a@b.c',
      'Bill',
      'See attached',
      [
        { name: 'bill.pdf', mime: 'application/pdf', base64: 'QUJD' },
        { name: 'IMG é.jpg', mime: 'image/jpeg', base64: 'REVG' },
      ],
      b,
    );
    expect(m).toMatch(/Content-Type: multipart\/mixed; boundary="BOUND"/);
    expect(m.match(/--BOUND\r\n/g)).toHaveLength(3);
    expect(m).toMatch(/--BOUND--\r\n$/);
    expect(m).toMatch(/Content-Disposition: attachment; filename="bill.pdf"/);
    expect(m).toMatch(/filename\*=UTF-8''IMG%20%C3%A9\.jpg/);
    expect(m).toMatch(/\r\nQUJD\r\n/);
  });
  it('refuses a header injected through the address or subject', () => {
    expect(() => mimeEmail('a@b.c\r\nBcc: x@y.z', 's', 'b')).toThrow();
    expect(() => rawEmail('a@b.c', 's\nBcc: x', 'b')).toThrow();
  });
  it('cannot be tricked by a file name with quotes or line breaks', () => {
    const m = mimeEmail(
      'a@b.c',
      's',
      'b',
      [{ name: 'a"\r\nBcc: x@y.z.txt', mime: 'text/plain\r\nX: y', base64: 'QQ==' }],
      b,
    );
    expect(m).not.toMatch(/\r\nBcc:/);
    expect(m).toMatch(/Content-Type: application\/octet-stream; name=/);
  });
});
