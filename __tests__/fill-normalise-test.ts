import { switchNotReminder } from '@/engine/decide-logic';
import { requiredExample, toolByName, validateCall } from '@/engine/tools-logic';

describe('fill: a call the schema can repair itself', () => {
  it('a last-hour delete with its own span is the stretch-of-time delete', () => {
    const a = validateCall({
      tool: 'app_setting',
      args: { setting: 'delete_last_hour', minutes: 10 },
    });
    expect(a).toMatchObject({ ok: true, args: { setting: 'delete_range', minutes: 10 } });
    const b = validateCall({
      tool: 'app_setting',
      args: { setting: 'delete_last_hour', from: 1, to: 2 },
    });
    expect(b).toMatchObject({ ok: true, args: { setting: 'delete_range' } });
    const hour = validateCall({
      tool: 'app_setting',
      args: { setting: 'delete_last_hour', minutes: 60 },
    });
    expect(hour).toMatchObject({ ok: true, args: { setting: 'delete_last_hour' } });
  });

  it('skip or previous with seconds moves in this track', () => {
    expect(validateCall({ tool: 'media', args: { command: 'skip', seconds: 30 } })).toMatchObject({
      ok: true,
      args: { command: 'forward', seconds: 30 },
    });
    expect(
      validateCall({ tool: 'media', args: { command: 'previous', seconds: 10 } }),
    ).toMatchObject({ ok: true, args: { command: 'back' } });
    expect(validateCall({ tool: 'media', args: { command: 'skip' } })).toMatchObject({
      ok: true,
      args: { command: 'skip' },
    });
  });

  it('the retry example for look does not show earlier as true', () => {
    // earlier is optional since the tense default moved into code; the example may omit it.
    expect(requiredExample(toolByName('look')!)).not.toMatch(/"earlier": true/);
  });
});

describe('a switch with an end time is not a reminder', () => {
  const rem = { kind: 'do', tool: 'reminder' } as const;
  it('turn on or off goes to the phone setting', () => {
    expect(switchNotReminder(rem, 'Turn on Do Not Disturb until 8 tomorrow')).toEqual({
      kind: 'do',
      tool: 'phone_setting',
    });
  });
  it('a request to be reminded stays a reminder', () => {
    expect(switchNotReminder(rem, 'Remind me to turn off the oven at 6')).toBe(rem);
    expect(switchNotReminder(rem, 'Turn off the oven, remind me at 6')).toBe(rem);
  });
});
