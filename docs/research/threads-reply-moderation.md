# Threads reply moderation

- [Meta’s reply management guide](https://developers.facebook.com/documentation/threads/reply-management#hide-replies) documents `POST /{reply-id}/manage_reply` with `hide=true` or `hide=false` for direct replies on posts the connected user owns. Hiding or unhiding the direct reply also affects its nested replies. The guide does not specify a filter by reply author.
- [Meta’s retrieval guide](https://developers.facebook.com/documentation/threads/retrieve-and-manage-replies/replies-and-conversations) distinguishes `/replies` (direct replies) from `/conversation` (direct and nested replies). It says `username` works only for public users and the connected user, and lists `HIDDEN` as the hide status used to offer Unhide.
- [Meta’s permissions reference](https://developers.facebook.com/documentation/development/permissions) lists `threads_manage_replies` for hide/unhide. The app requests it during OAuth; the request alone does not establish that a connected token has the grant.

The app defaults to Direct replies, uses `/replies` again to check the moderation target on the owned post before sending a write, and keeps All replies as a separate view. No live moderation was performed.
