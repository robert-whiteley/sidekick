import type { NamingCase } from './naming';

/**
 * Held back: written before the fix, scored once on the final code (HELD_BACK=1). None is in a
 * prompt, a unit test or the seen set (naming.ts).
 */
export const NAMING_HELD: NamingCase[] = [
  ['place', 'en', 'I want to call this spot Otter Bend', /otter bend/i],
  ['place', 'en', "Let's call where I am now Nan's flat", /nan/i],
  ['place', 'en', 'From now on call this location the Pickle Shed', /pickle shed/i],
  ['place', 'fr', 'Appelle cet endroit la Cabane bleue', /cabane bleue/i],
  ['place', 'fr', 'Là où je suis, appelle ça Chez Odile', /odile/i],
  ['place', 'es', 'Llama a este sitio Casa Tortuga', /tortuga/i],
  ['place', 'es', 'El lugar donde estoy llámalo Taller Viejo', /taller viejo/i],
  ['place', 'it', 'Chiama questo posto Vecchio Mulino', /vecchio mulino/i],
  ['place', 'de', 'Nenn den Ort hier Dachsbau', /dachsbau/i],
  ['place', 'ja', 'この場所を「ひみつ基地」と呼んで', /ひみつ基地/],
  ['other', 'en', 'Please call me Captain from today'],
  ['other', 'en', 'We call our boat Marigold'],
  ['other', 'fr', 'Appelle-moi Gégé'],
  ['other', 'es', 'Llámame Pepa a partir de ahora'],
  ['other', 'it', 'Chiamami Titti'],
  ['other', 'pt', 'Pode me chamar de Bia'],
  ['call', 'en', 'Call Otis', /otis/i],
  ['call', 'en', 'Could you please call the Harbour Café for me', /harbour/i],
  ['call', 'en', 'Call my sister Odile on her mobile', /odile|sister/i],
  ['call', 'fr', 'Appelle le restaurant La Cabane', /cabane/i],
  ['call', 'fr', "Tu peux appeler Maxime s'il te plaît", /maxime/i],
  ['call', 'es', 'Llama a Casa Pepe para reservar', /casa pepe/i],
  ['call', 'es', 'Llama a mi vecina Tere', /tere|vecina/i],
  ['call', 'it', 'Chiama il Vecchio Mulino', /mulino/i],
  ['call', 'it', 'Chiama mio zio Ugo', /ugo|zio/i],
  ['call', 'de', 'Ruf bitte die Gärtnerei Dachs an', /dachs|gärtnerei/i],
  ['call', 'pt', 'Liga para a Bia', /bia/i],
  ['call', 'ja', '木村さんに電話をかけて', /木村/],
];
