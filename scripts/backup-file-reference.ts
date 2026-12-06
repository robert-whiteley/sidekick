/**
 * The backup file format (BackupFile.kt, Backup.swift) written a third time with Node's crypto,
 * for tests only: it makes and opens the reference files that the Kotlin test and the app's own
 * check (src/backup/self-check.ts) read, so the three stay the same bytes.
 */
import { createCipheriv, createDecipheriv, pbkdf2Sync } from 'crypto';

const MAGIC = Buffer.from('SIDEKICK-BACKUP\n', 'ascii');
const TAG = 16;

export type Entry = { name: string; data: Buffer };

const nonce = (prefix: Buffer, n: number, last: boolean) => {
  const b = Buffer.alloc(12);
  prefix.copy(b, 0);
  b.writeUInt32BE(n, 7);
  b[11] = last ? 1 : 0;
  return b;
};

export function sealBackup(
  passphrase: string,
  entries: Entry[],
  o: { iterations: number; chunk: number; salt: Buffer; prefix: Buffer },
): Buffer {
  const header = Buffer.alloc(49);
  MAGIC.copy(header, 0);
  header[16] = 1;
  header[17] = 1;
  header.writeUInt32BE(o.iterations, 18);
  o.salt.copy(header, 22);
  o.prefix.copy(header, 38);
  header.writeUInt32BE(o.chunk, 45);
  const parts: Buffer[] = [];
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const head = Buffer.alloc(2 + name.length + 8);
    head.writeUInt16BE(name.length, 0);
    name.copy(head, 2);
    head.writeBigUInt64BE(BigInt(e.data.length), 2 + name.length);
    parts.push(head, e.data);
  }
  parts.push(Buffer.from([0, 0]));
  const plain = Buffer.concat(parts);
  const key = pbkdf2Sync(Buffer.from(passphrase, 'utf8'), o.salt, o.iterations, 32, 'sha256');
  const out: Buffer[] = [header];
  const chunks = Math.max(1, Math.ceil(plain.length / o.chunk));
  for (let n = 0; n < chunks; n++) {
    const c = createCipheriv('aes-256-gcm', key, nonce(o.prefix, n, n === chunks - 1));
    c.setAAD(header);
    out.push(c.update(plain.subarray(n * o.chunk, (n + 1) * o.chunk)), c.final(), c.getAuthTag());
  }
  return Buffer.concat(out);
}

export function openBackup(passphrase: string, file: Buffer): Entry[] {
  const header = file.subarray(0, 49);
  if (!header.subarray(0, 16).equals(MAGIC)) throw new Error('not-a-backup');
  if (header[16] !== 1 || header[17] !== 1) throw new Error('newer');
  const iterations = header.readUInt32BE(18);
  const salt = header.subarray(22, 38);
  const prefix = header.subarray(38, 45);
  const chunk = header.readUInt32BE(45);
  const key = pbkdf2Sync(Buffer.from(passphrase, 'utf8'), salt, iterations, 32, 'sha256');
  const plain: Buffer[] = [];
  const record = chunk + TAG;
  for (let at = 49, n = 0; ; at += record, n++) {
    const cur = file.subarray(at, at + record);
    const last = at + record >= file.length;
    if (cur.length < TAG) throw new Error('damaged');
    const d = createDecipheriv('aes-256-gcm', key, nonce(prefix, n, last));
    d.setAAD(header);
    d.setAuthTag(cur.subarray(cur.length - TAG));
    try {
      plain.push(d.update(cur.subarray(0, cur.length - TAG)), d.final());
    } catch {
      throw new Error(n === 0 ? 'wrong-passphrase' : 'damaged');
    }
    if (last) break;
  }
  const all = Buffer.concat(plain);
  const entries: Entry[] = [];
  for (let p = 0; ;) {
    const len = all.readUInt16BE(p);
    p += 2;
    if (len === 0) {
      if (p !== all.length) throw new Error('damaged');
      return entries;
    }
    const name = all.subarray(p, p + len).toString('utf8');
    p += len;
    const size = Number(all.readBigUInt64BE(p));
    p += 8;
    entries.push({ name, data: Buffer.from(all.subarray(p, p + size)) });
    p += size;
  }
}
