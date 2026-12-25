# Threads Studio

Threads Studio is a private workspace for drafting, scheduling, and publishing Meta Threads chains.

1. Run `npm ci`. Fill the variables in `.env.example` in a gitignored `.env` or `.env.local`.
2. Run `npm run db:migrate` against the intended Supabase project. Use migrations, not schema push: the custom migration configures RLS, grants, and Realtime. No Supabase service-role key is needed.
3. [Set up Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google). In Google Cloud, create a Web application OAuth client and register the callback shown in Supabase's Google provider settings (usually `https://<project-ref>.supabase.co/auth/v1/callback`). In Supabase **Authentication → Sign In / Providers**, enable Google and enter the client ID and secret there, not in the app environment. In **Authentication → URL Configuration**, set the Site URL to your app and allowlist the app callback (e.g. `http://localhost:3000/auth/callback` and `https://<app-domain>/auth/callback` for the deployed app).
4. Run `npm run dev` and sign in at `http://localhost:3000/login`.

For a private workspace, keep public signups disabled and provision approved users under **Authentication → Users**. If you already have a workspace, test Google sign-in with the same verified email and confirm that your existing drafts are visible before disabling the Email provider. Do not delete or recreate your Supabase user.

The composer reopens the latest server draft or recovers pending edits from this browser. Edits are stored immediately on this device and sent to the server after a 600 ms pause. Avoid shared browser profiles: recovery copies are scoped to the Supabase user but are stored as plain text in browser storage until synced. Drafts can exceed 500 UTF-8 bytes per post so edits are not lost. New posts must be nonempty and at most 500 UTF-8 bytes before they can be scheduled or published.

**Composer AI:** Add `GOOGLE_GENERATIVE_AI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) to your server environment and leave billing disabled on its Google project. Notes to Thread sends your notes to Gemini; Polish sends the selected card and, when available, the preceding card for context. Avoid submitting sensitive material. AI edits use the same draft autosave as manual edits.

## Threads and scheduling

1. Create a Meta app with the Threads API use case. Set `THREADS_APP_ID`, `THREADS_APP_SECRET`, and `THREADS_REDIRECT_URI` on the app server. Register the exact callback URL in Meta (use the deployment's HTTPS `/api/oauth/threads/callback` in production). Ensure the connecting profile is allowed to use the app and its requested permissions.
2. Sign in and connect Threads under **Settings**. Disconnect removes the local credential, not the Meta app grant or published posts. Reconnect the same Threads profile to resume an existing chain.
3. Set `CRON_SECRET` to a strong random value on the deployment. Set the same `CRON_SECRET` and the deployment's base URL as `APP_URL` in GitHub Actions secrets. The default-branch workflow runs every 15 minutes (GitHub can delay runs); there is no Vercel cron. Run **Threads scheduler** manually to verify deployment configuration.

A scheduled time is entered in the browser's timezone and stored in UTC. If publishing stops, **Queue → Needs Retry** resumes at the failed card. Interrupted runs become recoverable after six minutes; the scheduler also picks them up. A retry reuses the stored Meta container after an uncertain publish and never republishes a card with a stored Threads post ID. Expired tokens need reconnection; the scheduler renews unexpired tokens within ten days of expiry.

Checks: `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `node --conditions=react-server --test tests/*.test.mjs`. Set `THREADS_TEST_DATABASE_URL` to a disposable `127.0.0.1` PostgreSQL database named `threads_phase3_test` with the Threads schema applied to enable the publisher integration test.