/**
 * The paths docs/ENGLISH-ONLY-AUDIT.md lists as fixed: each read the request with English words,
 * and is now checked in several languages. The sentences are made up for these tests.
 */
import {
  HALF_SYSTEM,
  isListInput,
  lengthAsLetters,
  listedReminders,
  listHalves,
  listReminderTail,
  LIST_MOMENTS,
  longInputLine,
  momentsNamed,
  parseHalf,
} from '@/engine/long-input';
import { narrowedSpec, NARROW_SCORE, NOT_LISTED, TOOLS, validateCall } from '@/engine/tools-logic';
import {
  endClockPrompt,
  endKindPrompt,
  endMinutesPrompt,
  parseEndClock,
  parseEndKind,
  parseEndMinutes,
  settingEndAsked,
  settingEndRead,
} from '@/integrations/setting-end';

// Tuesday 22 December 2026, 10:00.
const NOW = new Date(2026, 11, 22, 10, 0);
const at = (ms: number) => {
  const d = new Date(ms);
  return [d.getDate(), d.getHours(), d.getMinutes()];
};

const WEEKS: Record<string, string> = {
  en: 'Quick run through my week: Monday the car goes to the garage at 7:30, Wednesday there is parents’ evening at 6pm, Thursday around noon the chimney sweep comes and Saturday at 10 we celebrate at Gran’s. Can you sort that for me?',
  de: 'Kurz zu meiner Woche: am Montag muss das Auto um 7:30 in die Werkstatt, Mittwoch ist um 18 Uhr Elternabend, am Donnerstag kommt mittags der Schornsteinfeger und Samstag um 10 feiern wir bei Oma. Kannst du mir das sortieren?',
  fr: 'Petit point sur ma semaine : lundi la voiture va au garage à 7h30, mercredi réunion des parents à 18 h, jeudi le ramoneur passe vers midi et samedi à 10 h on fête ça chez mamie. Tu peux me remettre ça en ordre ?',
  es: 'Te cuento mi semana: el lunes dejo el coche en el taller a las 7:30, el miércoles hay reunión de padres a las 18:00, el jueves viene el deshollinador a mediodía y el sábado a las 10 celebramos en casa de la abuela. ¿Me lo ordenas?',
  it: 'Ti riassumo la settimana: lunedì porto la macchina in officina alle 7:30, mercoledì c’è la riunione dei genitori alle 18:00, giovedì verso mezzogiorno passa lo spazzacamino e sabato alle 10 festeggiamo dalla nonna. Me la metti in ordine?',
  pl: 'Mój tydzień w skrócie: w poniedziałek o 7:30 oddaję auto do warsztatu, w środę o 18:00 jest zebranie rodziców, w czwartek koło południa przychodzi kominiarz, a w sobotę o 10 świętujemy u babci. Poukładasz mi to?',
  ja: '今週の予定をまとめます。月曜日は7時30分に車を修理工場へ、水曜日は18時から保護者会、木曜日は昼ごろ煙突掃除の人が来て、土曜日は10時におばあちゃんの家でお祝いです。整理してもらえますか？',
};

describe('a week of plans is a list in any language (it was one in English only)', () => {
  it.each(Object.entries(WEEKS))('%s: its days are counted and it is read as a list', (_l, q) => {
    expect(momentsNamed(q, NOW)).toBeGreaterThanOrEqual(LIST_MOMENTS);
    expect(isListInput(q)).toBe(true);
    expect(longInputLine(q)).toMatch(/a card after your answer/);
  });

  it.each([
    'Erinnere mich am Donnerstag um 9 an den Zahnarzt und stell mir dafür am Mittwochabend noch einen Wecker, damit ich die Unterlagen heraussuche, die ich mitbringen soll, ja?',
    'Rappelle-moi jeudi à 9 h le rendez-vous chez le dentiste, et mets-moi aussi une alarme mercredi soir pour que je retrouve les papiers que je dois apporter, d’accord ?',
    '木曜日の9時に歯医者があるのでリマインドして、それから水曜日の夜に持っていく書類を探すためのアラームもお願いします。あと保険証も忘れないように伝えてください。',
  ])('a request with two days is no list: %s', (q) => {
    expect(lengthAsLetters(q)).toBeGreaterThanOrEqual(160);
    expect(momentsNamed(q, NOW)).toBeLessThan(LIST_MOMENTS);
    expect(isListInput(q)).toBe(false);
  });

  it('a dense script is long enough at fewer characters', () => {
    expect(WEEKS.ja.length).toBeLessThan(160);
    expect(lengthAsLetters(WEEKS.ja)).toBeGreaterThanOrEqual(160);
    expect(lengthAsLetters('plain letters')).toBe(13);
  });
});

describe('the reminders of a list’s answer are dated in its language', () => {
  it.each([
    [
      'de',
      '1. Montag um 7:30: Auto in die Werkstatt\n2. **Mittwoch um 18 Uhr:** Elternabend\n3. Samstag um 10 – Feier bei Oma',
    ],
    [
      'fr',
      '1. Lundi à 7h30 : voiture au garage\n2. **Mercredi à 18 h :** réunion des parents\n3. Samedi à 10 h – fête chez mamie',
    ],
    [
      'es',
      '1. Lunes a las 7:30: coche al taller\n2. **Miércoles a las 18:00:** reunión de padres\n3. Sábado a las 10 – celebración en casa de la abuela',
    ],
    [
      'it',
      '1. Lunedì alle 7:30: macchina in officina\n2. **Mercoledì alle 18:00:** riunione dei genitori\n3. Sabato alle 10 – festa dalla nonna',
    ],
    [
      'pl',
      '1. Poniedziałek o 7:30: auto do warsztatu\n2. **Środa o 18:00:** zebranie rodziców\n3. Sobota o 10 – świętowanie u babci',
    ],
    [
      'ja',
      '1. 月曜日7時30分：車を修理工場へ\n2. **水曜日18時：** 保護者会\n3. 土曜日10時 – おばあちゃんの家でお祝い',
    ],
  ])('%s: each line gets its day and its hour', (lang, answer) => {
    const got = listedReminders(answer, WEEKS[lang], NOW);
    expect(got.map((r) => at(r.dueAt))).toEqual([
      [28, 7, 30],
      [23, 18, 0],
      [26, 10, 0],
    ]);
    expect(got.every((r) => !r.allDay && r.title.length > 3)).toBe(true);
    expect(listReminderTail(answer, WEEKS[lang], NOW)!.reminders).toHaveLength(3);
  });

  it('a day the message does not name, or a line with two days, is never proposed', () => {
    const got = listedReminders(
      '1. Dienstag um 9: Blumen kaufen\n2. Montag oder Mittwoch: Werkstatt anrufen\n3. Samstag um 10: Feier bei Oma',
      WEEKS.de,
      NOW,
    );
    expect(got.map((r) => r.title)).toEqual(['Feier bei Oma']);
  });
});

describe('an hour with no half of the day is asked of the model, a line at a time', () => {
  // Made up, in Spanish and in Dutch: an evening thing and a morning thing said with a bare hour.
  const es =
    'Semana movida: el miércoles a las 9 tengo al técnico de la caldera, el jueves revisión del coche a las 16:15, el viernes a las 8 cenamos con Lucía y el sábado toca limpiar el trastero. ¿Qué no debo olvidar?';
  const answer =
    '1. Miércoles a las 9: técnico de la caldera\n2. Jueves a las 16:15: revisión del coche\n3. Viernes a las 8: cena con Lucía';
  const scripted = (letters: Record<string, string>) => {
    const asked: string[] = [];
    const ask = async (prompt: string, system: string, maxTokens: number) => {
      expect(system).toBe(HALF_SYSTEM);
      expect(maxTokens).toBe(2);
      const line = prompt.split('\n').find((l) => l.startsWith('Thing: '))!;
      const thing = Object.keys(letters).find((k) => line.includes(k)) ?? line;
      asked.push(thing);
      return letters[thing] ?? '';
    };
    return { ask, asked };
  };

  it('asks only the lines whose hour does not say its half, and puts each where the model says', async () => {
    const m = scripted({ caldera: 'A', Lucía: ' B' });
    const halves = await listHalves(answer, es, m.ask, NOW);
    expect(m.asked).toEqual(['caldera', 'Lucía']);
    const got = listedReminders(answer, es, NOW, halves);
    expect(got.map((r) => at(r.dueAt))).toEqual([
      [23, 9, 0],
      [24, 16, 15],
      [25, 20, 0],
    ]);
  });

  it('asked and not clear, the reminder is for the day with no time: never a guessed half', async () => {
    const m = scripted({ caldera: 'A', Lucía: 'C' });
    const got = listedReminders(answer, es, NOW, await listHalves(answer, es, m.ask, NOW));
    expect(got[2]).toMatchObject({ allDay: true, title: 'Cena con Lucía' });
    expect(new Date(got[2].dueAt).getDate()).toBe(25);
    const failing = async () => {
      throw new Error('no model');
    };
    const none = listedReminders(answer, es, NOW, await listHalves(answer, es, failing, NOW));
    expect(none.map((r) => r.allDay)).toEqual([true, false, true]);
  });

  it('the message’s own half is used before any question', async () => {
    const nl =
      'Drukke dagen: woensdag om 9 uur ’s ochtends de monteur voor de ketel, donderdag om 16:15 de autokeuring, vrijdag om 8 uur ’s avonds eten met Loes en zaterdag de schuur opruimen. Wat mag ik niet vergeten?';
    const lines = '1. Woensdag om 9: monteur\n2. Vrijdag om 8: eten met Loes';
    const m = scripted({});
    const halves = await listHalves(lines, nl, m.ask, NOW);
    expect(m.asked).toEqual([]);
    expect(listedReminders(lines, nl, NOW, halves).map((r) => at(r.dueAt))).toEqual([
      [23, 9, 0],
      [25, 20, 0],
    ]);
  });

  it('ten and eleven with nothing said are the morning’s, one to six the afternoon’s: neither is asked about', async () => {
    const it2 =
      'Settimana piena: mercoledì alle 10 ho il commercialista, giovedì alle 11 ritiro gli occhiali, venerdì alle 6 aperitivo con Dario e sabato si va al mercato. Cosa rischio di dimenticare?';
    const lines =
      '1. Mercoledì alle 10: commercialista\n2. Giovedì alle 11: ritiro occhiali\n3. Venerdì alle 6: aperitivo con Dario';
    // Asked, the model would say the morning: it is not asked.
    const m = scripted({ Dario: 'A' });
    const halves = await listHalves(lines, it2, m.ask, NOW);
    expect(m.asked).toEqual([]);
    expect(listedReminders(lines, it2, NOW, halves).map((r) => at(r.dueAt))).toEqual([
      [23, 10, 0],
      [24, 11, 0],
      [25, 18, 0],
    ]);
  });

  it('reads the letter only', () => {
    expect(parseHalf('A')).toBe('am');
    expect(parseHalf(' "B".')).toBe('pm');
    expect(parseHalf('C')).toBeNull();
    expect(parseHalf('Afternoon')).toBeNull();
    expect(parseHalf('')).toBeNull();
  });

  it('a message that is no list is asked nothing', async () => {
    const m = scripted({});
    expect((await listHalves(answer, 'Wat is er vrijdag om 8?', m.ask, NOW)).size).toBe(0);
    expect(m.asked).toEqual([]);
  });
});

describe('where a phone setting’s change ends, in any language', () => {
  /** A model that answers each pass by its prompt. */
  const model = (kind: string, value = '') => {
    const calls: string[] = [];
    const ask = async (prompt: string) => {
      const pass = prompt.includes('Does it say when') ? 'kind' : 'value';
      calls.push(pass);
      return pass === 'kind' ? kind : value;
    };
    return { ask, calls };
  };

  it.each([
    ['de', 'Nicht stören an bis 8 Uhr', '{"hour": 8, "minute": 0}', [22, 20, 0]],
    ['es', 'No molestar hasta las 6 de la tarde', '{"hour":6,"minute":0,"ampm":"pm"}', [22, 18, 0]],
    ['fr', 'Ne pas déranger jusqu’à 9h30 du matin', '{"hour":9,"minute":30,"ampm":"am"}', [23, 9, 30]], // prettier-ignore
    ['ja', '午後11時までおやすみモード', '{"hour": 11, "minute": 0, "ampm": "pm"}', [22, 23, 0]],
    ['pl', 'Nie przeszkadzać do 14:45', '{"hour": 14, "minute": 45}', [22, 14, 45]],
  ])('%s: a clock time, the half apart', async (_l, q, reply, want) => {
    const m = model('A', reply);
    expect(at((await settingEndAsked(q, NOW, m.ask))!)).toEqual(want);
    expect(m.calls).toEqual(['kind', 'value']);
  });

  it.each([
    ['de', 'Für 2 Stunden stumm', '120', 120],
    ['it', 'Silenzioso per 45 minuti', '45', 45],
    ['ja', '2時間だけマナーモード', '120', 120],
    ['nl', 'Een kwartier lang niet storen, 15 minuten dus', '15', 15],
  ])('%s: a length of time, in minutes', async (_l, q, reply, minutes) => {
    const m = model('B', reply);
    expect(await settingEndAsked(q, NOW, m.ask)).toBe(NOW.getTime() + minutes * 60_000);
  });

  it('a reading at odds with the request’s own digits is no end', async () => {
    expect(
      await settingEndAsked('Silenzioso per 45 minuti', NOW, model('B', '450').ask),
    ).toBeNull();
    expect(
      await settingEndAsked('Nicht stören an bis 8 Uhr', NOW, model('A', '{"hour": 10}').ask),
    ).toBeNull();
    expect(parseEndClock('{"hour": 8, "minute": 20}', 'bis 8 Uhr')).toBeNull();
    expect(parseEndClock('{"hour": 7, "minute": 45}', 'Viertel vor 8')).toBeNull();
    expect(parseEndMinutes('90', 'pendant une heure et demie')).toBe(90);
    expect(parseEndMinutes('0', 'x')).toBeNull();
  });

  it('no end said, an unclear letter or a failing model: no end, and nothing more is asked', async () => {
    for (const reply of ['D', 'E', '', 'maybe']) {
      const m = model(reply, '{"hour": 3}');
      expect(await settingEndAsked('Nicht stören an, ich habe 3 Termine', NOW, m.ask)).toBeNull();
      expect(m.calls).toEqual(['kind']);
    }
    const failing = async () => {
      throw new Error('no model');
    };
    expect(await settingEndAsked('bis 8 Uhr', NOW, failing)).toBeNull();
  });

  it('a request with no digit and no word for a time is asked nothing', async () => {
    for (const q of ['Taschenlampe an', 'Activa el No molestar', 'マナーモードにして']) {
      const m = model('A', '{"hour": 8}');
      expect(await settingEndAsked(q, NOW, m.ask)).toBeNull();
      expect(m.calls).toEqual([]);
    }
  });

  it('a part of a day with a day named is that day’s morning; with none it is not read', async () => {
    expect(at((await settingEndAsked('Niet storen tot morgen', NOW, model('C').ask))!)).toEqual([
      23, 9, 0,
    ]);
    expect(await settingEndAsked('Stumm bis zum Abend', NOW, model('C').ask)).toBe(null);
    // The letter for a part of a day, beside a number: the clock is asked for, and must be it.
    const m = model('C', '{"hour": 21, "minute": 0}');
    expect(at((await settingEndAsked('Não incomodar até às 21h', NOW, m.ask))!)).toEqual([
      22, 21, 0,
    ]);
    expect(m.calls).toEqual(['kind', 'value']);
    expect(
      await settingEndAsked('Stumm für den Abend, ich habe 3 Gäste', NOW, model('C', '{"hour": 9}').ask), // prettier-ignore
    ).toBeNull();
  });

  it('wording the patterns read is not asked about', async () => {
    const m = model('B', '5');
    expect(at((await settingEndRead('Do Not Disturb until 8', NOW, m.ask))!)).toEqual([22, 20, 0]);
    expect(m.calls).toEqual([]);
    expect(await settingEndRead('Handy 30 Minuten stumm', NOW, model('B', '30').ask)).toBe(
      NOW.getTime() + 30 * 60_000,
    );
  });

  it('the passes show the request alone and read letters and digits only', () => {
    const q = 'Nicht stören bis 8 Uhr';
    for (const p of [endKindPrompt(q), endClockPrompt(q), endMinutesPrompt(q)])
      expect(p.startsWith(`Request: ${JSON.stringify(q)}\n`)).toBe(true);
    expect(parseEndKind(' a')).toBe('clock');
    expect(parseEndKind('"B"')).toBe('length');
    expect(parseEndKind('C.')).toBe('part');
    expect(parseEndKind('D')).toBe('none');
    expect(parseEndKind('About')).toBeNull();
  });
});

describe('the first list of settings is cut by the app’s own text in every language', () => {
  const tool = (n: string) => TOOLS.find((t) => t.name === n)!;
  const cut = (q: string) => narrowedSpec(tool('app_setting'), q).args.setting.values!;
  const whole = tool('app_setting').args.setting.values!;

  it.each([
    ['de', 'Antworten bitte nicht mehr sprechen', 'speak_answers'],
    ['fr', 'Arrête de dire les réponses', 'speak_answers'],
    ['es', 'Quita lo de decir las respuestas en voz alta', 'speak_answers'],
    ['it', 'Smetti di pronunciare le risposte', 'speak_answers'],
    ['pt', 'Para de falar as respostas', 'speak_answers'],
    ['pl', 'Wyszukiwanie online ma być wyłączone', 'online_lookup'],
    ['ja', '回答の読み上げを止めて', 'speak_answers'],
    ['nl', 'Antwoorden niet meer uitspreken', 'speak_answers'],
  ])('%s: the setting its own language names is in the list', (_l, q, id) => {
    expect(cut(q)).toContain(id);
  });

  it('a cut list says it is not all there is, by a value that is no setting', () => {
    const list = cut('Antworten bitte nicht mehr sprechen');
    expect(list.length).toBeLessThan(whole.length);
    expect(list[list.length - 1]).toBe(NOT_LISTED);
    expect(whole).not.toContain(NOT_LISTED);
    // The schema refuses it, so the retry (which shows every setting) is asked.
    const v = validateCall({ tool: 'app_setting', args: { setting: NOT_LISTED, do: 'off' } });
    expect(v.ok).toBe(false);
  });

  it('a request in a script without spaces is shown the whole list', () => {
    expect(cut('保存しているデータを何もかも消去して')).toBe(whole);
    expect(cut('Wi-Fi のときだけ写真を読み込んで')).toBe(whole);
  });

  it.each(['żółć gęślą jaźń', 'the of and to in is'])(
    'everyday or unknown words alone cut nothing: %s',
    (q) => {
      expect(cut(q)).toBe(whole);
    },
  );

  it('English is cut as before, by a word few settings have', () => {
    const list = cut('turn the vibration off when I send');
    expect(list.length).toBeLessThan(whole.length);
    expect(list).toContain('vibrate');
    expect(NARROW_SCORE).toBeGreaterThan(0);
  });
});
