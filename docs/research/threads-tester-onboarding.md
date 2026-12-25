# Preventing Threads tester error 1349245

Inspected app revision `3cbc651`. Settings opens Threads authorization in a new tab and leaves recovery instructions in the original tab. This helps recovery but does not prevent the raw Threads error from appearing.

- [Meta’s Threads tester setup](https://developers.facebook.com/documentation/threads/get-started#threads-testers) requires adding the actual Threads profile as a Threads Tester and accepting the invitation under Threads Settings → Account → Website permissions. The same guide says non-role users require approval for each requested permission and a published app.
- [Meta’s authorization guide](https://developers.facebook.com/documentation/threads/get-started/get-access-tokens-and-permissions) describes callbacks for successful authorization and user cancellation. It does not document a redirect override for the invite error or a pre-authorization invite-status check. The reported `1349245` page is on Threads, not on our callback URL.
- [PostFlow's setup guide](https://raw.githubusercontent.com/kv100/Postflow/main/docs/setup-meta-threads.md) puts tester invitation acceptance before authorization. [Govir's support guide](https://govir.app/help/connecting) documents the exact error and directs users to accept with the same Threads account and retry.

## Recommendation

While tester-only, make Settings lead with **Accept tester invite** (links to Threads account settings), then **I’ve accepted — Connect Threads**. Tell users without an invite to ask the app admin and ask testers to use the same active Threads profile in the browser. This is guided onboarding, not an automatic eligibility check; a user can still proceed with a pending invite or the wrong account. If a closed beta needs stronger gating, only enable Connect after an admin verifies acceptance for the invited profile; that still cannot verify which Threads profile is currently active in the browser.

For general users, obtain Meta App Review approval for the permissions actually requested, then publish the Threads app. This removes the tester-invite requirement, not the normal Threads consent step. The current scope list is in `lib/threads-api.ts:7`.

## Implementation

Settings now leads first-time connections with **Accept tester invite** and enables **Connect Threads** only after users confirm that they accepted the invite and are signed in to the same profile. Reconnecting remains available without repeating the checklist, with tester-invite help available if needed. Authorization still opens separately, leaving recovery in the original Settings tab. This UI confirmation does not change the OAuth checks or verify a tester's status with Meta.

The research was based on public documentation and app source, not a live OAuth or Meta dashboard check.
