import 'server-only'
import { and, desc, eq, ne } from 'drizzle-orm'
import { threadsAccounts } from '@/lib/db/schema'

export async function findThreadsAccount(userId: string, accountId?: string | null) {
  const { db } = await import('@/lib/db')
  const [account] = await db.select().from(threadsAccounts).where(and(
    eq(threadsAccounts.userId, userId), ne(threadsAccounts.encryptedAccessToken, ''),
    accountId ? eq(threadsAccounts.id, accountId) : undefined,
  )).orderBy(desc(threadsAccounts.updatedAt), desc(threadsAccounts.id)).limit(1)
  return account
}
