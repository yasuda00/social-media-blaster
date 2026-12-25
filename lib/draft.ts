export const replyControls = ['everyone', 'accounts_you_follow', 'mentioned_only', 'followers_only'] as const
export type ReplyControl = (typeof replyControls)[number]
export type ThreadDraft = {
  id: string
  topicTag: string
  replyControl: ReplyControl
  posts: { id: string; content: string }[]
}

export const MAX_DRAFT_POSTS = 100
export const MAX_TOPIC_LENGTH = 100
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function isThreadDraft(value: unknown): value is ThreadDraft {
  if (!value || typeof value !== 'object') return false
  const { id, topicTag, replyControl, posts } = value as ThreadDraft
  return typeof id === 'string' && uuid.test(id)
    && typeof topicTag === 'string' && topicTag.length <= MAX_TOPIC_LENGTH && !topicTag.includes('\0')
    && replyControls.includes(replyControl)
    && Array.isArray(posts) && posts.length >= 1 && posts.length <= MAX_DRAFT_POSTS
    && posts.every((post) => post && typeof post.id === 'string' && uuid.test(post.id)
      && typeof post.content === 'string' && !post.content.includes('\0'))
    && new Set(posts.map((post) => post.id.toLowerCase())).size === posts.length
}
