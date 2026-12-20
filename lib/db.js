import { createClient } from '@libsql/client'
import { randomBytes } from 'node:crypto'

let client
let ready

export function db() {
  if (!client) {
    client = createClient(
      process.env.TURSO_DATABASE_URL
        ? { url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN }
        : { url: 'file:local.db' }
    )
  }
  return client
}

export const token = (n = 18) => randomBytes(n).toString('base64url')
export const id = () => randomBytes(6).toString('hex')

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS groups (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, budget INTEGER NOT NULL, currency TEXT NOT NULL,
     exchange_date TEXT, org_token TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'open',
     created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS people (
     id TEXT PRIMARY KEY, group_id TEXT NOT NULL, name TEXT NOT NULL, city TEXT DEFAULT '',
     wishlist TEXT DEFAULT '', invite_token TEXT NOT NULL UNIQUE, secret_token TEXT UNIQUE,
     status TEXT NOT NULL DEFAULT 'in', resealed_at INTEGER, resealed_seen_at INTEGER,
     elf_calls INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS exclusions (
     group_id TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (group_id, a, b))`,
  `CREATE TABLE IF NOT EXISTS assignments (
     group_id TEXT NOT NULL, giver TEXT NOT NULL, receiver TEXT NOT NULL, PRIMARY KEY (group_id, giver))`,
  `CREATE TABLE IF NOT EXISTS log (group_id TEXT NOT NULL, ts INTEGER NOT NULL, text TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS people_group ON people(group_id)`,
]

export async function init() {
  if (!ready) ready = db().batch(SCHEMA, 'write')
  return ready
}

export async function q(sql, args = []) {
  await init()
  const r = await db().execute({ sql, args })
  return r.rows
}

export async function tx(stmts) {
  await init()
  return db().batch(stmts, 'write')
}
