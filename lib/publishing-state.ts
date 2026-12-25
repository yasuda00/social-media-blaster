export const STALE_PUBLISH_MS = 6 * 60_000

export const publishLabels = {
  pending: 'Pending', publishing: 'Publishing…', published: 'Published ✅', failed: 'Failed',
} as const
