import {
  batteryHealthReply,
  parseStatus,
  phoneStatusPart,
  span,
  STATUS_KINDS,
  statusLines,
} from '@/integrations/phone-status-logic';
import { toolByName, validateCall } from '@/engine/tools-logic';

const lines = (
  kind: (typeof STATUS_KINDS)[number],
  raw: object,
  os: 'android' | 'ios' = 'android',
) =>
  statusLines(kind, raw as Record<string, unknown>, os, {
    now: new Date('2026-12-05T20:00').getTime(),
  });

describe('the phone’s state as lines', () => {
  it('battery: level, charging, time left, health and temperature', () => {
    const l = lines('battery', {
      level: 62,
      charging: false,
      full: false,
      plugged: '',
      health: 'good',
      tempC: 28.4,
      cycles: 211,
      dischargeMsLeft: 6.5 * 3_600_000,
      saver: false,
      thermal: 0,
    });
    expect(l).toEqual([
      'Battery level: 62%',
      'Charging: no, running on battery',
      'Time left on battery: about 6 hours 30 min at the drain of the last minutes (an estimate)',
      'Battery health: good; temperature 28.4 °C; 211 charge cycles so far',
      'Phone temperature state: normal',
      'Battery saver: off',
    ]);
    expect(
      lines('battery', { level: 80, charging: true, plugged: 'USB', chargeMsLeft: 40 * 60_000 })[1],
    ).toBe('Charging: yes, from USB, full in about 40 minutes');
  });

  it('battery on iPhone says what apps cannot read', () => {
    const l = lines('battery', { level: 50, charging: false, saver: true, thermal: 1 }, 'ios').join(
      '\n',
    );
    expect(l).toContain('Time left on battery: iPhone does not let apps read this');
    expect(l).toContain('Battery health: iPhone does not let apps read this');
    expect(l).toContain('Low Power Mode: on');
  });

  it('memory: total, free and the low flag', () => {
    expect(lines('memory', { ramTotal: 8e9, ramFree: 2e9, lowMemory: false }).slice(0, 3)).toEqual([
      'Phone memory (RAM): 8.0 GB in total',
      'Free memory now: 2.0 GB (25% of the total)',
      'Low on memory: no',
    ]);
    expect(lines('memory', {})[0]).toBe('Phone memory (RAM): could not be read');
  });

  it('connections: each switch, what is connected, and what apps cannot read', () => {
    const l = lines('connections', {
      airplane: false,
      bluetooth: true,
      bluetoothAudio: ['Buds Pro'],
      wifi: true,
      network: 'wifi',
      internet: true,
      vpn: false,
      wifiName: 'Home',
      wifiBars: 3,
      mobileData: true,
      mobileType: '5G',
      carrier: 'Vodafone',
      sim: true,
      nfc: 'off',
      location: true,
      dataSaver: false,
      saver: false,
      dnd: 'off',
    });
    expect(l).toEqual([
      'Airplane mode: off',
      'Bluetooth: on; connected: Buds Pro',
      'Wi-Fi: on, connected to Home, signal good',
      'Mobile data: on, 5G',
      'Carrier: Vodafone',
      'Internet: connected over Wi-Fi',
      'Hotspot: Android does not let apps read this',
      'NFC: off',
      'Location: on',
      'Data saver: off',
      'Battery saver: off',
      'Do Not Disturb: off',
    ]);
  });

  it('connections: a refused reading is said, not guessed', () => {
    const l = lines('connections', { bluetooth: false, wifi: true, network: 'mobile' });
    expect(l).toContain('Airplane mode: could not be read');
    expect(l).toContain('Bluetooth: off');
    expect(l).toContain('Wi-Fi: on, not connected to a network');
    expect(l).toContain('Mobile data: could not be read');
  });

  it('connections on iPhone: the switches are not readable', () => {
    const l = lines('connections', { network: 'wifi', saver: false }, 'ios');
    expect(l[0]).toMatch(/^Bluetooth, Wi-Fi, mobile data.*iPhone does not let apps read this/);
    expect(l).toContain('Internet: connected over Wi-Fi');
  });

  it('sound: every volume, the ringer, headphones and the next alarm', () => {
    const l = lines('sound', {
      volumes: { media: 40, ring: 80, notification: 80, alarm: 100, call: 60 },
      ringer: 'vibrate',
      dnd: 'on (priority only)',
      outputs: ['Buds Pro (Bluetooth)'],
      playing: false,
      nextAlarmAt: new Date('2026-12-06T06:30').getTime(),
    });
    expect(l[0]).toBe('Volume: media 40%, ringtone 80%, notifications 80%, alarms 100%, calls 60%');
    expect(l[1]).toBe('Ringer mode: vibrate');
    expect(l[2]).toBe('Do Not Disturb: on (priority only)');
    expect(l[3]).toBe('Headphones or speakers connected: Buds Pro (Bluetooth)');
    expect(l[5]).toMatch(/^Next alarm: Sunday.* \(in 10 hours 30 min\)$/);
    expect(lines('sound', { volumes: { media: 10 }, nextAlarmAt: 0 }).pop()).toBe(
      'Alarms: no alarm is set on this phone',
    );
    // A reading the phone left out is not "none".
    expect(lines('sound', { volumes: { media: 10 } }).pop()).toBe('Next alarm: could not be read');
  });

  it('display: brightness, dark mode, rotation and the timeout', () => {
    expect(
      lines('display', {
        brightness: 55,
        autoBrightness: true,
        dark: true,
        autoRotate: false,
        timeoutMs: 30_000,
        fontScale: 1.15,
      }),
    ).toEqual([
      'Brightness: 55%, automatic brightness on',
      'Dark mode: on',
      'Rotation: locked (auto-rotate off)',
      'Screen turns off after: 30 seconds',
      'Text size: 115% of normal',
    ]);
  });

  it('device: model, system, patch, uptime and default apps', () => {
    expect(
      lines('device', {
        maker: 'Google',
        model: 'Pixel 9',
        os: 'Android 16',
        securityPatch: '2026-11-05',
        uptimeMs: 50 * 3_600_000,
        defaults: { assistant: 'Sidekick', keyboard: 'Gboard', browser: '' },
      }),
    ).toEqual([
      'Phone: Google Pixel 9',
      'System version: Android 16',
      'Security patch: 2026-11-05',
      'Time since the phone was last restarted: 2 days 2 hours',
      'Default apps: assistant: Sidekick; keyboard: Gboard',
    ]);
  });

  it('apps: the count and names, or one app with its version', () => {
    const apps = [
      { label: 'Maps', version: '25.1' },
      { label: 'Signal', version: '7.2.0' },
    ];
    expect(lines('apps', { apps })[0]).toBe('Installed apps with a home-screen icon: 2');
    expect(lines('apps', { apps })[1]).toBe('Their names: Maps, Signal');
    expect(statusLines('apps', { apps }, 'android', { app: 'signal' })).toEqual([
      'Installed: Signal, version 7.2.0',
    ]);
    expect(statusLines('apps', { apps }, 'android', { app: 'Telegram' })[0]).toMatch(
      /^No installed app .* is called Telegram/,
    );
    expect(lines('apps', {}, 'ios')).toEqual([
      'Installed apps: iPhone does not let apps read this',
    ]);
  });

  it('tells the model to answer from the readings only', () => {
    const part = phoneStatusPart('connections', ['Bluetooth: on']);
    expect(part).toMatch(
      /^The phone’s connections and switches, read from the phone just now:\n- Bluetooth: on\n/,
    );
    expect(part).toContain('Answer the question from these lines only');
  });

  it('reads damaged JSON as nothing', () => {
    expect(parseStatus('{')).toEqual({});
    expect(parseStatus('[1]')).toEqual({});
    expect(parseStatus(null)).toEqual({});
    expect(span(45_000)).toBe('1 minute');
  });
});

describe('the phone_info tool', () => {
  it('offers every kind of state', () => {
    const what = toolByName('phone_info')!.args.what;
    for (const k of STATUS_KINDS) {
      expect(what.values).toContain(k);
      expect(validateCall({ tool: 'phone_info', args: { what: k } })).toEqual({
        ok: true,
        args: { what: k },
      });
    }
    expect(what.values).toEqual(expect.arrayContaining(['storage', 'screen_time', 'clipboard']));
  });

  it('reads the part from the shapes the model writes', () => {
    const got = (args: Record<string, unknown>) => {
      const r = validateCall({ tool: 'phone_info', args });
      return r.ok ? r.args : r.error;
    };
    expect(got({ connections: 'Bluetooth' })).toEqual({ what: 'connections' });
    expect(got({ what: 'Bluetooth' })).toEqual({ what: 'connections' });
    expect(got({ what: 'dark mode' })).toEqual({ what: 'display' });
    expect(got({ what: 'Do Not Disturb' })).toEqual({ what: 'sound' });
    expect(got({ app: 'WhatsApp' })).toEqual({ what: 'apps', app: 'WhatsApp' });
    expect(got({ what: 'screen time', app: 'Maps' })).toEqual({ what: 'screen_time', app: 'Maps' });
    expect(typeof got({ what: 'the weather' })).toBe('string');
  });
});

test('battery health is said in code with every figure the phone gave', () => {
  expect(batteryHealthReply({ health: 'good', tempC: 28.4, cycles: 1863 }, 'android')).toBe(
    'Your battery: health good, temperature 28.4 °C, 1863 charge cycles so far.',
  );
  expect(batteryHealthReply({ health: 'good' }, 'android')).toBe('Your battery: health good.');
  expect(batteryHealthReply({}, 'android')).toBe('The phone did not give its battery health.');
});
