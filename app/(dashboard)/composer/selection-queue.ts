import { rememberDraftAction } from './actions'

// Keep navigation writes ordered even when the originating composer unmounts.
let pending = Promise.resolve()
export function rememberSelection(owner: string, id: string, fresh: boolean) {
  pending = pending.catch(() => {}).then(() => rememberDraftAction(owner, id, fresh)).catch(() => {})
}
