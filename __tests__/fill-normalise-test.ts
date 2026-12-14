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
    expect(requiredExample(toolByName('look')!)).toMatch(/"earlier": false/);
  });
});
