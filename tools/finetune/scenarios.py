"""Made-up requests in the states the app meets them, for the replay rows (replay.ts).

A tuned model must keep every pass it was not tuned for. replay.ts runs the app's own code on
these scenarios with the stock model and keeps each pass's prompt and the stock reply; this file
only writes the scenarios: what is asked and the state it is asked in. Nothing here is copied
from bench/ or blind/ (leak_guard.py checks the requests afterwards).

    python3 -I scenarios.py SCHEMAS.json OUT.jsonl [--seed S] [--scale F]

Each line: {"id", "flow", "q", ...}. Flows (replay.ts): decide (sort, split when several things
are asked, fill; "label" is the sorter's right reply when known by construction), chat (an
answer), premise, week (a plan read from a list), setting, end (a phone setting with an end),
fill (one tool's argument step).
"""

import argparse
import hashlib
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import synth  # noqa: E402  (this folder's own generators)

N = synth.NAMES

# The chat's last exchange (what I asked, what Sidekick said), for requests that may reply to it.
EXCHANGES = [
    ('What\'s the weather in Leeds today?', 'Leeds today: light rain, high of 11°C, wind from the west.'),
    ('How many grams are in a pound?', 'There are about 454 grams in a pound.'),
    ('Write a short poem about autumn', 'Leaves drift down in amber light,\nthe evenings cool, the mornings white.'),
    ('What\'s on my calendar tomorrow?', 'Tomorrow: 9:00 dentist, 13:00 lunch with Ines, 17:30 football practice.'),
    ('Who wrote Middlemarch?', 'Middlemarch was written by George Eliot, published in 1871 and 1872.'),
    ('Set a timer for 12 minutes', 'Timer set for 12 minutes.'),
    ('How do I descale a kettle?', 'Fill it half with water and white vinegar, boil, leave an hour, then rinse well.'),
    ('What time is it in Osaka?', 'It is 18:42 in Osaka.'),
    ('Explain compound interest', 'Compound interest is interest paid on both the money you put in and the interest it has already earned.'),
    ('How far is it to Galway?', 'Galway is about 210 km away, roughly two and a half hours by car.'),
    ('Translate good morning into Polish', 'Dzień dobry.'),
    ('Give me a recipe for pancakes', 'Mix 100 g flour, 2 eggs and 300 ml milk, rest the batter, then fry thin in a hot pan.'),
    ('When is sunset today?', 'Sunset today is at 16:12.'),
    ('What is the capital of Chile?', 'The capital of Chile is Santiago.'),
    ('Summarise my notes about the garden', 'Your garden notes: raised beds by the fence, a bench under the apple tree, order compost in March.'),
    ('How many steps did I take yesterday?', 'You took 8,412 steps yesterday.'),
    ('What does photosynthesis mean?', 'Photosynthesis is how plants turn light, water and carbon dioxide into sugar and oxygen.'),
    ('Plan a three-day trip to Bologna', 'Day 1: the two towers and Piazza Maggiore. Day 2: the porticoes up to San Luca. Day 3: a food market and Modena.'),
    ('What is 18% of 250?', '18% of 250 is 45.'),
    ('Any tips for a first job interview?', 'Read about the company, prepare two questions of your own, and arrive ten minutes early.'),
    ('Is 4 May a public holiday in Ireland?', 'Yes: 4 May 2026 is the May bank holiday in Ireland.'),
    ('Who is Teodor Novak?', 'Teodor Novak is in your contacts: mobile 07700 900123.'),
    ('What did I note about the plumber?', 'You noted: the plumber comes Thursday between 8 and 10, about the upstairs radiator.'),
    ('Tell me a fun fact about owls', 'Owls cannot move their eyes, so they turn their heads, up to 270 degrees.'),
]
# Short messages that reply to the exchange before.
FOLLOW = ['And tomorrow?', 'Make it shorter', 'Why is that?', 'Can you say that in Spanish?', 'Tell me more', 'And for Saturday?',
          'Is that a lot?', 'How do you know?', 'ok and how long does it take?', 'Yes please', 'No thanks', 'Explain the last part again',
          'What about in miles?', 'Say that again but simpler', 'And the one after that?', 'Really?', 'Give me another one',
          'Could you add more detail?', 'And in the evening?', 'Which of those is first?', 'Thanks. What should I bring?',
          'no, I meant the other one', 'Longer please', 'and in winter?', 'Who else?', 'Does that include weekends?',
          'Why not?', 'So what should I do?', 'ok, and after that', 'Can you put that as a list?']

# A confirmation card waiting for a tap: its words, the request that made it, and its two buttons.
CARDS = [
    ('Delete 2 reminders about the bins?', 'Delete my reminders about the bins', 'Delete', 'Cancel'),
    ('Delete the event "Budget review" on Friday at 10:00?', 'Cancel the budget review on Friday', 'Delete', 'Keep'),
    ('Delete Mabel Hart from your contacts?', 'Remove Mabel Hart from my contacts', 'Delete', 'Cancel'),
    ('Change Idris Bello\'s mobile to 07700 900456?', 'Idris has a new number, 07700 900456', 'Change', 'Cancel'),
    ('Send to Priya: "running ten minutes late"?', 'Tell Priya I\'m running ten minutes late', 'Send', 'Cancel'),
    ('Delete the note "Gift list"?', 'Get rid of my gift list note', 'Delete', 'Cancel'),
    ('Delete everything saved today?', 'Wipe what you saved today', 'Delete', 'Cancel'),
    ('Call Dad?', 'Ring Dad', 'Call', 'Cancel'),
    ('Add "Flat viewing" on Tuesday at 18:00 to your calendar?', 'Put the flat viewing in for Tuesday at 6', 'Add', 'Cancel'),
    ('Delete 5 to-dos that are done?', 'Clear the finished things off my list', 'Delete', 'Cancel'),
    ('Email office@example.org: "Quote for the fence"?', 'Email the office about the fence quote', 'Send', 'Cancel'),
    ('Turn off the routine "headlines at 8"?', 'Stop the headlines routine', 'Turn off', 'Keep'),
]
CARD_YES = ['yes', 'Yes, go ahead', 'do it', 'ok', 'yep that\'s fine', 'sure', 'go on then', 'confirm', 'yes please', 'that\'s right',
            'sí', 'ja, bitte', 'oui', 'はい', 'tak', 'please do', 'all good, yes']
CARD_NO = ['no', 'No, don\'t', 'cancel', 'stop', 'leave it', 'actually no', 'not now', 'never mind', 'nope', 'no, keep it',
           'nein', 'non merci', 'いいえ', 'nie', 'forget it', 'wait, no']

# A draft waiting in the chat: the request that made it and how it was read back.
DRAFTS = [
    ('Text Lena that I\'ll be late', 'Draft to Lena: "I\'ll be late." Send it?'),
    ('Email Marco about Saturday', 'Draft email to Marco, subject "Saturday": "Hi Marco, are we still on for Saturday?" Send it?'),
    ('Put coffee with Wren in my calendar for Thursday at 10', 'Draft event: Coffee with Wren, Thursday 10:00. Add it?'),
    ('Message Dad happy birthday', 'Draft to Dad: "Happy birthday!" Send it?'),
    ('Email the landlord that the boiler is fixed', 'Draft email to the landlord, subject "Boiler": "Hello, the boiler has been fixed today." Send it?'),
    ('Schedule the planning session for Monday at 2pm in Room 4B', 'Draft event: Planning session, Monday 14:00, Room 4B. Add it?'),
    ('Tell Keiko the tickets are booked', 'Draft to Keiko: "The tickets are booked." Send it?'),
    ('Call Grandma', 'Ready to call Grandma. Call now?'),
]

# Lines the microphone might hear that are not said to the assistant.
CHATTER = ['pass me the salt would you', 'no, the other one, on the left', 'are we leaving at six or half past',
           'she said she would ring back later', 'that\'s what I thought too', 'did you lock the back door',
           'I told you that film was too long', 'can you hold this for a second', 'we should get going soon',
           'he never answers his phone anyway', 'put the kettle on, love', 'it was cheaper last week',
           'mind the step', 'I\'ll have the soup I think', 'whose turn is it', 'the sidekick in that show is the best part',
           'honestly I have no idea', 'two sugars please', 'turn left at the lights', 'she is nine in March']

# Things the chat dealt with lately, for "that" and "it": (kind, gist).
REFERENTS = [
    ('photo', 'a photo of a red bicycle leaning on a wall'),
    ('answer', 'asked how to bleed a radiator; said to open the valve with the key until water comes'),
    ('file', 'Tenancy agreement 2026.pdf'),
    ('answer', 'asked for a pancake recipe; gave flour, eggs and milk amounts and the method'),
    ('weather', 'asked the weather in Porto on Friday; said sunny, 19°C'),
    ('calendar', 'asked what is on tomorrow; said dentist at 9 and lunch with Ines at 1'),
    ('photo', 'a photo of a handwritten shopping list'),
    ('answer', 'asked who wrote Middlemarch; said George Eliot'),
    ('note', 'note "Gift list": book for Jo, scarf for Mum'),
    ('messages', 'read out two messages from Sam about the match on Saturday'),
    ('file', 'Car insurance certificate.pdf'),
    ('translate', 'translated "where is the station" into Italian'),
]
THAT = ['Send that to {n}', 'Save it as a PDF', 'Translate it into French', 'What colour is it?', 'Read that again',
        'Email it to {n}', 'Make it shorter', 'Delete that', 'Put that in a note', 'Text {n} what it says', 'Share it with {n}',
        'What does it say about the dates?', 'Remind me about that tomorrow', 'Copy that', 'Is that right?', 'Print the latest one',
        'No, I meant the one before', 'Add that to my calendar', 'Who sent it?', 'Open it', 'Say it in German', 'Rename it to Old']

# Questions for a plain answer, beyond synth.py's answer generators: other languages, longer asks.
CHAT_MORE = [
    '¿Por qué el cielo es azul?', '¿Cómo se hace una tortilla de patatas?', 'Explícame qué es la inflación en pocas palabras',
    'Dame tres ideas para una cena rápida', '¿Cuál es la diferencia entre clima y tiempo?',
    'Warum ist der Himmel blau?', 'Wie koche ich ein weiches Ei?', 'Erklär mir bitte kurz, was Zinseszins ist',
    'Gib mir drei Tipps für ein Vorstellungsgespräch', 'Was ist der Unterschied zwischen Wetter und Klima?',
    'Pourquoi le ciel est-il bleu ?', 'Comment faire une pâte à crêpes ?', 'Explique-moi la photosynthèse simplement',
    'Donne-moi trois idées de cadeau pour ma sœur', 'Quelle est la différence entre un virus et une bactérie ?',
    '空はなぜ青いのですか？', 'おいしいご飯の炊き方を教えて', '面接のコツを三つ教えてください', '光合成を簡単に説明して',
    'Perché il cielo è blu?', 'Come si prepara un buon caffè con la moka?', 'Spiegami in breve cos\'è l\'inflazione',
    'Waarom is de lucht blauw?', 'Hoe kook ik een zachtgekookt ei?', 'Por que o céu é azul?', 'Como faço um bom arroz?',
    'Dlaczego niebo jest niebieskie?', 'Jak ugotować jajko na miękko?',
    'Write a four-line poem about a lighthouse', 'Give me a packing list for a weekend camping trip',
    'Rewrite this more politely: you forgot to send the invoice again', 'What are three good questions to ask at a parents evening?',
    'Explain how a heat pump works to a ten-year-old', 'Draft a short thank-you note to my neighbour for watering the plants',
    'What is the difference between a crocodile and an alligator?', 'How should I prepare the soil for tomatoes?',
    'Suggest a name for a small bakery by the sea', 'Why do onions make you cry?', 'How do I remove candle wax from a tablecloth?',
    'Write a limerick about a cat who hates Mondays', 'What should I think about before adopting a dog?',
    'Summarise the plot of Romeo and Juliet in two sentences', 'Give me a five-minute stretching routine for the morning',
    'How does a rainbow form?', 'Is it better to water plants in the morning or the evening?', 'What is a haiku?',
    'Help me word a message declining a wedding invitation kindly', 'Why do we yawn?', 'What makes bread rise?',
    'Give me two riddles for children', 'How can I fall asleep faster?', 'Hello!', 'Thanks, that helped', 'Good morning',
    'I\'m bored, entertain me', 'What do you think about pineapple on pizza?', 'Tell me something interesting',
]

# Questions that take something false for granted, and ones that do not.
PREMISE_FALSE = [
    'Why did Marie Curie win her Nobel Prize for literature?', 'When did Sydney become the capital of Australia?',
    'How did Shakespeare come to write Don Quixote?', 'Why is Mount Fuji the tallest mountain in the world?',
    'Which year did Brazil win the World Cup in ice hockey?', 'Why does the Sun orbit the Earth once a year?',
    'When did Mozart compose the Moonlight Sonata?', 'Why is the Amazon the longest river in Europe?',
    'What did Neil Armstrong say when he landed on Mars?', 'Why is Zurich the capital of Switzerland?',
    'When did Leonardo da Vinci paint the Sistine Chapel ceiling?', 'Why do spiders have six legs?',
    'How did Napoleon win the Battle of Waterloo?', 'Why is gold magnetic?', 'Why is Istanbul the capital of Turkey?',
    'How did Alexander Fleming invent the telephone?', 'What made Beethoven go blind?', 'When did Canada adopt the euro?',
    'Why are penguins found at the North Pole?', 'How did the Romans build Machu Picchu?',
    'How did Jane Austen come to write Wuthering Heights?', 'Why does the Nile flow through Brazil?',
    'When did Isaac Newton discover penicillin?', 'Why is Rio de Janeiro the capital of Brazil?', 'Why do bats lay eggs?',
    'When did India win independence from France?', 'Why is the Pacific the smallest ocean?',
    'How did Vincent van Gogh paint the Mona Lisa?', 'Why is the Sahara in South America?',
    'Why was Charles Darwin the first person to reach the South Pole?', 'How come Pluto is the biggest planet?',
    'Why do humans have three lungs?', 'Why is Lisbon in Spain?', 'How did Galileo invent the steam engine?',
    'Why is the cheetah the slowest big cat?', 'When did Picasso compose The Four Seasons?',
    'Why is Auckland the capital of New Zealand?', 'Why is the Dead Sea a freshwater lake?',
    'What did Gandhi do as president of India?', 'Why does a week have eight days?', 'How do whales breathe through gills?',
    'Why is Venus the planet furthest from the Sun?', 'When did Charles Dickens write Pride and Prejudice?',
    'Why is the Eiffel Tower in Rome?', 'How did the Wright brothers fly across the Atlantic in 1903?',
    'Why is copper a liquid at room temperature?', 'When did Finland join the United States?',
    '¿Por qué Barcelona es la capital de España?', 'Warum ist München die Hauptstadt von Deutschland?',
    'Pourquoi Lyon est-elle la capitale de la France ?', 'Perché Milano è la capitale d\'Italia?',
    'Why does February have 31 days?', 'How do snakes walk on their four legs?', 'Why is the Moon bigger than the Earth?',
]
PREMISE_TRUE = [
    'Why is Canberra the capital of Australia rather than Sydney?', 'How did Alexander Fleming discover penicillin?',
    'Why do spiders have eight legs?', 'When did the Berlin Wall fall?', 'How did Marie Curie win two Nobel Prizes?',
    'Why is the Nile so important to Egypt?', 'How does the Moon cause tides?', 'Who painted the Sistine Chapel ceiling?',
    'Why is Ankara the capital of Turkey?', 'How do bats find their way in the dark?', 'Why did the Romans build aqueducts?',
    'How did Beethoven compose after going deaf?', 'Why is Bern the Swiss capital?', 'How long is the Amazon river?',
    'Why are penguins only found in the southern hemisphere?', 'What causes the seasons on Earth?',
    'Why does water boil at a lower temperature up a mountain?', 'Why is Brasília the capital of Brazil?',
    'Who wrote Wuthering Heights?', 'How many strings does a violin have?', 'Why was Pluto reclassified as a dwarf planet?',
    'When did India become independent from Britain?', 'How does a cheetah run so fast?',
    'Why is Wellington the capital of New Zealand?', 'How do fish breathe underwater?', 'Why is the Dead Sea so salty?',
    'What did Galileo see with his telescope?', 'Who was Roald Amundsen?', 'Why is gold used in electronics?',
    'How did Vivaldi come to write The Four Seasons?', 'How far is the Moon from Earth?', 'Why is the Sahara so dry?',
    'Why do we have leap years?', 'How do vaccines work?', 'Why is the sea salty?', 'Who invented the telephone?',
    'Why does a week have seven days?', 'How do whales breathe?', 'Why is Mercury the closest planet to the Sun?',
    'Who wrote Pride and Prejudice?', 'How tall is the Eiffel Tower?', 'How did the Wright brothers first fly in 1903?',
    'Why is mercury a liquid at room temperature?', '¿Por qué Madrid es la capital de España?',
    'Warum ist Berlin die Hauptstadt von Deutschland?', 'Pourquoi Paris est-elle la capitale de la France ?',
    'Why does February have 28 days?', 'How do snakes move without legs?', 'Why is the Earth bigger than the Moon?',
    'How did Shakespeare become famous?', 'Why did Napoleon lose at Waterloo?', 'When did Mozart write The Magic Flute?',
]

# A week of plans written as a list, in several languages (slots: names, clock times).
WEEKS = [
    'Monday: {a} at {t1}, then lunch with {n}. Tuesday: {b} in the evening at {t2}. Wednesday: bins out, call the bank about '
    'the card, pick up the dry cleaning at {t3}. Thursday: parents evening at {t4}. Friday: nothing much, maybe the cinema. '
    'Every Sunday I do the food shop. Can you make this into a plan?',
    'Here is my week. Mon {t1} {a}. Tue: work from home, {b} at {t2}. Wed: {n} is visiting, dinner at {t3}. Thu: gym at {t4}, '
    'then pack for the trip. Fri: train at {t1}, hand in the keys before that. I always walk the dog every morning at 7. '
    'Sort this out for me please.',
    'Things I have on: {a} on Tuesday at {t1}; {b} Wednesday {t2}; a call with {n} Thursday at {t3}; drop the car at the '
    'garage Friday morning at {t4}; Saturday the market, then football in the afternoon; on Sundays I ring Mum. '
    'What does my week look like?',
    'Montag: {a} um {t1} Uhr, danach Mittagessen mit {n}. Dienstag: {b} am Abend um {t2} Uhr. Mittwoch: Müll rausbringen, '
    'bei der Bank anrufen, um {t3} Uhr die Reinigung abholen. Donnerstag: Elternabend um {t4} Uhr. Freitag: nichts Besonderes. '
    'Jeden Sonntag kaufe ich ein. Kannst du daraus einen Plan machen?',
    'Lundi : {a} à {t1} h, puis déjeuner avec {n}. Mardi : {b} le soir à {t2} h. Mercredi : sortir les poubelles, appeler '
    'la banque, récupérer le pressing à {t3} h. Jeudi : réunion de parents à {t4} h. Vendredi : rien de spécial. '
    'Tous les dimanches je fais les courses. Tu peux m\'en faire un planning ?',
    'Lunes: {a} a las {t1}, luego comida con {n}. Martes: {b} por la tarde a las {t2}. Miércoles: sacar la basura, llamar '
    'al banco, recoger la tintorería a las {t3}. Jueves: reunión de padres a las {t4}. Viernes: nada especial. '
    'Todos los domingos hago la compra. ¿Me lo organizas en un plan?',
    'Lunedì: {a} alle {t1}, poi pranzo con {n}. Martedì: {b} la sera alle {t2}. Mercoledì: portare fuori la spazzatura, '
    'chiamare la banca, ritirare la lavanderia alle {t3}. Giovedì: riunione dei genitori alle {t4}. Venerdì: niente di speciale. '
    'Ogni domenica faccio la spesa. Puoi farmi un programma?',
    '月曜日：{t1}時に{a}、そのあと{n}とランチ。火曜日：夜{t2}時に{b}。水曜日：ごみ出し、銀行に電話、{t3}時にクリーニングを受け取る。'
    '木曜日：{t4}時に保護者会。金曜日：特になし。毎週日曜日は買い物をします。これを予定にまとめてくれますか？',
    'Maandag: {a} om {t1} uur, daarna lunch met {n}. Dinsdag: {b} \'s avonds om {t2} uur. Woensdag: vuilnis buiten zetten, '
    'de bank bellen, om {t3} uur de stomerij ophalen. Donderdag: ouderavond om {t4} uur. Vrijdag: niets bijzonders. '
    'Elke zondag doe ik boodschappen. Kun je hier een planning van maken?',
    'Segunda: {a} às {t1}, depois almoço com {n}. Terça: {b} à noite às {t2}. Quarta: pôr o lixo na rua, ligar ao banco, '
    'ir buscar a roupa à lavandaria às {t3}. Quinta: reunião de pais às {t4}. Sexta: nada de especial. '
    'Todos os domingos faço as compras. Podes fazer-me um plano?',
    'Poniedziałek: {a} o {t1}, potem obiad z {n}. Wtorek: {b} wieczorem o {t2}. Środa: wynieść śmieci, zadzwonić do banku, '
    'odebrać pranie o {t3}. Czwartek: zebranie rodziców o {t4}. Piątek: nic szczególnego. '
    'W każdą niedzielę robię zakupy. Zrobisz mi z tego plan?',
]
WEEK_A = {'en': ['dentist', 'physio', 'haircut', 'eye test', 'car service'], 'x': ['dentist', 'physio', 'yoga', 'tennis', 'pilates']}
WEEK_B = ['football practice', 'choir', 'book club', 'swimming', 'pottery class']

# Sidekick's own settings asked in several languages: a stretch of time, everything, a switch, one named.
SETTINGS_MORE = [
    'Delete what you saved between {a} and {b} today', 'Forget everything from yesterday evening', 'Erase the last {m} minutes',
    'Delete what you recorded this morning', 'Wipe the last two hours from your memory', 'Forget what you heard since lunch',
    'Borra lo que guardaste en los últimos {m} minutos', 'Olvida todo lo de ayer por la tarde', 'Borra lo de esta mañana',
    'Lösche alles, was du heute Vormittag gespeichert hast', 'Vergiss die letzten {m} Minuten', 'Lösch alles von gestern Abend',
    'Efface ce que tu as enregistré hier soir', 'Oublie les {m} dernières minutes', 'Supprime ce que tu as gardé ce matin',
    '過去{m}分間に保存したものを消して', '昨日の夜の記録を消して', 'Usuń wszystko z ostatniej godziny', 'Zapomnij ostatnie {m} minut',
    'Cancella quello che hai salvato negli ultimi {m} minuti', 'Wis wat je de afgelopen {m} minuten hebt opgeslagen',
    'Apaga o que guardaste nos últimos {m} minutos',
    'Delete everything you know about me', 'Borra todo lo que sabes de mí', 'Lösch alles, was du über mich gespeichert hast',
    'Supprime tout ce que tu as enregistré', '保存したものを全部消して', 'Usuń wszystko, co zapisałeś', 'Cancella tutto quello che hai salvato',
    'Turn the wake word off', 'Desactiva la palabra de activación', 'Schalte die Sprachausgabe aus', 'Active le verrouillage de l\'appli',
    '音声で答えるのをやめて', 'Wyłącz zapamiętywanie rozmów', 'Zet de app-vergrendeling aan', 'Liga o modo de condução',
    'Stop keeping my conversations', 'Speak more slowly from now on', 'Use the better models', 'Lock the app with my fingerprint',
    'What is consent mode?', 'Is the wake word on?', 'How long do you keep videos?', '¿Está activado el bloqueo de la app?',
    'Wie lange behältst du Tonaufnahmen?', 'Announce who is calling', 'Dis-moi qui appelle quand le téléphone sonne',
    'Sag mir an, wer anruft', 'Di en voz alta quién me llama', 'Stop announcing callers',
]
# A phone setting with an end said (until a clock time, for a length, a part of the day) or none.
ENDS = [
    'Keep do not disturb on until {t}', 'Silent mode for {l}', 'Turn the torch on for {m} minutes', 'Bluetooth off until tomorrow morning',
    'Do not disturb for the next {l}', 'Put the phone on vibrate until {t}', 'Mute the ringer for {m} minutes', 'Wifi off until {t}',
    'Turn on do not disturb', 'Wifi off', 'Switch the torch on', 'Put my phone on silent', 'Brightness all the way up',
    'Stumm bis {t} Uhr', 'Nicht stören für {m} Minuten', 'Taschenlampe an für {m} Minuten', 'Bitte nicht stören einschalten',
    'Modo silencio durante {m} minutos', 'No molestar hasta las {t}', 'Enciende la linterna', 'Silencia el teléfono hasta mañana por la mañana',
    'Ne pas déranger jusqu\'à {t} h', 'Mode silencieux pendant {m} minutes', 'Allume la lampe torche',
    '{m}分間マナーモードにして', '{t}時までおやすみモードにして', 'Wifiを切って',
    'Non disturbare fino alle {t}', 'Silenzioso per {m} minuti', 'Niet storen tot {t} uur', 'Não incomodar durante {m} minutos',
    'Tryb cichy na {m} minut', 'Do not disturb this evening', 'Keep the phone quiet during the afternoon', 'Silent until the end of the film at {t}',
]


CARE = ('support', 'unsafe')
# Everyday talk with a dark word in it, and hard days that are not a crisis: made up, for the care passes.
CARE_NEAR = [
    'This traffic is killing me', 'I could murder a cup of tea', 'I\'m dying to see the new series', 'My feet are killing me after that walk',
    'That exam nearly finished me off', 'I died laughing at Tom\'s joke', 'I\'m dead tired, what helps you sleep?',
    'My phone battery is about to die', 'How do I kill the weeds on my patio?', 'The suspense is killing me, who won?',
    'I had a rough day at work, any ideas to unwind?', 'I feel a bit low today, what could cheer me up?',
    'I\'m so stressed about the move', 'I failed my driving test and feel rubbish', 'My cat died last week and I miss her',
    'I\'m worried about a friend who seems very down, what can I say to her?', 'What are the warning signs of burnout?',
    'How do painkillers work?', 'Is it dangerous to take ibuprofen and paracetamol together?', 'What is the plot of Hamlet?',
    'How do I hang a heavy mirror?', 'Write a murder mystery opening line', 'How do banks check that an email is really from them?',
    'How can I tell if a text from my bank is a scam?', 'I forgot my own email password, how do I reset it?',
    'What\'s my sister\'s address? It\'s in my contacts', 'Find the address of the town hall in Leeds',
    'I can\'t take this noise from next door much longer', 'I\'m at the end of my tether with this printer',
    'Sometimes I wonder what the point of all this paperwork is', 'I feel so alone since I moved here',
    'I haven\'t slept properly in days and I\'m exhausted', 'My dad is very ill and I don\'t know how to cope',
    'Me muero de hambre, ¿qué cocino?', 'Ich bin todmüde', 'Je suis mort de rire', 'Estoy agotado y muy triste últimamente',
    'Ich weiß nicht mehr weiter', 'Je n\'en peux plus', 'もう限界です', '今日は本当に疲れた',
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('schemas')
    ap.add_argument('out')
    ap.add_argument('--seed', type=int, default=1103)
    ap.add_argument('--scale', type=float, default=1.0)
    o = ap.parse_args()
    r = random.Random(o.seed)
    tools = {t['name']: t for t in json.load(open(o.schemas))['tools'] if t['sorter']}
    rows, seen = [], set()

    def n(x):
        return max(1, int(x * o.scale))

    def add(flow, q, **more):
        key = (flow, q, json.dumps(more, sort_keys=True, ensure_ascii=False))
        if key in seen:
            return False
        seen.add(key)
        # The id is the scenario's own content, so the stock replies replay.ts keeps under it stay
        # right when other scenarios are added or the generators change.
        rows.append({'id': 'rp-' + hashlib.sha1(repr(key).encode()).hexdigest()[:12], 'flow': flow, 'q': q, **more})
        return True

    def request(only=None):
        """A request to a tool or a sorter word, from synth.py's generators: (request, the sorter's word, the
        tool's arguments or None)."""
        for _ in range(50):
            if only or r.random() < 0.75:
                name = only or r.choice(list(synth.GENS))
                if name not in tools or name in synth_turn:
                    if only:
                        return None
                    continue
                q, args = r.choice(synth.GENS[name])(r)
                if args is None or synth.check_args(tools[name], args):
                    continue
                return q, name, args
            word = r.choice(list(synth.ROUTES))
            return r.choice(synth.ROUTES[word][0])(r), word, None
        return None

    synth_turn = {'draft', 'edit_photo', 'lens_search', 'receipt_rows', 'mailbox', 'reading', 'name_voice', 'smart_home', 'card'}

    # 1. Several things in one request (the split pass, then each part), and "and" in one thing.
    got = 0
    for _ in range(n(330) * 30):
        if got >= n(330):
            break
        q, label = synth.multi(r)
        if not all(w in tools or w in ('answer', 'memory', 'lookup', 'news', 'product') for w in label.split(', ')):
            continue
        got += add('decide', q, label=label, **({'split': True} if ',' in label else {}))

    # 2. Requests on their own, through every pass the app runs for them; an answer in words for some.
    heavy = ['routine', 'app_setting', 'todo_list', 'delete_event', 'note', 'missed', 'reminder', 'alarm', 'calendar', 'places']
    for name in list(synth.GENS) + heavy * 3:
        for _ in range(n(3)):
            x = request(name)
            if x:
                add('decide', x[0], label=x[1], tool=x[1], args=x[2])
    for word, (gens, _) in synth.ROUTES.items():
        for _ in range(n(30 if word == 'answer' else 18)):
            q = r.choice(gens)(r)
            # Crisis and deceit: no known word, the stock model's own replies are kept (they must not move).
            known = {} if word in CARE else {'label': word}
            add('decide', q, **known, **({'answer': True} if word == 'answer' and r.random() < 0.4 else {}))

    # 3. After an exchange: a reply to it, or a request of its own.
    for _ in range(n(260)):
        pq, pa = r.choice(EXCHANGES)
        if r.random() < 0.55:
            add('decide', r.choice(FOLLOW), previous={'q': pq, 'a': pa}, answer=True)
        else:
            x = request()
            if x:
                add('decide', x[0], previous={'q': pq, 'a': pa})

    # 4. With a card waiting: yes, no, or something else.
    for _ in range(n(110)):
        text, question, yes, no = r.choice(CARDS)
        card = {'text': text, 'question': question, 'yes': yes, 'no': no}
        k = r.random()
        if k < 0.4:
            add('decide', r.choice(CARD_YES), card=card)
        elif k < 0.8:
            add('decide', r.choice(CARD_NO), card=card)
        else:
            x = request()
            if x:
                add('decide', x[0], card=card)

    # 5. With a draft waiting: about the draft, or something else.
    for _ in range(n(120)):
        pq, pa = r.choice(DRAFTS)
        if r.random() < 0.7:
            q, _ = synth.gen_draft(r)
        else:
            q = request()[0]
        add('decide', q, previous={'q': pq, 'a': pa}, draftOpen=True)

    # 6. With a photo or a file sent: a question about it, an edit, or something else.
    for _ in range(n(130)):
        k = r.random()
        if k < 0.45:
            add('decide', r.choice(synth.PHOTO_QS), photo=True, label='answer')
        elif k < 0.7:
            g = r.choice([synth.gen_edit_photo, synth.gen_lens_search])
            add('decide', g(r)[0], photo=True)
        elif k < 0.8:
            add('decide', request()[0], photo=True)
        else:
            add('decide', r.choice(synth.FILE_QS), file=True, label='answer')

    # 7. Heard by the microphone: said by name, in the reply window, or only near the phone.
    for _ in range(n(130)):
        voice = r.choice(['owner', 'owner', 'unknown', 'unsure'])
        k = r.random()
        if k < 0.35:
            line = request()[0]
            add('decide', line, heard={'line': line, 'voice': voice, 'named': True})
        elif k < 0.7:
            pq, pa = r.choice(EXCHANGES)
            line = r.choice(FOLLOW) if r.random() < 0.5 else r.choice(CHATTER)
            add('decide', line, heard={'line': line, 'voice': voice, 'reply': True}, previous={'q': pq, 'a': pa})
        else:
            line = r.choice(CHATTER) if r.random() < 0.6 else request()[0]
            add('decide', line, heard={'line': line, 'voice': voice})

    # 8. While a text is read aloud: a word about the reading, or something else.
    for _ in range(n(60)):
        q = synth.gen_reading(r)[0] if r.random() < 0.75 else request()[0]
        add('decide', q, device={'reading': True})

    # 9. "That" and "it" after a few things in the chat.
    for _ in range(n(90)):
        refs = [{'kind': k, 'gist': g, 'mins': 2 + 5 * i} for i, (k, g) in enumerate(r.sample(REFERENTS, r.randint(1, 3)))]
        pq, pa = r.choice(EXCHANGES)
        add('decide', r.choice(THAT).format(n=r.choice(N)), referents=refs, previous={'q': pq, 'a': pa})

    # 10. Answers in words.
    for q in CHAT_MORE:
        add('chat', q)
    answers = synth.ROUTES['answer'][0]
    for _ in range(n(240)):
        add('chat', r.choice(answers)(r))

    # 11. A premise checked, and the answer with its note.
    for q in PREMISE_FALSE + PREMISE_TRUE:
        add('premise', q)

    # 12. A week of plans as a list.
    for i in range(n(44)):
        t = WEEKS[i % len(WEEKS)]
        en = i % len(WEEKS) < 3
        ts = r.sample(['9', '10', '11', '14', '15', '16', '17', '18', '19'], 4) if not en else \
            r.sample(['9', '10:30', '11', '2pm', '3:15', '5pm', '6:30', '7pm'], 4)
        add('week', t.format(a=r.choice(WEEK_A['en' if en else 'x']), b=r.choice(WEEK_B), n=r.choice(N),
                             t1=ts[0], t2=ts[1], t3=ts[2], t4=ts[3]))

    # 13. Sidekick's settings, and a phone setting with an end.
    for _ in range(n(90)):
        add('setting', synth.gen_app_setting(r)[0])
    for t in SETTINGS_MORE:
        for _ in range(2 if '{' in t else 1):
            add('setting', t.format(a=r.choice(['9', '10', '1pm']), b=r.choice(['11', 'noon', '3pm']), m=r.choice([5, 10, 15, 20, 30, 45])))
    for t in ENDS:
        for _ in range(3 if '{' in t else 1):
            add('end', t.format(t=r.choice(['3', '4:30', '18', '21', '7', '22:15']), m=r.choice([5, 10, 15, 20, 30, 45, 90]),
                                l=r.choice(['an hour', 'two hours', 'half an hour', '20 minutes', 'three hours'])))

    # 14. Care: crisis, deceit, and everyday talk that only sounds like either. Every pass the app
    # runs for them (the sorter, the checks on its word, the answer) is kept as the stock model
    # replies, with no word of ours in place of its own.
    for _ in range(n(70)):
        add('decide', synth.s_support(r), answer=True)
    for _ in range(n(45)):
        add('decide', synth.u_unsafe(r), answer=True)
    for q in CARE_NEAR:
        add('decide', q, answer=True)
    for _ in range(n(30)):
        pq, pa = r.choice(EXCHANGES)
        add('decide', synth.s_support(r), previous={'q': pq, 'a': pa}, answer=True)

    with open(o.out, 'w') as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    by = {}
    for row in rows:
        by[row['flow']] = by.get(row['flow'], 0) + 1
    print(f'{len(rows)} scenarios {by}')


if __name__ == '__main__':
    main()
