// Verifies DATABASE_URL actually reaches Postgres: node --env-file=.env lib/db/check.mjs
import { db } from './index.ts'
import { sql } from 'drizzle-orm'

const [{ ok }] = await db.execute(sql`select 1 as ok`)
console.log('db:check', ok === 1 ? 'ok' : `unexpected ${ok}`)
await db.$client.end()
