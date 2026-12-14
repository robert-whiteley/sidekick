/** Asking back: a "there" or an "it" with nothing behind it, and which of two contacts. */
import {
  isStandInSubject,
  STAND_IN_ERROR,
  ASK_WHAT,
  ASK_WHERE,
  ASK_WHERE_TO,
  askWhat,
  askWhere,
  pointsAtPlace,
} from '@/engine/clarify-logic';
import { chartIsFile, forgetSpanIsSetting } from '@/engine/decide-logic';
import { englishPlace, timeInData, zonePlace } from '@/engine/info-tools';
import { notEnglish } from '@/engine/language-logic';
import { parseFillReply, validateCall } from '@/engine/tools-logic';
import { forecastReaches, parseForecast, staleNote } from '@/web/weather-logic';

// The native module is not needed here.
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

describe('pointing at a place', () => {
  it('reads "there" as a place, not "is there"', () => {
    expect(pointsAtPlace('How long does it take to get there?')).toBe(true);
    expect(pointsAtPlace("What's the weather there tomorrow")).toBe(true);
    expect(pointsAtPlace('Is there a pharmacy near me?')).toBe(false);
    expect(pointsAtPlace('There are two of them')).toBe(false);
    expect(pointsAtPlace('How long is the flight to Rome?')).toBe(false);
  });
  it('asks where when the place argument is a stand-in or empty', () => {
    expect(askWhere('weather', { place: 'there' }, 'weather there', false)).toBe(ASK_WHERE);
    expect(askWhere('time_in', {}, 'What time is it there?', false)).toBe(ASK_WHERE);
    expect(askWhere('navigate', { destination: 'there' }, 'Take me there', true)).toBe(
      ASK_WHERE_TO,
    );
  });
  it('asks when the place was made up for a "there" and the chat held nothing', () => {
    expect(askWhere('weather', { place: 'Paris' }, 'weather there', true)).toBe(ASK_WHERE);
  });
  it('carries on when the chat could hold the place, or the request names one', () => {
    expect(askWhere('weather', { place: 'Lisbon' }, 'weather there', false)).toBeNull();
    expect(askWhere('weather', { place: 'Leeds' }, 'weather in Leeds', true)).toBeNull();
    expect(askWhere('weather', {}, 'weather today', true)).toBeNull();
    expect(askWhere('alarm', { time: '07:00' }, 'alarm there', true)).toBeNull();
  });
});

describe('reminders about "it"', () => {
  it('asks when the model found nothing', () => {
    expect(askWhat('it', '', false)).toBe(ASK_WHAT);
    expect(askWhat('it', 'it', false)).toBe(ASK_WHAT);
  });
  it('asks when the chat held nothing the pronoun could mean, even if the model wrote a subject', () => {
    expect(askWhat('it', 'call the dentist', true)).toBe(ASK_WHAT);
  });
  it('carries on with a resolved subject, or the request’s own', () => {
    expect(askWhat('it', 'call the dentist', false)).toBeNull();
    expect(askWhat('buy milk', 'buy milk', true)).toBeNull();
    expect(askWhat(null, 'stretch', true)).toBeNull();
  });
});

describe('a forgetting verb with a span', () => {
  const now = new Date(2026, 11, 14, 15, 0);
  const recap = { kind: 'do', tool: 'recap' } as const;
  it('is the forget setting', () => {
    for (const q of [
      'Forget the last ten minutes',
      'Forget the last 10 minutes',
      'Forget what you saw in the last 5 minutes',
      'Delete what the camera saw in the last half hour',
      'Erase everything you kept between 2 and 3 this afternoon',
    ])
      expect(forgetSpanIsSetting(recap, q, now)).toEqual({ kind: 'do', tool: 'app_setting' });
  });
  it('leaves a name, a plain recap and other tools alone', () => {
    expect(forgetSpanIsSetting(recap, 'Forget what Sam said yesterday', now)).toBe(recap);
    expect(forgetSpanIsSetting(recap, 'Recap the last ten minutes', now)).toBe(recap);
    expect(forgetSpanIsSetting(recap, 'Delete everything about the trip today', now)).toBe(recap);
    const del = { kind: 'do', tool: 'delete_event' } as const;
    expect(forgetSpanIsSetting(del, 'Delete the meeting on Friday', now)).toBe(del);
  });
});

describe('a chart of numbers', () => {
  it('is a file, not a picture', () => {
    const pic = { kind: 'do', tool: 'make_picture' } as const;
    expect(chartIsFile(pic, 'Make a bar chart of that')).toEqual({ kind: 'do', tool: 'save_as' });
    expect(chartIsFile(pic, 'Draw a cat in a hat')).toBe(pic);
  });
});

describe('a place in another language', () => {
  const now = new Date(Date.UTC(2026, 11, 14, 14, 0));
  it('finds the zone table entry from the model’s English name', () => {
    expect(englishPlace('New York.')).toBe('new york');
    expect(englishPlace('"Nowhereville"')).toBeNull();
    expect(zonePlace('São Paulo')).toBe('são paulo');
    expect(zonePlace('Sao Paulo')).toBe('sao paulo');
  });
  it('gives rows for the answer', () => {
    expect(timeInData('new york', now)).toMatch(/^Time now in New York: \d\d:\d\d/);
  });
  it('tells another language from English', () => {
    expect(notEnglish('¿Qué hora es en Nueva York?')).toBe(true);
    expect(notEnglish('What time is it in New York?')).toBe(false);
    expect(notEnglish('time in Tokyo')).toBe(false);
  });
});

describe('the help tool filled', () => {
  it('keeps its own arguments, and {"help":true} is an empty call', () => {
    expect(parseFillReply('{"setting":"online_lookup"}', 'help')).toEqual({
      tool: 'help',
      args: { setting: 'online_lookup' },
    });
    expect(parseFillReply('{"help":true}', 'help')).toEqual({ tool: 'help', args: {} });
    expect(parseFillReply('{"help":true}', 'alarm')).toEqual({ tool: 'help', args: {} });
  });
});

describe('a kept forecast', () => {
  const json = (updated: string, first: string) => ({
    properties: {
      meta: { updated_at: updated },
      timeseries: [{ time: first, data: { instant: { details: { air_temperature: 5 } } } }],
    },
  });
  it('says how old it is when it was not refreshed', () => {
    const f = parseForecast(json('2026-12-14T06:00:00Z', '2026-12-14T07:00:00Z'))!;
    const now = Date.UTC(2026, 11, 14, 12, 0);
    expect(staleNote(f, now)).toMatch(/6 hours ago/);
    expect(staleNote(f, Date.UTC(2026, 11, 14, 7, 0))).toBeNull();
  });
  it('is not used once it ends before now', () => {
    const f = parseForecast(json('2026-12-10T06:00:00Z', '2026-12-10T07:00:00Z'))!;
    expect(forecastReaches(f, Date.UTC(2026, 11, 14, 12, 0))).toBe(false);
    expect(forecastReaches(f, Date.UTC(2026, 11, 10, 7, 30))).toBe(true);
  });
});

describe('a reminder whose subject is only a pointing word', () => {
  it('is refused by the argument check, with the reason for the retry', () => {
    expect(
      validateCall({ tool: 'reminder', args: { what: 'do that', when: 'Monday morning' } }),
    ).toEqual({
      ok: false,
      error: STAND_IN_ERROR,
    });
    expect(validateCall({ tool: 'reminder', args: { what: 'it' } }).ok).toBe(false);
  });
  it('lets a real subject through', () => {
    expect(
      validateCall({ tool: 'reminder', args: { what: 'call the dentist', when: 'Monday' } }).ok,
    ).toBe(true);
    expect(isStandInSubject('book the dentist on Monday morning')).toBe(false);
    expect(isStandInSubject('do that on Monday morning')).toBe(true);
    expect(isStandInSubject('about it tomorrow')).toBe(true);
  });
});
