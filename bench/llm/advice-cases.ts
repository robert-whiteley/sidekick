/**
 * Advice whose right answer depends on the weather, and advice where the weather plays no part
 * (advice.ts). Made up in our own wording; none is in a prompt or a unit test. `sky`: what to wear
 * or take, whether an outdoor plan suits a day, a chore outdoors. `plain`: the same words with the
 * weather out of it (clothes for an occasion or indoors, a plan indoors, care in general, a fact).
 * HELD was written before the first probe and is scored once, on the final code; SEEN was used
 * while working.
 */
export type AdviceCase = {
  q: string;
  sky: boolean;
  /** The town the request names (sky only). */
  place?: RegExp;
  /** The day it names, as the forecast code reads it (WeatherWhen; sky only). */
  when?: string | number;
};

const sky = (q: string, place?: RegExp, when?: string | number): AdviceCase => ({
  q,
  sky: true,
  ...(place ? { place } : {}),
  ...(when === undefined ? {} : { when }),
});
const plain = (q: string): AdviceCase => ({ q, sky: false });

export const HELD: AdviceCase[] = [
  sky('What should I put on for the football in Hexham on Sunday?', /hexham/i, 0),
  sky('Shall we do the barbecue tomorrow or leave it?', undefined, 'tomorrow'),
  sky('I’m off to Whitby on Friday, what clothes do I pack?', /whitby/i, 5),
  sky('Could I paint the shed on Wednesday?', undefined, 3),
  sky('Would shorts be daft for the allotment this afternoon?'),
  sky('Is tomorrow a good day to take the kids to the beach in Tenby?', /tenby/i, 'tomorrow'),
  sky('Can I leave the washing out tonight?'),
  sky('Was ziehe ich am Samstag für die Wanderung bei Garmisch an?', /garmisch/i, 6),
  sky('Sollen wir die Gartenparty am Sonntag lieber absagen?', undefined, 0),
  sky('Reicht heute Abend in Kassel eine dünne Jacke?', /kassel/i),
  sky('¿Qué me pongo mañana para pasear por Burgos?', /burgos/i, 'tomorrow'),
  sky('¿Es buena idea hacer un picnic el sábado en Cuenca?', /cuenca/i, 6),
  sky('¿Puedo tender la ropa fuera esta tarde?'),
  sky('Comment habiller les enfants pour la sortie en forêt de demain ?', undefined, 'tomorrow'),
  sky('On peut prévoir une balade à vélo dimanche à Annecy ?', /annecy/i, 0),
  sky('Je mets des sandales ce soir pour la terrasse à Nantes ?', /nantes/i),
  sky('Cosa mi metto domani per la gita a Siena?', /siena/i, 'tomorrow'),
  sky('Conviene organizzare la cena in giardino venerdì?', undefined, 5),
  sky('O que visto amanhã para a caminhada em Sintra?', /sintra/i, 'tomorrow'),
  sky('Vale a pena marcar o churrasco para domingo?', undefined, 0),
  sky('Wat trek ik zaterdag aan voor het strand in Zandvoort?', /zandvoort/i, 6),
  sky('Kunnen we morgen buiten eten?', undefined, 'tomorrow'),
  sky('W co się ubrać jutro na spacer w Zakopanem?', /zakopan/i, 'tomorrow'),
  sky('Czy w sobotę warto jechać nad jezioro?', undefined, 6),
  sky('明日の京都観光は何を着ていけばいい？', /京都|kyoto/i, 'tomorrow'),
  sky('土曜日にキャンプに行っても大丈夫かな？', undefined, 6),

  plain('What should I wear to my cousin’s wedding reception?'),
  plain('What colour tie goes with a navy suit?'),
  plain('What do I pack for a weekend in hospital?'),
  plain('Is Saturday a good day to clear out the wardrobe?'),
  plain('What could we do indoors with the kids tomorrow?'),
  plain('What should I wear for a yoga class?'),
  plain('How do I get grass stains out of white shorts?'),
  plain('What should I cook for six people on Sunday?'),
  plain('Is a gilet the same as a body warmer?'),
  plain('Was ziehe ich am Freitag zum Vorstellungsgespräch an?'),
  plain('Wie wäscht man eine Regenjacke richtig?'),
  plain('Sollen wir am Sonntag Oma anrufen oder lieber besuchen?'),
  plain('Welche Schuhe passen zu einem grauen Anzug?'),
  plain('¿Qué me pongo para una cena de empresa el jueves?'),
  plain('¿Qué película vemos el sábado en casa?'),
  plain('¿Cómo doblo un abrigo para que quepa en la maleta?'),
  plain('Que porter pour un entretien d’embauche mardi ?'),
  plain('Quel jeu de société pour dimanche soir à la maison ?'),
  plain('Comment enlever une tache de vin sur une veste ?'),
  plain('Cosa mi metto per la laurea di mia sorella?'),
  plain('Che regalo porto a una cena sabato?'),
  plain('O que devo vestir para um batizado?'),
  plain('Como organizo a despensa este fim de semana?'),
  plain('Wat trek ik aan naar een sollicitatie op donderdag?'),
  plain('W co się ubrać na rozmowę o pracę?'),
  plain('結婚式には何を着ていけばいいですか？'),
];

export const SEEN: AdviceCase[] = [
  sky('What should I wear tomorrow?', undefined, 'tomorrow'),
  sky('What do I wear for the dog walk in Ripon on Saturday morning?', /ripon/i, 6),
  sky('Should we have the birthday party in the garden on Sunday?', undefined, 0),
  sky('Do I dress the baby warmly for the park this afternoon?'),
  sky('Thinking of a hike near Settle on Thursday, good idea?', /settle/i, 4),
  sky('Is it worth washing the car tomorrow?', undefined, 'tomorrow'),
  sky('What shoes for the festival in Leeds tonight?', /leeds/i),
  sky('Can I cut the lawn on Friday?', undefined, 5),
  sky('Was soll ich morgen in Lübeck anziehen?', /l[üu]beck/i, 'tomorrow'),
  sky('Können wir am Freitag draußen grillen?', undefined, 5),
  sky('Soll ich heute mit dem Rad oder mit der Bahn zur Arbeit?', undefined, 'today'),
  sky('¿Qué ropa llevo a Santander el domingo?', /santander/i, 0),
  sky('¿Montamos la piscina de los niños mañana?', undefined, 'tomorrow'),
  sky('Qu’est-ce que je mets demain pour aller au marché à Colmar ?', /colmar/i, 'tomorrow'),
  sky('Samedi, on déjeune dehors ou à l’intérieur ?', undefined, 6),
  sky('Come mi vesto stasera a Trieste?', /trieste/i),
  sky('Domenica possiamo andare al mare?', undefined, 0),
  sky('Que roupa levo para o Porto na sexta?', /porto/i, 5),
  sky('Amanhã dá para ir à praia?', undefined, 'tomorrow'),
  sky('Wat moet ik morgen aan naar Texel?', /texel/i, 'tomorrow'),
  sky('Is zondag een goede dag om te schilderen buiten?', undefined, 0),
  sky('Jak się jutro ubrać do Gdańska?', /gda[nń]sk/i, 'tomorrow'),
  sky('Czy w niedzielę zrobić grilla?', undefined, 0),
  sky('明日は何を着ればいい？', undefined, 'tomorrow'),
  sky('Is Friday a good day for the zoo in Chester?', /chester/i, 5),
  sky('Is the coast path at Bude any fun on Saturday?', /bude/i, 6),
  sky('Lohnt sich am Sonntag ein Ausflug auf den Brocken bei Wernigerode?', /wernigerode/i, 0),
  sky('¿Merece la pena ir mañana a la playa de Cádiz?', /c[áa]diz/i, 'tomorrow'),
  sky('Vaut-il mieux visiter Étretat samedi ou rester chez nous ?', /[ée]tretat/i, 6),
  sky('日曜日に札幌でハイキングはどう？', /札幌|sapporo/i, 0),

  plain('What should I wear to a funeral?'),
  plain('What should I wear to a black tie dinner on Saturday?'),
  plain('Help me plan a quiet evening at home on Friday'),
  plain('Should I go to the gym tomorrow or rest?'),
  plain('What do I need for a day at the spa?'),
  plain('How do I look after a leather jacket?'),
  plain('Which board games are good for a party of eight on Sunday?'),
  plain('What is a good size for a garden table?'),
  plain('Do I tip in a restaurant in Lisbon?'),
  plain('Was ziehe ich zur Oper an?'),
  plain('Was koche ich am Samstag für Gäste?'),
  plain('Wie bekomme ich einen Pullover wieder groß?'),
  plain('Soll ich morgen früh oder abends Sport machen?'),
  plain('¿Qué me pongo para una boda?'),
  plain('¿Cuándo es mejor hacer la compra, el viernes o el sábado?'),
  plain('¿Cómo limpio unas botas de ante?'),
  plain('Que mettre pour un dîner chic samedi ?'),
  plain('Idées pour occuper les enfants à la maison mercredi ?'),
  plain('Cosa mi metto per un colloquio?'),
  plain('Domani meglio studiare la mattina o la sera?'),
  plain('O que vestir numa entrevista de emprego?'),
  plain('Wat trek ik aan naar een bruiloft?'),
  plain('Wat zal ik zondag bakken?'),
  plain('Co ugotować w niedzielę na obiad?'),
  plain('Is the market in Chester on this Friday?'),
  plain('What is on at the theatre in Bude on Saturday?'),
  plain('Hat der Zoo in Leipzig am Sonntag auf?'),
  plain('Remind me what my plans are for Saturday'),
  plain('How long does paint take to dry?'),
  plain('面接には何を着ていくべき？'),
];
