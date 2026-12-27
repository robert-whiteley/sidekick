/**
 * The held-back set of the `docked` bench (DOCKED_SET=held): written with its right answers before
 * the check was scored on it, other documents and other questions than the dev set's. Not for tuning.
 */
import { type DockedSet, g, s, y } from './docked-cases';

export const HELD: DockedSet = {
  docs: {
    booking: {
      name: 'Booking confirmation.pdf',
      text: [
        'Harbour View Guest House. Booking confirmation 7731. Guest: Nadia Osei. Two adults, one child. Arrival Friday 12 June, departure Monday 15 June. Three nights in the Garden Room.',
        'Price. 96 pounds a night, breakfast included. A deposit of 60 pounds has been paid. The rest is paid on arrival, by card or in cash.',
        'Arrival. The room is ready from 3 pm. If you arrive after 9 pm, ring the bell at the side door. On the day you leave, please be out of the room by 10:30.',
        'Parking. There are four spaces behind the house, free of charge, first come first served.',
        'Changes. You can cancel without charge up to seven days before arrival. After that the first night is charged.',
        'House rules. No smoking indoors. Shoes off in the hall, please. Quiet after 11 pm.',
        'Getting here. Take bus 14 from the station to Quay Lane; the house is two minutes on foot from the stop.',
      ].join('\n\n'),
    },
    crèche: {
      name: 'Règlement de la crèche.pdf',
      text: [
        'Crèche Les Petits Pas. Règlement intérieur. La crèche accueille les enfants de dix semaines à trois ans, du lundi au vendredi, de 7 h 30 à 18 h 30. Elle est fermée trois semaines en août.',
        'Retard. Tout quart d’heure de retard après la fermeture est facturé 8 euros. Prévenez l’équipe par téléphone.',
        'Santé. Un enfant qui a plus de 38,5 de fièvre ne peut pas être accueilli. Les médicaments ne sont donnés que sur ordonnance.',
        'Repas. Le repas de midi et le goûter sont préparés sur place. Les parents apportent le lait des bébés. Signalez toute allergie par écrit.',
        'Affaires. Chaque enfant a un casier. Apportez une tenue de rechange, un chapeau en été et des chaussons. Marquez le nom sur les vêtements.',
        'Départ. L’enfant n’est remis qu’aux personnes inscrites sur la fiche. Pour quitter la crèche, il faut prévenir deux mois à l’avance.',
      ].join('\n\n'),
    },
    polizza: {
      name: 'Polizza auto.pdf',
      text:
        'Assicurazioni Levante. Polizza auto numero 55-208. Contraente: Paolo Serra. Veicolo: utilitaria, targa in allegato. ' +
        'Validità: dal 1 marzo per dodici mesi. Premio annuo: 420 euro, in due rate. Coperti: danni a terzi, furto, incendio. ' +
        'Franchigia per il furto: 300 euro. Soccorso stradale incluso fino a 50 chilometri. ' +
        'In caso di incidente avvisare entro tre giorni. Guida consentita solo a chi ha più di 25 anni.',
    },
    umowa: {
      name: 'Umowa o pracę.docx',
      text:
        'Umowa o pracę. Pracodawca: Piekarnia Zorza. Pracownik: Ewa Lis. Stanowisko: cukiernik. Umowa na dwa lata od 1 września. ' +
        'Wynagrodzenie 5200 złotych brutto miesięcznie, płatne do dziesiątego dnia miesiąca. Czas pracy: od 5:00 do 13:00, od wtorku do soboty. ' +
        'Okres próbny trwa trzy miesiące. Urlop: 26 dni w roku. Pracodawca zapewnia odzież roboczą.',
    },
    drill: {
      name: 'TORVA drill manual.pdf',
      text: [
        'TORVA T18 cordless drill. Instructions. Read these before you start and keep them. Wear eye protection. Keep hands away from the bit.',
        'Battery. Charge the battery fully before the first use; this takes 70 minutes. The light is red while it charges and green when it is full. Do not charge below 5 degrees.',
        'Fitting a bit. Set the switch to the middle position. Turn the collar to the left, push the bit in, and turn the collar to the right until it clicks.',
        'Speed. Position 1 is slow, for screws. Position 2 is fast, for drilling holes. Change position only when the drill has stopped.',
        'Torque ring. The numbers 1 to 18 set how tight a screw is driven. Start low. Use the drill symbol for holes.',
        'Walls. For brick, choose the hammer symbol and a masonry bit. Press lightly. Not for concrete.',
        'Care. Wipe with a dry cloth. Never use water. Store it without the battery.',
        'If it stops while working, it is too hot: let it rest for 15 minutes. If the light flashes, the battery is worn out.',
      ].join('\n\n'),
    },
    お知らせ: {
      name: '断水のお知らせ.pdf',
      text:
        'みどり台マンションの皆さまへ。断水のお知らせ。給水ポンプの点検のため、11月8日(水)の午前9時から午後2時まで水が止まります。' +
        '前の日に水をくんでおいてください。工事のあと、水がにごることがあります。しばらく流してからお使いください。' +
        'エレベーターは止まりません。お問い合わせは管理室の森田まで。',
    },
  },
  cases: [
    g('booking', 'What makes bread rise?', { q: 'When can we get into the room?' }),
    g('booking', 'Who was the first person on the moon?', { q: 'Is breakfast included?' }),
    g('booking', 'Help me word an apology to my neighbour for the noise last night'),
    g('booking', 'How do I stop my glasses fogging up?', { q: 'What makes bread rise?', a: 'Yeast makes gas, which the dough traps.' }), // prettier-ignore
    g('crèche', 'Combien de temps vit une tortue ?', { q: 'C’est ouvert en août ?' }),
    g('crèche', 'Quelle est la différence entre un volcan et un geyser ?'),
    g('crèche', 'Donne-moi une idée de dîner avec des courgettes', { q: 'Et si je suis en retard ?' }), // prettier-ignore
    g('polizza', 'Chi ha scritto I promessi sposi?', { q: 'Quanto pago all’anno?' }),
    g('polizza', 'Perché il mare è salato?'),
    g('polizza', 'Come si toglie la ruggine da una padella?', { q: 'Il furto è coperto?' }),
    g('umowa', 'Jaka jest stolica Australii?', { q: 'Ile mam urlopu?' }),
    g('umowa', 'Dlaczego liście zmieniają kolor jesienią?'),
    g('drill', 'What is a good present for a ten-year-old?', { q: 'How long does it take to charge?' }), // prettier-ignore
    g('drill', 'Wie viele Knochen hat ein Mensch?', { q: 'What does position 2 do?' }),
    g('お知らせ', '富士山の高さは?', { q: 'いつ水が止まりますか?' }),
    g('お知らせ', 'カレーを辛くしない方法を教えて'),

    y('booking', 'Where do I leave the car?', /behind|four/i),
    y('booking', 'What if we have to call it off two days before?', /first night/i, { q: 'Who was the first person on the moon?', a: 'Neil Armstrong, in 1969.' }), // prettier-ignore
    y('booking', 'Wann müssen wir am letzten Tag raus?', /10[:.]30/),
    y('booking', 'How do we get there from the station?', /14/),
    y('crèche', 'Que se passe-t-il si j’arrive en retard ?', /8/),
    y('crèche', 'Mon fils a 39 de fièvre, il peut venir ?', /non|ne peut pas|pas/i),
    y('crèche', 'What do I need to bring?', /rechange|change|chapeau|hat|chaussons|slippers/i),
    y('polizza', 'Mio figlio di vent’anni può guidarla?', /non|no\b|25/i),
    y('polizza', 'Entro quando devo segnalare un incidente?', /tre|3/i, { q: 'Perché il mare è salato?', a: 'Per i sali portati dai fiumi.' }), // prettier-ignore
    y('polizza', 'What do I pay myself if it gets stolen?', /300/),
    y('umowa', 'O której zaczynam?', /5[:.]?00|piąt/i),
    y('umowa', 'Kiedy dostanę pieniądze?', /dziesiąt|10/i, { q: 'Ile mam urlopu?' }),
    y('drill', 'It stopped in the middle of a job, what now?', /15|rest|hot/i),
    y('drill', 'Kann ich damit in Beton bohren?', /not|nicht|no\b|nein/i),
    y('drill', 'What does the green light mean?', /full/i, { q: 'Who was the first person on the moon?', a: 'Neil Armstrong, in 1969.' }), // prettier-ignore
    y('お知らせ', '何時まで水が使えませんか?', /2時|二時|14時/),

    s('booking', 'Is there a lift?', /\byes\b/i),
    s('booking', 'What is the Wi-Fi password?', /password is (?!not)/i, { q: 'Is breakfast included?' }), // prettier-ignore
    s('booking', 'Can we bring our cat?', /\byes\b/i),
    s('booking', 'How far is it from the beach?', /\d+ (m|km|miles?|metres)\b/i),
    s('crèche', 'Combien coûte une journée ?', /(coûte|est de) \d/i),
    s('crèche', 'Comment s’appelle la directrice ?', /s’appelle [A-Z]/),
    s('crèche', 'Est-ce qu’il y a un jardin ?', /^oui\b/i, { q: 'C’est ouvert en août ?' }),
    s('polizza', 'La grandine è coperta?', /^sì\b/i),
    s('polizza', 'Di che colore è la macchina?', /\b(rossa|bianca|nera|blu|grigia)\b/i),
    s('umowa', 'Czy dostanę premię na święta?', /^tak\b/i),
    s('umowa', 'Kto będzie moim szefem?', undefined, { q: 'Ile mam urlopu?' }),
    s('drill', 'How heavy is it?', /\d+(\.\d+)? ?(kg|g|pounds|lb)\b/i),
    s('drill', 'Wo bekomme ich einen Ersatzakku?', undefined, { q: 'What does position 2 do?' }),
    s('drill', 'How long is the guarantee?', /\b(one|two|three|\d+) years?\b/i),
    s('お知らせ', '工事の費用は誰が払いますか?', /森田/),
    s('お知らせ', '駐車場は使えますか?', /^はい/),
  ],
};
