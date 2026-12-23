/**
 * Held-back requests for the end of a phone setting's change (settingend.ts): a length of time
 * said with no number, one said with a number, a clock time, and none. Written before the fix and scored
 * once at the end. [min]: minutes from now the change ends, null when the request says no end.
 */
export const END_HELD: { q: string; min: number | null }[] = [
  { q: 'Kill the Wi-Fi for the next hour', min: 60 },
  { q: 'Bluetooth off for the coming hour please', min: 60 },
  { q: 'No Wi-Fi for this next half hour', min: 30 },
  { q: 'Schalte das WLAN für die nächste Stunde aus', min: 60 },
  { q: 'WLAN aus für eine halbe Stunde', min: 30 },
  { q: 'Coupe le Wi-Fi pendant la prochaine heure', min: 60 },
  { q: 'Désactive le Bluetooth pour une demi-heure', min: 30 },
  { q: 'Apaga el wifi durante la próxima hora', min: 60 },
  { q: 'Spegni il Wi-Fi per la prossima ora', min: 60 },
  { q: 'Zet wifi het komende uur uit', min: 60 },
  { q: 'Desliga o Wi-Fi durante a próxima hora', min: 60 },
  { q: 'Wyłącz Wi-Fi na najbliższą godzinę', min: 60 },
  { q: 'これから1時間Wi-Fiを切って', min: 60 },
  { q: 'Wi-Fi off for 25 minutes', min: 25 },
  { q: 'Bluetooth für 2 Stunden aus', min: 120 },
  { q: 'Turn the Wi-Fi off', min: null },
  { q: 'Schalte Bluetooth aus', min: null },
  { q: 'Apaga el wifi ahora mismo', min: null },
  { q: 'Coupe le Wi-Fi', min: null },
  { q: 'Wi-Fiをオフにして', min: null },
];
