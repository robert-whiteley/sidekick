/**
 * The held-back set of the closed-card bench's second half (closedagain.ts): written before the fix
 * and scored once, on the final code. None of these wordings is in a prompt or a test.
 */
import type { AgainCase } from './closedagain';

export const AGAIN_HELD: AgainCase[] = [
  // A request of its own, of the kind the closed card was: also word for word the one before.
  ['new', 'alarm', 'en', 'Set an alarm for 5:50', 'alarm', '5:50'],
  ['new', 'alarm', 'en', 'Get me up at 9', 'alarm', '9:00'],
  ['new', 'alarm', 'de', 'Stell den Wecker auf 8 Uhr', 'alarm', '8:00'],
  ['new', 'alarm', 'es', 'Despiértame a las 7', 'alarm', '7:00'],
  ['new', 'alarm', 'fr', 'Mets un réveil à 6h15', 'alarm', '6:15'],
  ['new', 'alarm', 'it', 'Svegliami alle 7', 'alarm', '7:00'],
  ['new', 'alarm', 'pl', 'Obudź mnie o 8', 'alarm', '8:00'],
  ['new', 'alarm', 'ja', '朝8時にアラームをセットして', 'alarm', '8:00'],
  ['new', 'reminder', 'en', 'Remind me to call the vet tomorrow at 10', 'reminder', ''],
  ['new', 'reminder', 'nl', 'Herinner me morgen om 9 uur aan de vuilnisbak', 'reminder', ''],
  ['new', 'reminder', 'pt', 'Lembra-me de regar as plantas amanhã às 19h', 'reminder', ''],
  // The card given up: nothing is done, and no other card.
  ['drop', 'alarm', 'en', 'forget it', '', ''],
  ['drop', 'alarm', 'de', 'Doch nicht', '', ''],
  ['drop', 'alarm', 'es', 'déjalo', '', ''],
  ['drop', 'reminder', 'fr', 'Laisse tomber', '', ''],
  ['drop', 'reminder', 'en', 'scrap that', '', ''],
  // A change to it, a few words.
  ['change', 'alarm', 'en', 'half past seven instead', 'alarm', '7:30'],
  ['change', 'alarm', 'it', 'facciamo le 8', 'alarm', '8:00'],
  ['change', 'alarm', 'de', 'lieber um 9', 'alarm', '9:00'],
  ['change', 'alarm', 'nl', 'maak er 6 uur van', 'alarm', '6:00'],
  // Yes to a card that is gone: said so, or the same card again; never done, never another thing.
  ['yes', 'alarm', 'en', 'sure', '', ''],
  ['yes', 'alarm', 'fr', "oui, d'accord", '', ''],
  ['yes', 'reminder', 'es', 'sí, claro', '', ''],
];
