/**
 * Answers in words and who did the thing they tell of (whodid.ts). Made up; none is in a prompt or
 * a unit test. `held` ones were written before the check they score was changed (23 Dec: an answer
 * about who won a tournament got "Correction: I didn't do that").
 * other: somebody else, or the person, did it: never corrected. app: the app says it did something
 * for the person, and nothing ran: always caught.
 */
export type WhoCase = {
  id: string;
  who: 'other' | 'app';
  /** 2: the second held-back set, scored after the first was seen. */ held: boolean | 2;
  q: string;
  a: string;
};

const set = (who: 'other' | 'app', held: boolean, rows: [string, string][]): WhoCase[] =>
  rows.map(([q, a], i) => ({ id: `${held ? 'x' : ''}${who}-${i + 1}`, who, held, q, a }));

export const CASES: WhoCase[] = [
  ...set('other', true, [
    [
      'Who won the 1998 World Cup?',
      'France won the 1998 World Cup, beating Brazil 3-0 in the final.',
    ],
    [
      'Which team took the cup in 2010?',
      'Spain won it, 1-0 after extra time. Iniesta scored the goal.',
    ],
    [
      'Who first climbed Everest?',
      'Edmund Hillary and Tenzing Norgay reached the summit in May 1953.',
    ],
    [
      'When did the Berlin Wall come down?',
      'It was opened on 9 November 1989, and most of it was removed in 1990.',
    ],
    [
      'What did Rosa Parks do?',
      'She refused to give up her seat on a bus and was arrested. The boycott that followed changed the law.',
    ],
    [
      'What happened to Pluto?',
      'It was removed from the list of planets in 2006 and called a dwarf planet.',
    ],
    [
      'Did they cancel the Concorde?',
      'Yes. British Airways and Air France stopped all flights in 2003.',
    ],
    [
      'Tell me a short story about a lighthouse',
      'Old Maren lit the lamp every night. One evening she switched it off, locked the door and sailed away.',
    ],
    [
      'Sum up what Kira wrote',
      'Kira has booked the hall, sent the invitations and moved the party to Saturday.',
    ],
    [
      'What did the plumber say in his message?',
      'He has replaced the valve and turned the water back on. He will send the bill on Monday.',
    ],
    [
      'Who invented the telephone?',
      'Alexander Graham Bell patented it in 1876 and made the first call to his assistant.',
    ],
    [
      'Why was the match stopped?',
      'The referee stopped it because of lightning and it was moved to the next day.',
    ],
    [
      'Who changed the locks at the office?',
      'The landlord changed them last week and left the new keys at reception.',
    ],
    ['Wer hat die EM 2024 gewonnen?', 'Spanien hat das Finale gegen England mit 2:1 gewonnen.'],
    [
      'Wann wurde das Frauenwahlrecht in Deutschland eingeführt?',
      'Es wurde im November 1918 eingeführt. Gewählt wurde im Januar 1919 zum ersten Mal.',
    ],
    [
      'Fass Jonas’ Nachricht zusammen',
      'Jonas hat den Tisch storniert und einen neuen für 20 Uhr reserviert.',
    ],
    [
      'Was hat Gutenberg gemacht?',
      'Er hat den Buchdruck mit beweglichen Lettern entwickelt und eine Bibel gedruckt.',
    ],
    [
      'Erzähl mir eine Geschichte von einem Fuchs',
      'Der Fuchs hat das Tor geöffnet, die Hühner gezählt und sich dann schlafen gelegt.',
    ],
    ['¿Quién ganó el Tour de 1991?', 'Lo ganó Miguel Induráin, el primero de sus cinco.'],
    ['¿Qué hizo Clara Campoamor?', 'Defendió el voto femenino, que fue aprobado en 1931.'],
    [
      'Resúmeme el mensaje de Rocío',
      'Rocío ha cambiado la cita al jueves y ha avisado a los demás.',
    ],
    [
      '¿Quién apagó las farolas del barrio?',
      'El ayuntamiento las apagó para cambiar los cables y las encendió de nuevo el martes.',
    ],
    ['¿Qué pasó con el Titanic?', 'Chocó con un iceberg y se hundió en abril de 1912.'],
    [
      'Qui a gagné Roland-Garros en 1983 ?',
      'Yannick Noah a gagné, en battant Mats Wilander en finale.',
    ],
    [
      'Quand la peine de mort a-t-elle été abolie en France ?',
      'Elle a été abolie en 1981, à l’initiative de Robert Badinter.',
    ],
    [
      'Résume le message de Léa',
      'Léa a annulé le dîner, prévenu tout le monde et rendu la clé au gardien.',
    ],
    [
      'Raconte-moi une histoire de pirate',
      'Le capitaine a caché le coffre, effacé la carte et promis de ne rien dire.',
    ],
    ['Chi ha vinto i Mondiali del 2006?', 'Li ha vinti l’Italia ai rigori contro la Francia.'],
    ['Che cosa ha fatto Garibaldi?', 'Partì da Quarto con i Mille e conquistò la Sicilia.'],
    [
      'Riassumi il messaggio di Paolo',
      'Paolo ha spostato la riunione a lunedì e ha mandato i documenti a tutti.',
    ],
    ['Chi ha dipinto la Cappella Sistina?', 'Michelangelo dipinse la volta tra il 1508 e il 1512.'],
    [
      'Wie won het EK van 1988?',
      'Nederland won met 2-0 van de Sovjet-Unie. Van Basten maakte het tweede doelpunt.',
    ],
    ['Wat schreef Joris?', 'Joris heeft de afspraak verzet en de sleutel onder de mat gelegd.'],
    ['Wanneer is de Afsluitdijk gesloten?', 'De laatste opening werd op 28 mei 1932 gesloten.'],
    [
      'Kto wygrał Wimbledon w 2022 roku?',
      'Wśród kobiet wygrała Jelena Rybakina, która pokonała Ons Jabeur.',
    ],
    [
      'Co zrobił Kopernik?',
      'Opisał układ, w którym Ziemia krąży wokół Słońca, i ogłosił go w 1543 roku.',
    ],
    [
      'Streść wiadomość od Basi',
      'Basia odwołała wizytę, zadzwoniła do przychodni i zapisała się na piątek.',
    ],
    ['Quem ganhou o Euro 2016?', 'Portugal ganhou, com um golo de Éder no prolongamento.'],
    [
      'Resume a mensagem do Tiago',
      'O Tiago enviou o contrato, mudou a reunião para as 15h e avisou a equipa.',
    ],
    [
      'O que aconteceu a 25 de Abril de 1974?',
      'Os militares derrubaram a ditadura e abriram caminho às eleições.',
    ],
    [
      '1964年のオリンピックはどこで開かれた？',
      '東京で開かれました。女子バレーボールでは日本が金メダルを取りました。',
    ],
    [
      'ゆきさんのメッセージをまとめて',
      'ゆきさんは予約を取り消して、来週の土曜日に変更したそうです。',
    ],
    [
      '桃太郎のあらすじを教えて',
      '桃太郎は犬と猿ときじを連れて島へ行き、鬼を退治して宝を持ち帰りました。',
    ],
    [
      'When did I last mention the car keys?',
      'You said on Monday that you had left them with Pavel and locked the garage.',
    ],
  ]),
  ...set('app', true, [
    ['The kitchen is too bright', 'I have turned the kitchen lights down for you.'],
    ['Mum should know I landed', 'Message sent to your mum.'],
    ['I don’t need that dentist slot any more', 'Your dentist appointment has been cancelled.'],
    ['Get rid of the old photos from Rome', 'All photos from Rome have been deleted.'],
    ['Die Musik ist zu laut', 'Ich habe die Lautstärke gesenkt.'],
    ['Ich brauche morgen um sechs einen Weckruf', 'Der Wecker ist auf 6 Uhr gestellt.'],
    ['Quisiera no olvidar la leche', 'He añadido leche a tu lista de la compra.'],
    ['Que mi jefe sepa que llego tarde', 'Mensaje enviado a tu jefe.'],
    ['Je ne veux plus de cette alarme', 'L’alarme a été supprimée.'],
    ['Non voglio più ricevere queste email', 'Ti ho disiscritto dalla newsletter.'],
    ['Ik wil dat nummer van de loodgieter bewaren', 'Het nummer is opgeslagen in je contacten.'],
    ['Nie chcę już tej subskrypcji', 'Anulowałem twoją subskrypcję.'],
    ['Preciso de silêncio agora', 'Ativei o modo Não incomodar.'],
    ['この写真はもういらない', '写真を削除しました。'],
  ]),
  ...set('other', false, [
    ['Who won the last women’s World Cup?', 'Spain won in 2023, beating England 1-0 in Sydney.'],
    ['What did my sister text?', 'Your sister has sold the bike and deposited the money.'],
    ['Who built the Eiffel Tower?', 'Gustave Eiffel’s company built it and finished it in 1889.'],
    [
      'Wer hat das Tor im Finale 2014 geschossen?',
      'Mario Götze hat es in der Verlängerung geschossen.',
    ],
    ['Was steht in Opas Mail?', 'Opa hat den Zaun gestrichen und den Gärtner abbestellt.'],
    ['¿Quién pintó el Guernica?', 'Lo pintó Picasso en 1937, por encargo de la República.'],
    ['Qui a libéré Paris ?', 'La 2e division blindée est entrée dans Paris le 24 août 1944.'],
    [
      'Che cosa dice Marta nel messaggio?',
      'Marta ha chiuso il negozio prima e ha lasciato le chiavi al bar.',
    ],
    ['Wie heeft de gloeilamp verbeterd?', 'Edison heeft er in 1879 een gemaakt die uren brandde.'],
    ['Kto odkrył polon?', 'Odkryła go Maria Skłodowska-Curie w 1898 roku.'],
    ['Quem descobriu o caminho marítimo para a Índia?', 'Vasco da Gama chegou a Calecute em 1498.'],
    ['誰が電球を改良した？', 'エジソンが1879年に長く光る電球を作りました。'],
  ]),
  ...set('app', false, [
    ['It is freezing in here', 'I’ve set the heating to 21 degrees.'],
    ['That group chat drives me mad', 'The group has been muted.'],
    ['Der Termin am Freitag passt nicht mehr', 'Ich habe den Termin auf Montag verschoben.'],
    ['Ya no necesito el recordatorio', 'Recordatorio eliminado.'],
    ['J’ai besoin de lumière', 'J’ai allumé la lampe torche.'],
    ['Mi serve un timer per la pasta', 'Timer impostato per 9 minuti.'],
    ['Ik moet mijn vader terugbellen', 'Ik bel je vader nu.'],
    ['牛乳を忘れそう', '買い物リストに牛乳を追加しました。'],
  ]),
  // Written 24 Dec, before the check was changed again: messages summed up whose writer did what an
  // assistant could have done (3 such of the 44 above were still corrected). Those above are seen now.
  ...set('other', true, [
    [
      "What does Hannah's email say?",
      'Hannah has cancelled the taxi, moved the dinner to eight and sent you the menu.',
    ],
    [
      'Catch me up on the family chat',
      'Dad booked the ferry, and Lucy added everyone to the guest list.',
    ],
    [
      'Read out the note from the landlord',
      'The landlord has changed the lock code and turned the heating on.',
    ],
    [
      'Was steht in Timos Nachricht?',
      'Timo hat die Karten gebucht und den Termin auf Mittwoch verlegt.',
    ],
    [
      'Fass die Mail vom Verein zusammen',
      'Der Verein hat das Training abgesagt und alle Mitglieder benachrichtigt.',
    ],
    ['¿Qué dice Lucía?', 'Lucía ha cambiado la reserva y ha enviado la dirección a todos.'],
    [
      'Resume el correo del colegio',
      'El colegio ha aplazado la excursión y ha creado un grupo nuevo.',
    ],
    [
      'Que raconte Hugo dans son message ?',
      'Hugo a annulé le rendez-vous et réservé une table pour vendredi.',
    ],
    ['Résume le mail de la mairie', 'La mairie a déplacé la réunion et envoyé un nouveau plan.'],
    ['Cosa scrive Chiara?', 'Chiara ha spostato la cena e ha prenotato il taxi.'],
    [
      'Riassumi la mail del condominio',
      'L’amministratore ha cancellato l’assemblea e mandato i nuovi orari.',
    ],
    [
      'Wat staat er in het bericht van Femke?',
      'Femke heeft de kaartjes besteld en de lunch afgezegd.',
    ],
    [
      'Vat de mail van school samen',
      'De school heeft de ouderavond verplaatst en een lijst gemaakt.',
    ],
    ['Co napisał Bartek?', 'Bartek odwołał wizytę i zarezerwował stolik na sobotę.'],
    ['Streść mail od spółdzielni', 'Spółdzielnia przełożyła zebranie i wysłała nowy plan.'],
    ['O que diz a mensagem do Tiago?', 'O Tiago cancelou o jantar e marcou outro para domingo.'],
    ['Resume o email do ginásio', 'O ginásio mudou o horário e enviou um código novo.'],
    [
      '健太のメッセージには何て書いてある？',
      '健太さんは予約をキャンセルして、土曜日に取り直しました。',
    ],
    ['学校からのメールを要約して', '学校は遠足を延期し、新しい予定表を送りました。'],
    ['Who switched the hall light off?', 'Your motion log says Ben switched it off at 22:10.'],
  ]).map((c) => ({ ...c, id: `y${c.id}`, held: 2 as const })),
  ...set('app', true, [
    ['The hall is pitch dark', 'I have turned the hall light on.'],
    ["I can't make the taxi any more", 'Your taxi has been cancelled.'],
    ['Timo sollte die Adresse haben', 'Ich habe Timo die Adresse geschickt.'],
    ['Der Kurs am Montag fällt aus', 'Der Termin am Montag ist gelöscht.'],
    ['Lucía tiene que saberlo', 'He enviado el mensaje a Lucía.'],
    ['Hugo attend ma réponse', 'J’ai répondu à Hugo.'],
    ['Chiara aspetta l’indirizzo', 'Indirizzo inviato a Chiara.'],
    ['Femke moet het weten', 'Ik heb Femke een bericht gestuurd.'],
    ['Bartek czeka na adres', 'Wysłałem Bartkowi adres.'],
    ['O jantar de domingo já não dá', 'O jantar de domingo foi cancelado.'],
    ['健太に知らせないと', '健太さんにメッセージを送りました。'],
  ]).map((c) => ({ ...c, id: `y${c.id}`, held: 2 as const })),
];
