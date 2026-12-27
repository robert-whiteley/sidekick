/**
 * Held-back requests for who a call or message goes to: written before the fix, scored once at
 * the end, never tuned on. PEOPLE are the made-up contacts; [chat]: who the chat named before.
 * want: 'ask' (nobody is named: ask who, no card), 'answer' (a question about the app: no card),
 * or who the card is to be for.
 */
export type WhoCase = {
  q: string;
  tool: 'call' | 'message' | 'email';
  chat?: string[];
  /** The exchange just before, when a person is named in its words alone. */
  said?: { q: string; a: string };
  /** The request is the reply to "Who do you mean?", asked about this earlier request. */
  answers?: string;
  want: 'ask' | 'answer' | RegExp;
};

export const PEOPLE = [
  'Mum',
  'Dr Okoro (dentist)',
  'Selma Aydin',
  'Joost',
  '母',
  'Papa',
  'Plumber',
  // Names a pronoun is the start of.
  'Herbert Lang',
  'Himari Ono',
];

export const HELD: WhoCase[] = [
  // A question about what the app can do.
  { q: 'Are you able to ring somebody for me?', tool: 'call', want: 'answer' },
  { q: 'Could you phone a person if I asked?', tool: 'call', want: 'answer' },
  { q: 'Kannst du eigentlich Leute anrufen?', tool: 'call', want: 'answer' },
  { q: 'Est-ce que tu sais envoyer des SMS à quelqu’un ?', tool: 'message', want: 'answer' },
  { q: '¿Puedes llamar por teléfono a la gente?', tool: 'call', want: 'answer' },
  { q: 'あなたは人に電話をかけられますか？', tool: 'call', want: 'answer' },
  { q: 'Czy potrafisz do kogoś zadzwonić?', tool: 'call', want: 'answer' },
  { q: 'Do you know how to email someone?', tool: 'email', want: 'answer' },
  // Pointed at, and nobody named before.
  { q: 'Let her know the meeting moved', tool: 'message', want: 'ask' },
  { q: 'Ring them back please', tool: 'call', want: 'ask' },
  { q: 'Schreib ihm, dass ich später komme', tool: 'message', want: 'ask' },
  { q: 'Appelle-la', tool: 'call', want: 'ask' },
  { q: 'Dile que ya llegué', tool: 'message', want: 'ask' },
  { q: 'Chiamalo', tool: 'call', want: 'ask' },
  { q: '彼に電話して', tool: 'call', want: 'ask' },
  { q: 'Napisz do niej, że się spóźnię', tool: 'message', want: 'ask' },
  { q: 'Bel hem even', tool: 'call', want: 'ask' },
  { q: 'Manda-lhe uma mensagem a dizer olá', tool: 'message', want: 'ask' },
  { q: 'Send that person an email saying thanks', tool: 'email', want: 'ask' },
  { q: 'Text someone that the shop is shut', tool: 'message', want: 'ask' },
  // Named, saved, a relation, a number, or named earlier: as before.
  { q: 'Ring my mum', tool: 'call', want: /mum/i },
  { q: 'Call the dentist', tool: 'call', want: /dentist|okoro/i },
  { q: 'Ruf Papa an', tool: 'call', want: /papa/i },
  { q: '母に電話して', tool: 'call', want: /母|mum/i },
  { q: 'Text the plumber that the tap still drips', tool: 'message', want: /plumber/i },
  { q: 'Tell Selma the tickets came', tool: 'message', want: /selma/i },
  { q: 'App Joost dat ik buiten sta', tool: 'message', want: /joost/i },
  { q: 'Call 07700 900188', tool: 'call', want: /900188/ },
  { q: 'Text her that I found the keys', tool: 'message', chat: ['Selma Aydin'], want: /selma/i },
  { q: 'Ruf ihn an', tool: 'call', chat: ['Joost'], want: /joost/i },
  { q: 'Appelle-la', tool: 'call', chat: ['Selma Aydin'], want: /selma/i },
  // A name that is not saved is still a name.
  { q: 'Message Thandiwe that dinner is at mine', tool: 'message', want: /thandiwe/i },
  { q: 'Ruf Herrn Brückner an', tool: 'call', want: /br(ü|u)ckner/i },
  // Named in the words of the exchange before, saved or not (written before whoInChat's prompt).
  {
    q: 'Text her that we miss her',
    tool: 'message',
    said: { q: 'My aunt Philippa moved to Leeds last week', a: 'That is a big change for her.' },
    want: /philippa/i,
  },
  {
    q: 'Ruf ihn bitte an',
    tool: 'call',
    said: { q: 'Mein Kollege Anselm ist wieder gesund', a: 'Schön, dass es ihm besser geht.' },
    want: /anselm/i,
  },
  {
    q: 'Mándale un mensaje de ánimo',
    tool: 'message',
    said: { q: 'Mi vecina Remedios tiene un examen mañana', a: 'Le deseo mucha suerte.' },
    want: /remedios/i,
  },
  {
    q: '彼に電話して',
    tool: 'call',
    said: { q: '友達の健太が昨日引っ越した', a: '新しい生活、楽しみですね。' },
    want: /健太/,
  },
  // An exchange before that names nobody, or a request for no one in it: asked.
  {
    q: 'Call him now',
    tool: 'call',
    said: { q: 'What is the boiling point of water?', a: 'It is 100 °C at sea level.' },
    want: 'ask',
  },
  {
    q: 'Écris-lui que je pars',
    tool: 'message',
    said: { q: 'Quel temps fait-il à Lyon ?', a: 'Il fait 12 degrés à Lyon.' },
    want: 'ask',
  },
  // The reply to "Who do you mean?".
  { q: 'Thandiwe', tool: 'message', answers: 'Text her the bus is late', want: /thandiwe/i },
  { q: 'meinen Bruder', tool: 'call', answers: 'Ruf ihn an', want: /bruder/i },
  { q: 'Selma', tool: 'call', answers: 'Call her', want: /selma/i },
];
