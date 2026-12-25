"use server"

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { threadsAccounts } from '@/lib/db/schema'
import { requireUser } from '@/lib/supabase/auth'
import { findThreadsAccount } from '@/lib/threads-accounts'

export async function disconnectThreadsAction(form: FormData) {
  const user = await requireUser()
  const account = await findThreadsAccount(user.id)
  if (!account || form.get('account') !== account.id) return
  const { db } = await import('@/lib/db')
  // Retain the identity so an existing chain can only resume on its original profile.
  await db.update(threadsAccounts).set({ encryptedAccessToken: '', tokenExpiresAt: new Date(), updatedAt: new Date() })
    .where(and(eq(threadsAccounts.id, account.id), eq(threadsAccounts.userId, user.id), eq(threadsAccounts.encryptedAccessToken, account.encryptedAccessToken)))
  revalidatePath('/settings')
  revalidatePath('/composer')
  revalidatePath('/replies')
}
