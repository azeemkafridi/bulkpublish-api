---
name: manage-channels
description: List connected social media channels, check what the caller may do with them, and look up platform options such as boards and playlists in BulkPublish. Use when the user asks about their connected accounts.
---
<!-- Generated from skills/src in the bulkpublish-api repository. Edit the source there, not this copy. -->

# BulkPublish — Connected Channels

## Tools

| Tool | Use for | Key params |
|---|---|---|
| `list_channels` | Connected accounts with IDs, status and the caller's capabilities | `active` (default true) |
| `view_channels` | The same list as an interactive view | none |
| `get_channel_options` | Destinations inside an account, WordPress types and categories, and Instagram music (see below) | `channelId`, plus `boardId`, `q`, `audioType`, `probe`, `type`, `taxonomy` or `postType` |
| `update_channel` | X sync switches (`metricsSyncEnabled`, `inboxSyncEnabled`) and a Blogger account's default blog (`defaultBlogId`) | `channelId` |

Prefer `view_channels` when the user wants to look at their accounts, and
`list_channels` when you need the IDs to build a post. Use the channel ID in
`create_post`, never the account name.

## What list_channels returns

Each channel: `id`, `platform`, `accountName`, `accountId`, `accountType`,
`isActive`, `tokenStatus` (`"valid"`, `"expiring_soon"` or `"expired"`),
`tokenExpiresAt`.

The response also carries a `capabilities` object saying whether this caller may
create, publish or approve posts. Check it before attempting a write, rather
than discovering the limit from a 403. A read-only API key reports `false` for
all three: it can read posts, media, analytics, channels and the Inbox, but
every change is refused. Tell the user they need a Full access key instead of retrying.

Platform keys: `facebook`, `instagram`, `x`, `linkedin`, `tiktok`, `youtube`,
`pinterest`, `threads`, `bluesky`, `gmb`, `mastodon`, `discord`, `telegram`,
`tumblr`, `snapchat`, `shopify` (Shopify Blog), `webflow` (Webflow CMS), `dribbble`,
`wordpress`, `wpcom` (WordPress.com), `ghost`, `devto` (DEV), `blogger`, `lemmy`,
`website` (a block of posts on the user's own site; `accountType` says which site
builder: `google_sites`, `weebly`, `jimdo`, `strikingly`, or `website` for any other).

## get_channel_options

| Platform | Returns |
|---|---|
| Pinterest | Boards; with `boardId`, that board's sections |
| YouTube | Playlists |
| Tumblr | Blogs |
| Blogger | The Google account's blogs, for `blogId`, and `defaultId` when a default blog is set |
| WordPress, WordPress.com | With `type: "types"`, what the site publishes: each `slug` is a `postType`, and `taxonomies` are what it can be filed under. With `type: "terms"` and a `taxonomy` (`category`, `post_tag` or another), that taxonomy's terms. With `type: "parents"`, the entries a page can sit under, for `parentId` (`postType` picks another nesting type). Without `type`, the categories |
| Discord | Text channels in the connected server |
| Threads | Places matching `q`, for `locationId` |
| Instagram | Music for a Reel (`type: "audio"`): trending tracks, or tracks matching `q`; `audioType: "original_sound"` searches original sounds. Each item's `id` is `platformSpecific.instagram.audio.audioId`. An account not connected through Facebook answers `unavailable: "facebook_required"` (it must be reconnected with Facebook to add music) |

## Reconnecting

A channel can be connected but no longer usable, because the account's
authorization expired or was revoked on the platform's side (`tokenStatus:
"expired"`). A publish to one fails, so surface it before scheduling: tell the
user which account needs reconnecting and that it is done in BulkPublish under
Channels. Accounts are connected and reconnected only there, never from here.

## X sync switches

On X every read is billed, so both switches are off until turned on.
`metricsSyncEnabled` turns on analytics (each post read 1, 3, 7 and 14 days
after it is published);
`inboxSyncEnabled` turns on direct messages and replies. On any other platform
these two switches change nothing. `update_channel` needs the owner, admin or
approver role.

## Blogger default blog

A post that names no `blogId` goes to the account's default blog, else to its
only blog; with several blogs and no default it fails. Set the default with
`update_channel` and `defaultBlogId` (an id from `get_channel_options`), or send
`null` to clear it. It is refused on any other platform.

## LinkedIn

A LinkedIn channel is either a personal profile or a company page
(`accountType`: `personal` / `organization`). Both are posted to the same way,
but they are gated separately, so one can be unavailable while the other works.
When that is what blocks a write, the 403 `PLATFORM_DISABLED` error names the
`accountType`.

## Notes

- `active: false` includes channels the user has switched off.
- If the user has no channels, say so plainly and point them to connecting one
  in BulkPublish; do not invent channel IDs.
