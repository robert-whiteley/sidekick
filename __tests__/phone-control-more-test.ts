/**
 * The phone controls added for "do everything through the app": each volume slider, the ringer,
 * auto-rotate, the screen timeout, Bluetooth, the reply that says what is already true, and
 * what an iPhone lets an app do.
 */
import { runControl } from '@/integrations/phone-controls';
import {
  iphoneCannot,
  nearestTimeout,
  switchState,
  timeoutText,
} from '@/integrations/phone-controls-logic';
import { setIntegrationsNative } from '@/integrations/native';
import { toolByName, validateCall } from '@/engine/tools-logic';

const mockOs = { OS: 'android' };
const mockAsk = jest.fn(async (_p: string) => 'granted');
jest.mock('react-native', () => ({
  get Platform() {
    return mockOs;
  },
  PermissionsAndroid: {
    check: async () => false,
    request: (p: string) => mockAsk(p),
    RESULTS: { GRANTED: 'granted' },
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/integrations/prefs', () => ({ isOn: () => true }));
jest.mock('@/engine/access', () => ({
  needAccess: (id: string, what: string) => ({ kind: 'reply', text: `needs ${id} to ${what}` }),
}));
const mockIos = {
  iosTorch: jest.fn((_on: number) => 1),
  iosBrightness: jest.fn(() => 40),
  iosSetBrightness: jest.fn((_p: number) => true),
};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  get default() {
    return mockIos;
  },
}));

let status: Record<string, object> = {};
const native = {
  volume: jest.fn(() => 50),
  streamVolume: jest.fn((_s: string, _d: string, _p: number) => 70),
  setRinger: jest.fn((_m: string) => true),
  dndAccess: jest.fn(() => true),
  canWriteSettings: jest.fn(() => true),
  setAutoRotate: jest.fn((_on: boolean) => true),
  setScreenTimeout: jest.fn((_s: number) => true),
  requestBluetoothOn: jest.fn(() => 1),
  openPanel: jest.fn((_k: string) => true),
  phoneStatus: jest.fn((part: string) => JSON.stringify(status[part] ?? {})),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockOs.OS = 'android';
  status = {};
  native.dndAccess.mockReturnValue(true);
  native.canWriteSettings.mockReturnValue(true);
  native.requestBluetoothOn.mockReturnValue(1);
  setIntegrationsNative(native as never);
});

describe('Android', () => {
  it('changes one volume slider and says its level', async () => {
    expect(await runControl({ type: 'volume', dir: 'set', percent: 70, stream: 'alarm' })).toEqual({
      kind: 'reply',
      text: 'Alarm volume 70%.',
      done: true,
    });
    expect(native.streamVolume).toHaveBeenCalledWith('alarm', 'set', 70);
    // No stream, or media: the media volume as before.
    await runControl({ type: 'volume', dir: 'up', stream: 'media' });
    expect(native.volume).toHaveBeenCalledWith('up', 0);
  });

  it('says so when Android refuses a slider', async () => {
    native.streamVolume.mockReturnValueOnce(-1);
    expect(await runControl({ type: 'volume', dir: 'up', stream: 'ring' })).toMatchObject({
      done: false,
      text: expect.stringContaining('Android refused to change the ring volume'),
    });
  });

  it('sets the ringer; silent asks for Do Not Disturb access first', async () => {
    expect(await runControl({ type: 'ringer', mode: 'vibrate' })).toMatchObject({
      done: true,
      text: 'The phone is on vibrate.',
    });
    native.dndAccess.mockReturnValue(false);
    expect(await runControl({ type: 'ringer', mode: 'silent' })).toMatchObject({
      text: 'needs dnd to set the ringer to silent',
    });
    expect(native.setRinger).toHaveBeenCalledTimes(1);
  });

  it('a ringer change with an end asks the phone to put it back, and says when', async () => {
    const until = Date.now() + 3 * 3_600_000;
    const r = await runControl({ type: 'ringer', mode: 'silent', until });
    expect(native.setRinger).toHaveBeenCalledWith('silent', until);
    expect(r).toMatchObject({
      done: true,
      text: expect.stringContaining('put the ringer back at'),
    });
    // No end: as before, with no end passed on.
    await runControl({ type: 'ringer', mode: 'vibrate' });
    expect(native.setRinger).toHaveBeenLastCalledWith('vibrate', 0);
  });

  it('a switch Android will not flip back says so and offers the reminder', async () => {
    const until = Date.now() + 2 * 3_600_000;
    const r = await runControl({ type: 'panel', kind: 'wifi', on: false, until });
    expect(r).toMatchObject({
      text: expect.stringMatching(/can’t switch Wi-Fi back at \d\d:\d\d myself.*remind me at/s),
    });
    const b = await runControl({ type: 'bluetooth', on: false, until });
    expect(b).toMatchObject({ text: expect.stringContaining('remind me at') });
    // No end said: no note.
    const none = await runControl({ type: 'panel', kind: 'wifi', on: false });
    expect((none as { text: string }).text).not.toContain('remind me');
  });

  it('locks rotation and sets the nearest screen timeout Android offers', async () => {
    expect(await runControl({ type: 'rotation', auto: false })).toMatchObject({
      done: true,
      text: 'Rotation is locked.',
    });
    expect(native.setAutoRotate).toHaveBeenCalledWith(false);
    expect(await runControl({ type: 'timeout', seconds: 100 })).toMatchObject({
      text: 'The screen now turns off after 2 minutes.',
    });
    expect(native.setScreenTimeout).toHaveBeenCalledWith(120);
    native.canWriteSettings.mockReturnValue(false);
    expect(await runControl({ type: 'timeout', seconds: 30 })).toMatchObject({
      text: 'needs writeSettings to change when the screen turns off',
    });
  });

  it('Bluetooth on: Android’s own box, after the permission the first time', async () => {
    status.connections = { bluetooth: false };
    native.requestBluetoothOn.mockReturnValueOnce(0).mockReturnValueOnce(1);
    expect(await runControl({ type: 'bluetooth', on: true })).toMatchObject({
      done: true,
      text: 'Android is asking you to turn Bluetooth on: tap Allow.',
    });
    expect(mockAsk).toHaveBeenCalledWith('android.permission.BLUETOOTH_CONNECT');
    expect(native.openPanel).not.toHaveBeenCalled();
  });

  it('Bluetooth on, permission refused: the Bluetooth page, and it says so', async () => {
    native.requestBluetoothOn.mockReturnValue(0);
    mockAsk.mockResolvedValueOnce('denied');
    expect(await runControl({ type: 'bluetooth', on: true })).toMatchObject({
      done: true,
      text: 'Android only lets you turn Bluetooth on yourself, so I opened its switch.',
    });
    expect(native.openPanel).toHaveBeenCalledWith('bluetooth');
  });

  it('Bluetooth off: only the user may, so its page opens', async () => {
    status.connections = { bluetooth: true };
    expect(await runControl({ type: 'bluetooth', on: false })).toMatchObject({
      text: 'Android only lets you turn Bluetooth off yourself, so I opened its switch.',
    });
    expect(native.requestBluetoothOn).not.toHaveBeenCalled();
  });

  it('says what is already true instead of opening a switch', async () => {
    status.connections = { bluetooth: true, wifi: true, nfc: 'off' };
    expect(await runControl({ type: 'bluetooth', on: true })).toEqual({
      kind: 'reply',
      text: 'Bluetooth is already on.',
    });
    expect(await runControl({ type: 'panel', kind: 'wifi', on: true })).toEqual({
      kind: 'reply',
      text: 'Wi-Fi is already on.',
    });
    expect(await runControl({ type: 'panel', kind: 'nfc', on: false })).toEqual({
      kind: 'reply',
      text: 'NFC is already off.',
    });
    expect(native.openPanel).not.toHaveBeenCalled();
    // Not as asked: the switch opens.
    await runControl({ type: 'panel', kind: 'wifi', on: false });
    expect(native.openPanel).toHaveBeenCalledWith('wifi');
  });
});

describe('iPhone', () => {
  beforeEach(() => {
    mockOs.OS = 'ios';
    setIntegrationsNative(null as never);
  });

  it('switches the torch and sets the brightness, which iOS allows', async () => {
    expect(await runControl({ type: 'torch', on: true })).toMatchObject({
      done: true,
      text: 'Torch on.',
    });
    expect(await runControl({ type: 'brightness', percent: 'up' })).toMatchObject({
      done: true,
      text: 'Brightness 60%.',
    });
    expect(mockIos.iosSetBrightness).toHaveBeenCalledWith(60);
  });

  it('says where the user changes what iOS keeps from apps', async () => {
    const bt = await runControl({ type: 'bluetooth', on: true });
    expect(bt).toMatchObject({ kind: 'reply' });
    expect((bt as { text: string }).text).toContain('iPhone doesn’t let apps change Bluetooth');
    expect((bt as { text: string }).text).toContain('Control Centre');
    expect((bt as { done?: boolean }).done).toBeUndefined();
    const vol = await runControl({ type: 'volume', dir: 'up' });
    expect((vol as { text: string }).text).toContain('the buttons on the side of the phone');
    const page = await runControl({ type: 'panel', kind: 'language', on: null });
    expect((page as { text: string }).text).toBe(
      'iPhone doesn’t let apps open a page of the Settings app. Open Settings and look for the language.',
    );
  });
});

describe('the pure parts', () => {
  it('reads a switch from either shape', () => {
    expect(switchState(true)).toBe(true);
    expect(switchState('off')).toBe(false);
    expect(switchState('none')).toBeNull();
    expect(switchState(undefined)).toBeNull();
  });
  it('picks the nearest timeout and words it', () => {
    expect(nearestTimeout(20)).toBe(15);
    expect(nearestTimeout(45)).toBe(30);
    expect(nearestTimeout(4000)).toBe(1800);
    expect(timeoutText(30)).toBe('30 seconds');
    expect(timeoutText(600)).toBe('10 minutes');
  });
  it('the iPhone line names the place and the shortcut route', () => {
    expect(iphoneCannot('Wi-Fi', 'Settings → Wi-Fi')).toBe(
      'iPhone doesn’t let apps change Wi-Fi. You can: Settings → Wi-Fi. A shortcut of your own from the Shortcuts app can do it too: ask me to run it by name.',
    );
  });
});

describe('the phone_setting tool', () => {
  const spec = toolByName('phone_setting')!;
  it('takes the new settings and their arguments', () => {
    const ok = (args: Record<string, unknown>) =>
      validateCall({ tool: 'phone_setting', args }, [spec]).ok;
    expect(ok({ setting: 'ringer', change: 'silent' })).toBe(true);
    expect(ok({ setting: 'volume', stream: 'alarm', level: 80 })).toBe(true);
    expect(ok({ setting: 'auto_rotate', on: false })).toBe(true);
    expect(ok({ setting: 'screen_timeout', seconds: 120 })).toBe(true);
    expect(ok({ setting: 'bluetooth', on: true })).toBe(true);
    expect(ok({ setting: 'media_output' })).toBe(true);
    // A slider Android does not have is dropped: the media volume, as before.
    expect(
      validateCall(
        { tool: 'phone_setting', args: { setting: 'volume', stream: 'everything', change: 'up' } },
        [spec],
      ),
    ).toEqual({ ok: true, args: { setting: 'volume', change: 'up' } });
    // A volume with neither a level nor a change is asked again, as the brightness is.
    expect(ok({ setting: 'volume' })).toBe(false);
  });
});
