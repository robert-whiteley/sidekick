// @ts-nocheck
const UA = 'SidekickApp/1.0 (on-device assistant app)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(u, {
      headers: { 'User-Agent': UA, 'Api-User-Agent': UA, Accept: 'application/json' },
    }).catch(() => null);
    if (r && r.status === 429) {
      await sleep(5000 * (i + 1));
      continue;
    }
    if (!r || !r.ok) {
      console.log('  HTTP', r && r.status);
      return null;
    }
    await sleep(1500);
    return r.json();
  }
  return null;
}
const P = {
  en: [
    'Nurofen',
    'Panadol',
    'Nurofen Plus',
    'Nurofen Cold and Flu',
    'Nurofen Express',
    'Calpol',
    'Lemsip',
    'Benadryl',
    'Sudafed',
    'Anadin',
    'Anadin Extra',
    'Gaviscon',
    'Piriton',
    'Imodium',
    'Co-codamol',
    'Voltarol',
    'Rennie',
    'Tylenol',
    'Tylenol PM',
    'Advil',
    'Advil PM',
    'Aleve',
    'Motrin',
    'Excedrin',
    'Pepto-Bismol',
    'Claritin',
    'Zyrtec',
    'Mucinex',
    'NyQuil',
    'ibuprofen',
    'Zorvexil',
    'Marlotab',
    'warfarin',
    'Night Nurse',
    'Prozac',
    'Nutella',
    'Marmite',
    'Snickers',
    'Oreo',
    'banana',
  ],
  de: [
    'Dolormin',
    'Thomapyrin',
    'Aspirin Complex',
    'Aspirin',
    'Paracetamol',
    'Ben-u-ron',
    'Voltaren',
    'Grippostad',
    'Wick MediNait',
    'Buscopan',
    'Buscopan plus',
    'Iberogast',
    'ACC akut',
    'Novalgin',
    'Ibuflam',
  ],
  fr: [
    'Doliprane',
    'Efferalgan',
    'Dafalgan',
    'Spasfon',
    'Smecta',
    'Humex',
    'Fervex',
    'Advil',
    'Aspégic',
    'Dolirhume',
    'Lamaline',
  ],
  es: [
    'Gelocatil',
    'Frenadol',
    'Nolotil',
    'Termalgin',
    'Espidifen',
    'Almax',
    'Dalsy',
    'Couldina',
    'Bisolvon',
  ],
};
const v = (c) => c?.mainsnak?.datavalue?.value;
async function main() {
  for (const [lang, names] of Object.entries(P))
    for (const n of names) {
      const j = await get(
        `https://${lang}.wikipedia.org/w/api.php?` +
          new URLSearchParams({
            action: 'query',
            format: 'json',
            formatversion: '2',
            redirects: '1',
            titles: n,
            prop: 'extracts|pageprops',
            exintro: '1',
            explaintext: '1',
            ppprop: 'wikibase_item|disambiguation|wikibase-shortdesc',
          }),
      );
      const p = j?.query?.pages?.[0];
      const rd = (j?.query?.redirects ?? [])
        .map((r) => r.from + '>' + r.to + (r.tofragment ? '#' + r.tofragment : ''))
        .join(',');
      console.log(
        `\n## ${lang} ${n} | ${p?.missing ? 'MISSING' : p?.title} | rd ${rd || '-'} | ${JSON.stringify(p?.pageprops ?? {})}\n   ${(p?.extract ?? '').replace(/\s+/g, ' ').slice(0, 260)}`,
      );
      const s = await get(
        `https://www.wikidata.org/w/api.php?` +
          new URLSearchParams({
            action: 'wbsearchentities',
            search: n,
            language: lang,
            uselang: lang,
            format: 'json',
            limit: '6',
            type: 'item',
          }),
      );
      const hits = (s?.search ?? []).map((h) => ({
        id: h.id,
        l: h.label,
        d: h.description,
        m: h.match?.type + ':' + h.match?.text + ':' + h.match?.language,
      }));
      const ids = [
        ...new Set(
          [
            p?.pageprops?.wikibase_item,
            ...hits
              .filter((h) => h.m.split(':')[1].toLowerCase() === n.toLowerCase())
              .map((h) => h.id),
          ].filter(Boolean),
        ),
      ].slice(0, 7);
      let ent = {};
      if (ids.length) {
        const e = await get(
          `https://www.wikidata.org/w/api.php?` +
            new URLSearchParams({
              action: 'wbgetentities',
              ids: ids.join('|'),
              props: 'labels|claims|sitelinks',
              languages: 'en|' + lang,
              sitefilter: `enwiki|${lang}wiki`,
              format: 'json',
            }),
        );
        ent = e?.entities ?? {};
      }
      for (const id of ids) {
        const c = ent[id]?.claims ?? {};
        const f = (k) =>
          (c[k] ?? [])
            .map((x) => {
              const y = v(x);
              return y?.id ?? y;
            })
            .join('/');
        const h = hits.find((x) => x.id === id);
        console.log(
          `   ${id} ${ent[id]?.labels?.en?.value ?? ent[id]?.labels?.[lang]?.value} | ${h ? h.m + ' ' + (h.d ?? '') : ''} | P31=${f('P31')} P279=${f('P279').slice(0, 60)} P3781=${f('P3781')} P3780=${f('P3780').slice(0, 60)} ATC=${f('P267').slice(0, 40)} P2175=${(c.P2175 ?? []).length} links=${JSON.stringify(Object.fromEntries(Object.entries(ent[id]?.sitelinks ?? {}).map(([k, x]) => [k, x.title])))}`,
        );
      }
    }
  for (const q of ['Nurofen', 'Tylenol', 'Advil', 'Advil PM', 'Benadryl', 'Motrin', 'Sudafed']) {
    const j = await get(
      `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encodeURIComponent(q)}"&limit=12`,
    );
    console.log(
      `\nFDA ${q}: ` +
        (j?.results ?? [])
          .map(
            (r) =>
              `${r.openfda?.brand_name?.join('/')}=${r.openfda?.generic_name?.join('/').slice(0, 80)}`,
          )
          .join(' ; '),
    );
  }
}
void main();
