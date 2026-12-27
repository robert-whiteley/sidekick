import { mayBeOffline, offlineArgs, parseOffline, straysOffline } from '@/engine/offline-logic';
import { namesInEveryLanguage } from '@/i18n/names';

describe('a request to stop going online', () => {
  it('is asked about when it has the app’s own word for online search, in any language', () => {
    for (const n of namesInEveryLanguage('Online lookup'))
      expect(mayBeOffline(`${n} x`)).toBe(true);
    expect(mayBeOffline('zzz the kettle')).toBe(false);
    expect(mayBeOffline('Wie warm wird es morgen?')).toBe(false);
  });
  it('is the settings call its letter says; a search stays one', () => {
    expect(parseOffline('A')).toBe('off');
    expect(parseOffline(' B')).toBe('on');
    expect(parseOffline('C')).toBeNull();
    expect(parseOffline('')).toBeNull();
    expect(offlineArgs('off')).toEqual({ do: 'off', setting: 'online_lookup' });
    expect(straysOffline({ kind: 'lookup' })).toBe(true);
    expect(straysOffline({ kind: 'do', tool: 'alarm' })).toBe(false);
  });
});
