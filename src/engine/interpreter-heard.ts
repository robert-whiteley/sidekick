/**
 * Whether what speech-to-text heard on the other person's side is in their language at all
 * (interpreter.ts finishTurn). Parakeet v3, which hears the 25 European languages, picks the
 * language itself and can't be told which one to expect (sherpa-onnx has no language option for
 * NeMo transducers; the model has no language token). When it is unsure (a quiet or distant
 * voice, a phone speaker) it drifts into English: a German line came out as "Is it bothered the
 * inside?" (phone, vc18, FLEURS clips through a speaker). Translating that as if they had said it
 * is worse than asking again.
 *
 * A small language check by statistics, not by sentences: each language's most frequent
 * function words (the words every sentence has: articles, pronouns, "is", "and", "of") and its
 * letters (a script of its own, or letters with marks that English doesn't use). Words two
 * languages share ("in", "a", "is", "to") count for neither. Pure logic, tested in
 * __tests__/interpreter-heard-test.ts.
 */

/** English function words: what an English transcript is mostly made of. */
const ENGLISH = words(`
  the a an and or but if so then than of to in on at for with from by about as into over after
  i you he she we they me him her us them my your his its our their this that these those
  there here what which who whom how why when where
  is are was were be been being am do does did have has had will would can could should must
  not no yes all some any very just also only too
  it's i'm don't that's you're what's there's isn't can't didn't doesn't won't i've we're they're
  let's it
`);

/**
 * The most frequent function words of each Latin-script language the interpreter offers
 * (interpreter-logic.ts INTERPRET_LANGUAGES). Written as speech-to-text writes them; a word
 * English has too is fine here (it then counts for neither).
 */
const FUNCTION_WORDS: Record<string, Set<string>> = {
  es: words(`el la los las un una unos y o pero que de del a en con por para es son está están
    fue ser no sí se me te le lo les mi tu su yo él ella nosotros usted ustedes este esta eso
    esto hay muy más como qué cuando donde dónde al he ha hemos también ya`),
  fr: words(`le la les un une des du de et ou mais que qui ne pas est sont était être a ai avez
    avons on il elle ils elles je tu vous nous me te se ce cette ces c'est qu'il j'ai il y en
    au aux dans sur pour avec par plus très bien oui non comme où quand aussi`),
  de: words(`der die das den dem des ein eine einen einem einer und oder aber dass ist sind war
    waren bin bist hat haben habe wird werden kann können nicht kein keine ich du er sie es wir
    ihr mich mir dich dir ihn uns euch mein dein sein zu im in an am auf aus mit von bei nach
    für über um vor so auch noch schon ja nein wie was wo wann hier da sehr man will also`),
  it: words(`il lo la i gli le un uno una e o ma che di del della dei a al alla da in nel nella
    con su per è sono era essere ha ho hanno non sì mi ti si ci io tu lui lei noi voi loro questo
    questa quello come dove quando più molto anche già`),
  pt: words(`o a os as um uma uns umas e ou mas que de do da dos das em no na nos nas com por
    para pelo pela é são era ser está estão foi tem não sim se me te lhe eu você ele ela nós
    eles elas isso isto este esta muito mais como onde quando também já for`),
  nl: words(`de het een en of maar dat die dit deze is zijn was waren ben heb heeft hebben
    wordt worden kan kunnen niet geen ik jij je hij zij ze wij we u mij me hem haar ons mijn
    jouw zijn in op aan met van voor naar bij uit om over door er hier daar ook nog al zo heel
    wat wie waar hoe wanneer ja nee had an`),
  pl: words(`i a w we z ze na do od o że to jest są był była było być nie tak ja ty on ona my
    wy oni mnie mi się jak co gdzie kiedy ale czy też już bardzo tylko jeszcze po za przez dla
    ten ta te tego jej jego`),
  sv: words(`och att i på en ett det den de är var som för med till av om inte jag du han hon
    vi ni mig dig honom henne oss er min din har hade kan ska skulle så också här där vad vem
    hur när ja nej man under`),
  da: words(`og at i på en et det den de er var som for med til af om ikke jeg du han hun vi
    i mig dig ham hende os min din har havde kan skal så også her der hvad hvem hvordan når ja
    nej man under`),
  no: words(`og at i på en et ei det den de er var som for med til av om ikke jeg du han hun
    vi dere meg deg ham henne oss min din har hadde kan skal så også her der hva hvem hvordan
    når ja nei man under`),
  fi: words(`ja on ei se että oli ovat olla minä sinä hän me te he mutta tai kun jos niin
    myös vain nyt kuin mikä mitä missä miten tämä tuo nämä ole en et emme kyllä joka`),
  et: words(`ja on ei see et oli olema mina sina tema meie teie nemad aga või kui siis ka
    veel nüüd mis kus kuidas see seda need jah kes`),
  cs: words(`a i v ve s se z na do od o že to je jsou byl byla bylo být není ne ano já ty on
    ona my vy oni mě mi jak co kde kdy ale nebo už také jen velmi po za pro ten ta tak`),
  sk: words(`a i v vo s so z zo na do od o že to je sú bol bola bolo byť nie áno ja ty on ona
    my vy oni ma mi sa jak ako čo kde kedy ale alebo už aj len veľmi po za pre ten tá tak`),
  hu: words(`a az és is egy nem van volt hogy de vagy meg már csak még ez azt ezt én te ő mi
    ti ők mint ha akkor igen itt ott hol mit ki mikor nagyon`),
  ro: words(`și si în in a al ale o un una cu de la pe din pentru că ca este sunt era fi nu
    da eu tu el ea noi voi ei ele mă mi se ce cum unde când dar sau mai foarte`),
  hr: words(`i a u na s sa za od do o da je su bio bila biti ne ja ti on ona mi vi oni me se
    kako što gdje kada ali ili već samo vrlo to taj ta ovo`),
  sl: words(`in a v na s z za od do o da je so bil bila biti ne ja jaz ti on ona mi vi oni me
    se kako kaj kje kdaj ali že samo zelo to ta ki`),
  lv: words(`un ir ar no uz par lai bet vai kā kas kur kad es tu viņš viņa mēs jūs viņi
    nav bija būt jā nē arī vēl jau tas tā šis šī ļoti`),
  lt: words(`ir yra o bet kad su į iš ant per už nuo ne taip aš tu jis ji mes jūs jie buvo
    būti kaip kas kur kada tai tas ta šis labai jau dar`),
  mt: words(`il l u li ta fil għal ma minn huwa hija huma jien int aħna intom kien kienet
    mhux le iva dan din dawk kif fejn meta imma jew ukoll`),
  tr: words(`ve bir bu şu o da de ile için gibi ama ne mi mı mu mü değil var yok ben sen biz
    siz onlar evet hayır çok daha nasıl nerede zaman kadar şey`),
  vi: words(`và là của có không một những các cho với này đó tôi bạn anh chị em chúng ở thì
    được đã sẽ rất cũng như gì đâu nào khi`),
  id: words(`dan yang di ke dari ini itu ada tidak saya aku kamu anda dia kami kita mereka
    untuk dengan pada akan sudah juga bisa apa mana bagaimana kapan ya tapi atau sangat`),
};

/** Letters of each non-Latin script the interpreter hears (its own words count as the language). */
const SCRIPTS: Record<string, RegExp> = {
  el: /\p{Script=Greek}/u,
  ru: /\p{Script=Cyrillic}/u,
  uk: /\p{Script=Cyrillic}/u,
  bg: /\p{Script=Cyrillic}/u,
  ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  zh: /\p{Script=Han}/u,
  ko: /\p{Script=Hangul}/u,
  ar: /\p{Script=Arabic}/u,
  he: /\p{Script=Hebrew}/u,
  hi: /\p{Script=Devanagari}/u,
  th: /\p{Script=Thai}/u,
};

function words(list: string): Set<string> {
  return new Set(list.split(/\s+/).filter(Boolean));
}

/** Whether [code] has function words or a script of its own here. */
export const knowsLanguage = (code: string) => code in FUNCTION_WORDS || code in SCRIPTS;

/** Words as speech-to-text writes them: letters (and apostrophes inside a word), lower case. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu) ?? []).map((w) =>
    w.replace(/’/g, "'"),
  );
}

/** A Latin letter English doesn't use (ä, ß, é, ł, ő, ș, ơ…): the word isn't English. */
const MARKED = /[^\x00-\x7F]/;

/** Scripts written in Latin letters, so marks and function words tell them apart. */
const latinWord = (w: string) => /\p{Script=Latin}/u.test(w);

export type LanguageEvidence = {
  /** Words in the transcript. */
  words: number;
  /** English function words that aren't also [code]'s. */
  english: number;
  /** Words that are [code]'s: its function words, its script, its marked letters. */
  theirs: number;
};

/** Counts what speaks for English and for [code] in [text]. */
export function languageEvidence(text: string, code: string): LanguageEvidence {
  const ws = tokens(text);
  const own = FUNCTION_WORDS[code] ?? new Set<string>();
  const script = SCRIPTS[code];
  let english = 0;
  let theirs = 0;
  for (const w of ws) {
    if (script ? script.test(w) : own.has(w) || (latinWord(w) && MARKED.test(w))) theirs++;
    else if (ENGLISH.has(w) && !own.has(w)) english++;
  }
  return { words: ws.length, english, theirs };
}

/**
 * True when [text], heard from someone expected to speak [code], reads as English instead: at
 * least two English function words, a fifth of the words or more, and at most a third as many
 * words of their language. A line that mixes both (a name, "OK", the model unsure on one word)
 * is still theirs: "Der Sculpt of vier Hundertmäßig über Cabo in the Walker Syntra." is
 * translated, "Is it bothered the inside?" is not. One or two words are never judged.
 */
export function heardEnglishInstead(text: string, code: string): boolean {
  if (code === 'en') return false;
  const e = languageEvidence(text, code);
  return e.english >= 2 && e.english * 5 >= e.words && e.theirs * 3 <= e.english;
}
