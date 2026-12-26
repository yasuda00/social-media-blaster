import { boolean, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { replyControls } from '../draft'

export const replyControl = pgEnum('thread_reply_control', replyControls)
export const chainStatus = pgEnum('thread_chain_status', ['draft', 'scheduled', 'publishing', 'published', 'partial_failure'])
export const itemStatus = pgEnum('thread_item_status', ['pending', 'publishing', 'published', 'failed'])
const time = (name: string) => timestamp(name, { withTimezone: true })

export const threadsAccounts = pgTable('threads_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  threadsUserId: text('threads_user_id').notNull(),
  username: text('username').notNull(),
  avatarUrl: text('avatar_url'),
  encryptedAccessToken: text('encrypted_access_token').notNull(),
  tokenExpiresAt: time('token_expires_at').notNull(),
  createdAt: time('created_at').defaultNow().notNull(),
  updatedAt: time('updated_at').defaultNow().notNull(),
}, (t) => [uniqueIndex('threads_accounts_user_threads_idx').on(t.userId, t.threadsUserId)])

export const threadChains = pgTable('thread_chains', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  accountId: uuid('account_id').references(() => threadsAccounts.id, { onDelete: 'set null' }),
  topicTag: text('topic_tag'),
  replyControl: replyControl('reply_control').default('everyone').notNull(),
  scheduledFor: time('scheduled_for'),
  status: chainStatus('status').default('draft').notNull(),
  createdAt: time('created_at').defaultNow().notNull(),
  updatedAt: time('updated_at').defaultNow().notNull(),
}, (t) => [index('thread_chains_user_status_idx').on(t.userId, t.status), index('thread_chains_schedule_idx').on(t.status, t.scheduledFor)])

export const composerSelections = pgTable('composer_selections', {
  userId: uuid('user_id').primaryKey(),
  draftId: uuid('draft_id').notNull(),
  fresh: boolean('fresh').notNull(),
})

export const threadItems = pgTable('thread_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  chainId: uuid('chain_id').notNull().references(() => threadChains.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  content: text('content').default('').notNull(),
  containerId: text('container_id'),
  publishedPostId: text('published_post_id'),
  permalink: text('permalink'),
  status: itemStatus('status').default('pending').notNull(),
  errorMessage: text('error_message'),
  updatedAt: time('updated_at').defaultNow().notNull(),
}, (t) => [index('thread_items_chain_position_idx').on(t.chainId, t.position)])

export const mcpApiKeys = pgTable('mcp_api_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  lastUsedAt: time('last_used_at'),
  createdAt: time('created_at').defaultNow().notNull(),
})
