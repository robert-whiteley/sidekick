// A count of one says "1 file", not "1 files", in every language the app speaks.
import { exportedText } from '@/engine/data-export';
import { setLanguageForTest } from '@/i18n';
import { TRANSLATED } from '@/i18n/language-logic';
import { remindText } from '@/integrations/calendar-logic';
import { span } from '@/integrations/phone-status-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/memory/db', () => ({ closeDb: jest.fn() }));
jest.mock('@/memory/store', () => ({ deleteEverything: jest.fn(), exportEverything: jest.fn() }));
jest.mock('@/engine/assistant', () => ({ forgetConversation: jest.fn() }));

afterEach(() => setLanguageForTest('en'));

describe('one of a thing', () => {
  it('one exported file, and two', () => {
    expect(exportedText({ files: 1, folder: 'X' })).toBe('Exported 1 file to “X”.');
    expect(exportedText({ files: 2, folder: 'X' })).toBe('Exported 2 files to “X”.');
  });

  it.each(TRANSLATED)('%s: its own sentence for one file, with the folder in it', (lang) => {
    setLanguageForTest('en');
    const english = exportedText({ files: 1, folder: 'X' });
    setLanguageForTest(lang);
    const one = exportedText({ files: 1, folder: 'X' });
    expect(one).not.toBe(english);
    expect(one).toMatch(/1/);
    expect(one).toContain('X');
  });

  it('one minute, one hour', () => {
    expect(remindText(1)).toBe('1 minute before');
    expect(remindText(30)).toBe('30 minutes before');
    expect(span(49 * 3_600_000)).toBe('2 days 1 hour');
    expect(span(50 * 3_600_000)).toBe('2 days 2 hours');
  });
});
