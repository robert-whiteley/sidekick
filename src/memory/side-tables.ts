/**
 * Tables that belong to one feature each (the messages waiting to send, where the phone was, the
 * named places, the Google Tasks links). Their SQL is here, with no imports, so the database makes
 * them with the rest (db.ts) and the export, the backup and "Delete everything" can count on them.
 */
export const OUTBOX_DDL = `CREATE TABLE IF NOT EXISTS outbox (
     id TEXT PRIMARY KEY,
     draft TEXT NOT NULL,
     tries INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL,
     last_error TEXT
   )`;

export const PLACES_DDL = [
  `CREATE TABLE IF NOT EXISTS location_track (
     id INTEGER PRIMARY KEY,
     at INTEGER NOT NULL,
     lat REAL NOT NULL,
     lon REAL NOT NULL,
     acc_m REAL,
     speed_ms REAL,
     source TEXT NOT NULL DEFAULT 'fix'
   )`,
  'CREATE INDEX IF NOT EXISTS location_track_at ON location_track(at)',
  `CREATE TABLE IF NOT EXISTS named_places (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL,
     lat REAL NOT NULL,
     lon REAL NOT NULL,
     radius_m REAL NOT NULL,
     created_at INTEGER NOT NULL
   )`,
];

export const TASK_LINKS_DDL = `CREATE TABLE IF NOT EXISTS google_task_links (
     local_id INTEGER PRIMARY KEY,
     remote_id TEXT NOT NULL,
     local_hash TEXT NOT NULL,
     remote_updated TEXT NOT NULL
   )`;

export const SIDE_TABLES = [OUTBOX_DDL, ...PLACES_DDL, TASK_LINKS_DDL];
