export const stateCookie = 'threads_oauth_state'
export const stateOptions = {
  httpOnly: true, sameSite: 'lax' as const, path: '/api/oauth/threads/callback',
  maxAge: 600,
}
