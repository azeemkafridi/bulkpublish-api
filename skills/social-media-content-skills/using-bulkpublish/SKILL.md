---
name: using-bulkpublish
description: Schedule, publish and analyse social media posts across 15 networks through BulkPublish. Use whenever the user wants to draft, queue, cross-post, retry or measure social content, or asks about their channels, queue or posting quota.
---
<!-- Generated from skills/src in the bulkpublish-api repository. Edit the source there, not this copy. -->

# Working with BulkPublish

BulkPublish schedules and publishes posts to 15 social networks from one place,
and reads the numbers back. This skill covers the tools available over MCP,
the shape of a post, what each network accepts, and the mistakes that produce
a rejected request.

Connect the hosted server at `mcp.bulkpublish.com/mcp` over Streamable HTTP
(the Claude Code plugin uses `mcp.bulkpublish.com/mcp/full`, which serves every
tool). Sign-in is OAuth: a BulkPublish page asks for an API key once, from
the API page in BulkPublish. In an organization whose BulkPublish workspace owner
has turned on auto-connect, there is no page at all: the organization signs its
members in. If someone in such an organization is still asked for a key, their
verified email address in the BulkPublish workspace is probably not the one
their organization uses, which the workspace owner can fix.

## How to behave

These are not style preferences. Getting them wrong costs the user real posts
on real accounts.

1. **Show a draft before you schedule it, and never publish without being
   asked.** `create_post` with `status: "draft"` is the safe default and is
   what the tool does when status is omitted. `publish_post` sends
   immediately, to a live audience, and cannot be undone from here.
2. **Never invent a channel id.** Call `list_channels` and use what it
   returns. A guessed id either fails or posts to the wrong account.
3. **Ask before deleting.** `delete_post` removes a post from BulkPublish
   only: anything already published stays live on its network.
4. **Adapt per network rather than pasting one text everywhere.** Use
   `platformContent` for per-channel copy. A 3,000-character LinkedIn post
   truncated into a tweet reads like a mistake, because it is one.
5. **Check the character limit before writing, not after.** The limits table
   below is the contract; an over-long post is rejected, not trimmed.
6. **Confirm every reply, message and comment deletion one by one.** They go
   to a real person immediately and cannot be unsent.
7. **Say what you did.** After creating posts, list what went where and when,
   so the user can correct you before anything publishes.

## Tools

The hosted server at `/mcp` exposes 26 tools, or 55 where it serves the Inbox
and comment tools. `/mcp/full` (the Claude Code plugin) exposes all 91, and the local package
exposes the full set as well, adding
account and engagement analytics, label management, hashtag groups, templates, calendar notes, review and client-connect
links, channel sets, schedules, RSS autopost and quota.

**Posts**
```
create_post        create a draft or a scheduled post
update_post        change content, timing, channels or media
get_post           one post, with its per-channel results
list_posts         filter by status, channel, label, date, approval, assignee
publish_post       send now (irreversible)
retry_post         retry failed destinations
delete_post        remove a post
get_post_metrics   per-post numbers once published
get_queue_slot     the next free time in the queue
approve_post       release a post waiting for team approval
reject_post        send a pending post back to draft, with a reason
```

**Channels**
```
list_channels        connected accounts, with ids, platform and health
get_channel_options  boards, sections, playlists, blogs, Discord channels, Instagram music,
                     WordPress types, categories and tags
update_channel       X: turn analytics sync or DM/reply reading on or off; Blogger: default blog
```

**Labels**
```
list_labels        label ids for create_post, update_post and list_posts
```

**Media**
```
upload_media            from a public URL or an absolute local path
create_media_upload     start a direct upload
finalize_media_upload   finish one
list_media              the library
```

**Analytics**
```
get_analytics      totals and per-platform breakdown for a date range
```

**Inbox and comments** (see the `manage-inbox` skill before sending anything)
```
list_conversations     DMs, reviews and comment threads
get_conversation       messages in one conversation
reply_to_conversation  send a DM or review reply now (cannot be unsent)
update_conversation    mark read, archive, snooze, assign
list_post_comments     comments and reactions on a published post (every server)
reply_to_comment       public reply under a comment (cannot be unsent)
moderate_comment       like, hide or delete a comment
```
The Inbox is part of the Pro, Business and Agency plans; comment replies are on every
plan except Free, and reading a post's comments works on every plan. A channel connected before message or comment access existed may
need reconnecting, and some networks do not allow DMs or replies yet. Always
show the exact text and recipient and get a yes before any reply or deletion.

**Interactive panels** (render in hosts that support MCP Apps)
```
compose_post  view_posts  view_channels  view_media  view_analytics
```

## Creating a post

```
content            post text; optional for media-only posts
channels           [{ channelId, platform }] from list_channels
status             "draft" (default) or "scheduled"
scheduledAt        ISO 8601; required when status is "scheduled"
timezone           IANA zone, e.g. "America/New_York"; defaults to UTC
mediaFileIds       [ids] from upload_media
labels             [label ids]
platformContent    per-platform text overrides
platformSpecific   per-platform options
postTypeOverrides  per-platform post type, e.g. reel instead of feed_photo
postFormat         "post" (default), "video", "reel", "story", "carousel", "thread"
threadParts        [{ content, mediaFileIds, poll? }]; required when postFormat is "thread", minimum 2. poll = { options: 2-4 choices, durationMinutes? } on that part (X and Threads: any part; Mastodon: first part; Bluesky: none)
platformThreadParts { x: [parts] }; with postTypeOverrides.x = "thread" in a non-thread post, X posts these as a thread while the others post normally
requestApproval    true holds a scheduled post for a teammate to approve
publishWhenApproved true publishes it the moment it is approved, even past its time
                   (set it for "post now, once approved", not for a chosen time)
```

Notes that catch people out:

- **The label field on create and update is `labels`.** The filter on
  `list_posts` is `labelId` (one) or `labelIds` (several). They are different
  names on purpose.
- **`update_post` `channels` is the full list, not a diff.** To drop one
  channel from a scheduled post, read it with `get_post` and send every
  channel except that one. Channels left out are removed; ones kept keep their
  publish state, so a published channel is not sent again. A channel the post
  has already gone out on cannot be dropped: the update is refused with
  `CHANNEL_ALREADY_PUBLISHED` and nothing changes.
- **Every thread part is length-checked**, not only the first. An over-long
  part is rejected naming the part number, the platform and its limit. URLs
  count as 23 characters on X and Mastodon and their real length elsewhere.
- **YouTube requires a video; TikTok a video, or 1-35 images with
  `postTypeOverrides.tiktok: "photo_slideshow"`.** Neither goes on a
  text-only post, and TikTok images with no post type are refused.
- **Instagram defaults to `feed_photo`.** For video, set `postTypeOverrides`
  to `reel` or `feed_video`, or the post is rejected.

## Scheduling

`get_queue_slot` reads only `timezone`, `position` and `excludePostId`. It
does not take a channel or a date. `position` is `"next"` for the first free
slot or `"end"` for the bottom of the queue.

The normal flow is: get a slot, create the post as a draft with that time,
show it to the user, then update it to `scheduled` once they agree.

## Post status

```
draft       not going anywhere yet
scheduled   waiting for its time
publishing  going out now
published   all destinations succeeded
partial     some destinations succeeded, some failed
failed      no destination succeeded
processing  the network is still handling it (video encoding, for example)
```

`partial` and `processing` are real states and are easy to forget. A post
sitting in `processing` is not stuck; a `partial` post needs `retry_post`,
which retries only the destinations that failed.

Approval is separate from status. `approvalStatus` is `none`, `pending`,
`approved` or `rejected`. A `scheduled` post whose approval is `pending` or
`rejected` will not publish. Approved more than 15 minutes after its time, a
post goes back to draft for a new time unless it has `publishWhenApproved` or the
approver passes `whenLate: "publish"` to `approve_post` (`"hold"` forces draft).

## Networks

| Network | Characters | Threads |
|---|---|---|
| X | 280 (25,000 with a paid X subscription; several X accounts use the smallest limit) | yes |
| Instagram | 2,200 | no |
| Facebook | 63,206 | no |
| LinkedIn | 3,000 | no |
| Threads | 500 | yes |
| Bluesky | 300 | yes |
| Mastodon | 500 (or the account's own server limit, `metadata.mastodonMaxChars`) | yes |
| TikTok | 2,200 | no |
| YouTube | 5,000 | no |
| Pinterest | 500 | no |
| Google Business | 1,500 | no |
| Discord | 2,000 | no |
| Telegram | 4,096 | no |
| Tumblr | 32,768 | no |
| Snapchat | 160 | no |
| Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV, Blogger, Website | 100,000 | no |
| Dribbble | 5,000 | no |
| Lemmy | 10,000 | no |

Post types, from the server's own schema (the first is the default):

| Platform | Key | `postTypeOverrides` values |
|---|---|---|
| Instagram | `instagram` | `feed_photo`, `feed_video`, `reel`, `story`, `carousel` |
| Facebook | `facebook` | `post`, `video`, `reel`, `story`, `carousel` |
| X | `x` | `tweet`, `video`, `thread`, `repost` |
| TikTok | `tiktok` | `video`, `photo_slideshow` |
| YouTube | `youtube` | `video`, `short` |
| Threads | `threads` | `text`, `image`, `video`, `carousel`, `repost`, `thread` |
| Bluesky | `bluesky` | `post`, `video`, `thread`, `repost` |
| LinkedIn | `linkedin` | `post`, `multi_image`, `pdf_carousel`, `article`, `document`, `poll`, `reshare` |
| Pinterest | `pinterest` | `pin`, `video_pin`, `carousel` |
| Google Business | `gmb` | `standard`, `event`, `offer` |
| Mastodon | `mastodon` | `post`, `thread`, `repost` |
| Discord | `discord` | `post` |
| Telegram | `telegram` | `post` |
| Tumblr | `tumblr` | `post` |
| Snapchat | `snapchat` | `story`, `saved_story`, `spotlight` |
| Shopify Blog | `shopify` | `article` |
| Webflow CMS | `webflow` | `article` |
| Dribbble | `dribbble` | `shot` |
| WordPress | `wordpress` | `article` |
| WordPress.com | `wpcom` | `article` |
| Ghost | `ghost` | `article` |
| DEV | `devto` | `article` |
| Blogger | `blogger` | `article` |
| Lemmy | `lemmy` | `post` |
| Website | `website` | `article` |

The platform key for Google Business is `gmb`, not `google_business`.

## Media

`upload_media` takes either a public `url` or an absolute `filePath`, not
both. `filePath` only works when the server runs on the user's own computer;
on a hosted server it is refused. To upload a local file there, call
`create_media_upload` (`contentType`, `sizeBytes`), send the file's bytes to the
returned `uploadUrl` in an HTTP PUT whose `Content-Type` header is that same
type, then call `finalize_media_upload` with the returned `r2Key`, `fileName`,
`mimeType` and `sizeBytes`. Attach the returned id through `mediaFileIds`.

Uploaded media is kept by default. `deleteMediaAfterPublish` defaults to
**false**, so files stay in the library after their post goes out.

## Analytics

`get_analytics` takes a required `from` and `to` in ISO date form, plus
optional `channelIds`, `platforms`, `labelIds`, `postFormat`, `mediaType`,
`postTypes` (e.g. `reel,story`) and `compare`. Set `compare: true` to get the previous equal-length window back
alongside the current one. It is only available for windows of 15 days or
fewer, so it answers "is this week better than last week", not month over
month.

Link clicks are reported separately from platform clicks. Do not add the two
together: one visit can appear in both.

## Plan limits

`-1` means unlimited, `0` means not available on that plan.

| | Free | Lifetime | Pro | Business | Agency |
|---|---|---|---|---|---|
| Channels | 3 | 15 | 30 | 50 | 200 |
| Accounts per network | 1 | 1 | 2 | unlimited | unlimited |
| Posts per day | 1 | 20 | 30 | unlimited | unlimited |
| Posts per month | 30 | 600 | 900 | unlimited | unlimited |
| Scheduled for one day | 1 | 20 | 30 | 100 | 250 |
| Scheduled posts pending | 3 | unlimited | unlimited | unlimited | unlimited |
| Media storage | 100 MB | 1 GB | 2 GB | 10 GB | 25 GB |
| API requests per day | 10 | 1,000 | 5,000 | 50,000 | 125,000 |
| API keys | 1 | 2 | 5 | 10 | 25 |
| Repeating schedules | 0 | 3 | 10 | unlimited | unlimited |
| Labels | 10 | 25 | 50 | unlimited | unlimited |
| Team members | 1 | 1 | 3 | 10 | 25 |
| RSS feeds | 1 | 3 | 10 | 50 | 125 |
| RSS auto-publish | no | yes | yes | yes | yes |

Channels are one allowance across every workspace the owner has; the other
limits apply to each workspace on its own. `get_quota_usage`, where it is
served, returns the live limits: trust it over this table.

Daily limits reset at midnight UTC. Storage is cumulative, so deleting old
media frees it.

## Mistakes that produce an error

- Using `cronExpression` or `content` on a repeating schedule. The fields are
  `frequency`, `timeOfDay`, `dayOfWeek`, `dayOfMonth` and `contentTemplate`.
  `frequency` is `daily`, `weekly`, `biweekly` or `monthly`.
- Passing `labelIds` in a create or update body. It is `labels` there.
- Passing a channel or a date to `get_queue_slot`.
- Writing `google_business` instead of `gmb`.
- Treating `partial` as success, or as total failure. It is neither.
- Scheduling without `scheduledAt`, or sending `scheduledAt` without setting
  `status` to `scheduled`.
- Assuming a post with `approvalStatus: "pending"` will go out. It will not.

## Recipes

**Post one thing, safely**
1. `list_channels`
2. `get_queue_slot` with the user's timezone
3. `create_post` as a draft, with `platformContent` per network
4. Show the user every variant and the time
5. `update_post` to `scheduled` once they agree

**Turn an article into a set of posts**
1. Read the article
2. `list_channels`
3. Write one variant per network, respecting each limit in the table above
4. One `create_post` with all channels and `platformContent`
5. Show all variants before scheduling anything

**Fix a bad day**
1. `list_posts` with `status: "failed"` and a recent `from` date
2. `get_post` on each to see which destinations failed and why
3. `retry_post` only where the cause looks temporary
4. Tell the user which ones need them to act, such as reconnecting an account

**Report on the month**
1. `get_analytics` for the range (`compare` works only for 15 days or fewer)
2. `list_posts` with `status: "published"` over the same range
3. `get_post_metrics` on the strongest few
4. Answer with their numbers, naming specific posts
