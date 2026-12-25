export const MAX_THREADS_BYTES = 500
export const WARN_THREADS_BYTES = 450
const encoder = new TextEncoder()

export function getUtf8ByteLength(text: string): number {
  return encoder.encode(text).length
}

export function isWithinThreadsLimit(text: string): boolean {
  return getUtf8ByteLength(text) <= MAX_THREADS_BYTES
}
