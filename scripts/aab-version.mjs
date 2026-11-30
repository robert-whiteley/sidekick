#!/usr/bin/env node
// Prints an Android App Bundle's versionCode, read from its manifest (aapt2's protobuf XmlNode,
// base/manifest/AndroidManifest.xml). release.yml uploads it to Play under that number and rolls
// that number out; a local EAS build gets it from EAS's remote counter but does not report it.
//
//   node scripts/aab-version.mjs <app.aab>
import { Buffer } from 'node:buffer';
import fs from 'node:fs';

import { unzipSync } from 'fflate';

const file = process.argv[2];
if (!file) {
  console.error('usage: aab-version.mjs <app.aab>');
  process.exit(2);
}
const entry = 'base/manifest/AndroidManifest.xml';
const xml = unzipSync(fs.readFileSync(file), { filter: (f) => f.name === entry })[entry];
if (!xml) throw new Error(`${entry} not in ${file}`);

// Protobuf wire format: the fields of one message as [number, value] (length-delimited values as
// bytes, varints as numbers).
function fields(buf) {
  const out = [];
  let i = 0;
  const varint = () => {
    let v = 0,
      mul = 1,
      b;
    do {
      b = buf[i++];
      v += (b & 0x7f) * mul;
      mul *= 128;
    } while (b & 0x80);
    return v;
  };
  while (i < buf.length) {
    const key = varint();
    const no = Math.floor(key / 8);
    const type = key & 7;
    if (type === 0) out.push([no, varint()]);
    else if (type === 2) {
      const n = varint();
      out.push([no, buf.subarray(i, i + n)]);
      i += n;
    } else if (type === 5) i += 4;
    else if (type === 1) i += 8;
    else throw new Error(`unexpected wire type ${type}`);
  }
  return out;
}
const get = (msg, no) => msg.find(([n]) => n === no)?.[1];
const text = (b) => (b ? Buffer.from(b).toString('utf8') : '');

// XmlNode.element (1) → XmlElement.attribute (4) → XmlAttribute: name (2), value (3),
// compiled_item (6) → Item.prim (7) → Primitive.int_decimal_value (6).
const element = fields(get(fields(xml), 1));
for (const [no, attr] of element) {
  if (no !== 4) continue;
  const a = fields(attr);
  if (text(get(a, 2)) !== 'versionCode') continue;
  const value = text(get(a, 3));
  const item = get(a, 6);
  const prim = item && get(fields(item), 7);
  const code = /^\d+$/.test(value) ? value : prim && String(get(fields(prim), 6));
  if (!/^\d+$/.test(code ?? '')) throw new Error('versionCode not readable');
  console.log(code);
  process.exit(0);
}
throw new Error('no versionCode in the manifest');
