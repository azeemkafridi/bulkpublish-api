# Changelog

## 2026-12-29: Media checks, Threads topic length, Mastodon server limits

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** (folded into the unreleased version) · spec + Postman + guides + skills

- **Two media checks when a post is created, updated or published.** The post is refused with `400 VALIDATION_ERROR` and a sentence saying what to change when an Instagram single feed photo (`feed_photo`) is outside 9:16 (tall) to 1.91:1 (wide), when the first photo of an Instagram `carousel` is taller than 9:16, or when a TikTok video is outside 23 to 60 frames per second. Stories are not checked for shape. A file that has not been measured yet passes, and the rules are checked again when the post is due.
- **`platformSpecific.threads.topicTag` takes up to 50 characters** (it was 100). A longer value is a `400 VALIDATION_ERROR`.
- **Mastodon's character limit is 500, or the limit of the account's own server when it states one.** It is read when the account is connected and returned as `metadata.mastodonMaxChars` on `GET /api/channels` (typed in the Node SDK). An account connected earlier keeps 500 until it is reconnected. A post to several Mastodon accounts is held to the smallest of their limits.
- **Validation messages name the network by its display name and say lengths in words**: `X: content exceeds 280 character limit (300)` (it was `x: content exceeds…`), `LinkedIn: the video must be 3 seconds to 30 minutes long (this one is 2 seconds)`. The `VALIDATION_ERROR` code is unchanged; branch on the code, not on the text.
- MCP: the same facts in the `create_post` inputs, `list_channels`, the media rules the prompts state and the Threads and Mastodon prompts.

## 2026-12-29: Discord replies sent in the channel

Spec + Postman + the wording of `q` in the SDKs and MCP

- `GET /api/posts/{id}/engagement` and the Inbox now include replies to a Discord message sent in the channel with Discord's Reply, as well as those in its thread. An answer goes to wherever the reply was written. Before, a message with no thread always returned empty `comments`.
- When reading replies is turned off for a Discord server on the Channels page, `comments` is empty and `commentsNotice` says so.
- `q` on `GET /api/inbox/conversations` no longer searches the text of Discord replies, which are now stored encrypted. Names and your team's notes are still searched.

## 2026-12-29: Hosted MCP server, media links

MCP **1.70.0** (folded into the unreleased version)

- `upload_media` with a link, on the hosted server: the file is downloaded only from public addresses, and only on the standard web ports (80 and 443). A link on another port answers "only links on the standard web ports (80 and 443) can be downloaded"; upload the file itself instead, or serve it on a standard port. Redirects are checked the same way at every step. A server you run yourself is unchanged.

## 2026-12-28: Checks and notes that match what the networks take

Spec + guides + MCP descriptions + skills (folded into the unreleased version). Live in the app since 2026-12-29.

- **A thread part with media the network cannot take is refused** (`400 VALIDATION_ERROR` when scheduled or published). On X, Bluesky and Mastodon a part takes photos (up to 20 on X, 4 on the others) or one video. Bluesky used to publish the photos and leave the video out.
- **The size of a Bluesky video is checked before publishing**: up to 300MB.
- A Tumblr reblog with an uploaded video is refused, because Tumblr does not take one.
- `platformSpecific.threads.quotePostId` now works on a thread (first post). It was accepted and ignored.
- Shopify Blog: images after the first now follow the text. They were left out.
- `platformSpecific.x.quoteId`: X now refuses most quote posts sent through its API. A post by the same account can still be quoted.
- **Animated GIFs post on X.** They were uploaded as photos, and X refused the post ("Your media IDs are invalid"). A GIF must be the only file on the post, up to 15MB.
- Google Business events and offers need `eventTitle`, `startDate` and `endDate`. `startTime` and `endTime` are optional: send both or neither.
- Snapchat `overlayText` is one line; a line break is sent as a space.

## 2026-12-28: Posts on your own website

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** (folded into the unreleased version) · spec + Postman + guides + skills

- **New platform: `website`**, a block on the customer's own site that shows the posts published to the channel, the newest 20 first. For sites with no other way to add a post from outside: Google Sites, Weebly, Jimdo Creator, or any site that takes HTML. It is open to every organization now; connect it on the Channels page.
- Post type `article`, plain text up to 100,000 characters, up to 20 images of 20 MB each, no video. **`platformSpecific.website`** takes `title` (up to 200 characters), keyed by channel id or flat. Without one, the first line of a post with more than one line becomes the title; a one-line post has none.
- **`accountType`** on a `website` channel says which site builder it is for: `google_sites`, `weebly`, `jimdo`, `strikingly`, or `website` for any other site. `variants` in `GET /api/platforms` reports each builder's availability; Strikingly is not open for new connections yet.
- First comments, threads, comments and metrics other than link clicks are not available on it. `platformUrl` is the post's place in the block.
- MCP: `website` in the tool inputs, a `post_to_website` prompt, and `https://mcp.bulkpublish.com/mcp/website`, 25 single-network endpoints in all.
- `deleteMediaAfterPublish` now says that media on a post that went to Webflow CMS, DEV, Blogger or Website is kept either way, because the published post shows the files from BulkPublish. Behaviour unchanged.

## 2026-12-28 — Articles to WordPress, WordPress.com, Ghost, DEV and Blogger, posts to Lemmy

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** (folded into the unreleased version) · spec + Postman + guides + skills

- **Six new platforms: `wordpress` (a self-hosted WordPress site), `wpcom` (WordPress.com), `ghost`, `devto` (DEV), `blogger` and `lemmy`.** They are opening in stages: `GET /api/platforms` includes each one once your organization can connect it, on the Channels page.
- The first five are article destinations: post type `article`, up to 100,000 characters, up to 20 images of 20 MB each. WordPress also takes up to 5 videos of 200 MB each, within 20 files in all; the others take no video. The text is plain on all but DEV, which reads Markdown.
- `lemmy` posts to one community: post type `post`, Markdown up to 10,000 characters, and either a link or one image of up to 10 MB. Extra images are ignored, and there is no video.
- **`platformSpecific`** for each, keyed by channel id or flat for every channel of that platform. `wordpress` and `wpcom`: `title`, `status`, `excerpt`, `slug`, `postType`, `categoryIds`, `tagIds`, `terms`, `tags`, `sticky`, `comments`, `parentId`. `ghost`: `title`, `status`, `excerpt`, `slug`, `tags`. `devto`: `title`, `description`, `tags`, `canonicalUrl`, `series`, `draft`. `blogger`: `title`, `blogId`, `labels`, `draft`. `lemmy`: `title`, `community`, `url`, `nsfw`. Without a title, the first line of the text becomes it. A draft still reports `published`.
- **`GET /api/channels/{id}/options`**: on Blogger it lists the account's blogs, with `defaultId`. On WordPress and WordPress.com it takes `type` (`types`, `terms`, `parents`), `taxonomy` and `postType`, and lists the site's own post types, terms and parent entries, whose ids are numbers. In the SDKs: `channels.options(id, { type, taxonomy, postType })` and `channels.options(id, type=..., taxonomy=..., post_type=...)`.
- **`defaultBlogId` on `PATCH /api/channels/{id}`** sets a Blogger account's default blog, used by every post that names none; `null` clears it. Node `channels.update(id, { defaultBlogId })`, Python `channels.update(id, default_blog_id=...)`, MCP `update_channel`.
- First comments, threads, comments and metrics other than link clicks are not available on any of the six.
- MCP: the six in the tool inputs, a `post_to_` prompt for each, and a single-network endpoint for each, such as `https://mcp.bulkpublish.com/mcp/wordpress`, 24 in all. `update_channel` is now also on Blogger's.
- The spec now says that a LinkedIn mention lookup that is refused or not answered returns a 500, never an empty list.

## 2026-12-28 — Design shots to Dribbble

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** (folded into the unreleased version) · spec + Postman + guides + skills

- **New platform: `dribbble`.** The post becomes a shot on the connected Dribbble account. It is opening in stages: `GET /api/platforms` includes it once your organization can connect it, on the Channels page.
- **`platformSpecific.dribbble`**: `title` (up to 120 characters; without one, the first line of the text becomes it) and `tags` (up to 50 accepted, the first 12 used). Keyed by channel id, or flat for every Dribbble channel.
- The only post type is `shot`; `post` is not accepted. An image is required (JPG, PNG or GIF, up to 8 MB) at exactly 400×300, 800×600 or 1600×1200 pixels; another size is rejected with 400 `VALIDATION_ERROR` when the post is scheduled or published (drafts are not checked), or, if its size is not known then, fails that destination with the reason. Only the first image is used, and video is not supported. Text up to 5,000 characters.
- Dribbble shows a shot to other people only from a Designer Account. From any other account only its owner sees it, while the destination still reports `published`.
- First comments, threads, comments and metrics are not available on it.
- MCP: Dribbble in the tool inputs, a `post_to_dribbble` prompt, and its own single-network endpoint, `https://mcp.bulkpublish.com/mcp/dribbble`, the 18th. The MCP README's prompt list also gains `post_to_shopify` and `post_to_webflow`, which it had left out.

## 2026-12-26 — Schedule captions and labels, post type filter

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** · spec + Postman + guides + skills

- **Recurring schedules take `platformContent` and `labelIds`.** A platform's own caption, and post labels, for every post the schedule creates. Both come back on schedule reads. On update each one replaces what is stored (`{}` / `[]` clears). A label that is not a post label of your organization is refused with 403.
- **`postTypes` filter on the analytics summary, engagement and links.** A comma list such as `reel,story`, matched against what each destination was published as. Not on account analytics. SDKs: `postTypes` / `post_types`; MCP: `postTypes` on those tools and on best times.
- **`action: "alt_text"` on `POST /api/ai/caption`** (spec and Postman): describes an image from your library. It costs 2 units, and the result is returned, not saved.
- Deleting a post removes it from BulkPublish only: anything already published stays live on its network.
- **A repeat starts after its first post.** Creating a post with both `scheduledAt` and `repeatSchedule` could run the schedule at the same time as that post, or before it. Fixed on the server; the docs now say when a schedule starts.
- **Recurring schedules take the link tracking choice, the auto-comment and the auto-repost.** `linkTrackingOverride`, `autoPlugEnabled`, `autoPlugText`, `autoPlugThreshold`, `autoRepostEnabled` and `autoRepostThreshold`, with the same names and meaning as on posts, apply to every post the schedule creates and come back on schedule reads.
- **A repeat made by someone who cannot publish is always held for approval**, also when the post it starts from is saved as a draft.
- Every partner and webhook operation in the spec now says it is not open yet, not only the two group headings.

## 2026-12-26 — Paid partnership label, link cards off, and stricter rescheduling

Node SDK **1.60.0** · Python **0.60.0** · MCP **1.70.0** (folded into the unreleased version) · spec + Postman + guides + skills

- **Instagram: `platformSpecific.instagram.isPaidPartnership`** (boolean) shows Instagram's "Paid partnership" label without naming a brand, on feed photos, videos, Reels, Stories and carousels (on a carousel, on the carousel itself). Only accounts connected through Facebook (`metadata.connectionMethod: "facebook"`) can show it; for an account connected with Instagram sign-in it is accepted but ignored.
- **Instagram music: `audio.audioVolume` is now 1 to 100.** `0` is rejected with 400 `VALIDATION_ERROR`, because Instagram refuses a Reel whose music volume is 0; to mute the music, remove it. A post or repeat schedule saved with 0 earlier publishes at 1. `videoVolume` is unchanged (0 to 100).
- **`disablePreview` on Facebook, LinkedIn and Bluesky** (boolean, default `false`): `true` stops BulkPublish attaching the link card a post with no photo, video or document shows for the first link in its text. On LinkedIn and Bluesky the link is then published as text only; on Facebook, Facebook may still build a card from a link in the text by itself. No effect on a post with media; each network is set on its own. Telegram already had it. X, Threads, Mastodon and Discord offer no way to turn their card off.
- **Channels: `metadata.missingPermissions`** lists the features an account cannot use until it is reconnected (`comments`, `insights`, `messages`, `mentions`), each with the time it was found missing. Reconnecting and approving every permission clears it. The SDK types and the MCP `list_channels` description now describe it, so an assistant can say "reconnect this account to enable comments".
- **`PUT /api/posts/{id}` holds a scheduled post to the scheduling rules even when `status` is omitted**: a past or cleared `scheduledAt` is refused with 400, and a move onto another day counts against that day's limit (403 `QUOTA_EXCEEDED`). Scheduling onto a disconnected channel new to the post (any channel, for a draft being scheduled) is refused with 400 `CHANNEL_INACTIVE` and `error.channelIds`.
- **`POST /api/posts/bulk` `reschedule`** refuses a `scheduledAt` that is not in the future, and returns 400 `CHANNEL_INACTIVE` (`error.channelIds`, `error.postIds`) when it would queue a draft that names a disconnected channel; nothing is changed.
- **`POST /api/posts/{id}/publish` refuses a disconnected channel** with 400 `CHANNEL_INACTIVE` and `error.channelIds`, leaving the post untouched: reconnect the account or remove it from the post.
- A channel the post has already gone out on is never refused with `CHANNEL_INACTIVE`, on update, publish or bulk reschedule (so a `partial` post can be re-queued or re-sent after one of its published accounts was disconnected), and the 403 on `PUT /api/posts/{id}` now also names `QUOTA_EXCEEDED` for moving a scheduled post onto a day already at its limit.
- MCP: the new options are in `create_post` and `update_post` (and in the option list each single-network endpoint's `create_post` opens with); `update_post`, `publish_post`, `bulk_posts` and the scheduling skill describe the stricter rules.

## 2026-12-26 — An MCP endpoint for each network

MCP **1.70.0**

- **Single-network endpoints: `https://mcp.bulkpublish.com/mcp/<network>`**, one per platform (`/mcp/instagram`, `/mcp/linkedin`, `/mcp/gmb`, …, all 17). Each is BulkPublish for that network: it lists only that network's accounts, refuses channels and posts of other networks with a message saying why, shows only posts that include the network, and returns that network's figures and comments only. Changing or publishing a post from one needs a post that goes to that network alone. `create_post` there lists only the network and opens with its post types and options.
- Same sign-in as `/mcp` (OAuth or a key); each endpoint has its own protected-resource document, server card and setup page. The sign-in page names the network and says that the connection gives access to the whole workspace, as any BulkPublish connection does; the endpoint only focuses what the assistant does.
- A channel, post or destination ID that is not a whole number above zero (for example `12.5`) is refused before anything is read or changed.
- Media, labels, hashtag groups and templates are the workspace's and work as on `/mcp`; the connection's instructions say so. Deleting media is left to `/mcp`, since it breaks every unpublished post that uses the file, on any network.
- Each check is one more API request: one for a post, and for channels one for the channel list plus one per named channel that list does not hold. A `publish_post` run as a task does not check the post again each time it reads it back.
- Left off these endpoints: Inbox conversations and saved replies, repeat-post schedules, bulk post actions, `delete_media`, the platform list, plan usage and prompts; tools that do nothing on a network (for example `update_channel` outside X) are left off that network's endpoint.
- `/mcp` and `/mcp/full` are unchanged: same tools, descriptions, documents and pages.

## 2026-12-25 — Articles to Shopify Blog and Webflow CMS

Node SDK **1.58.0** · Python **0.58.0** · MCP **1.69.0** · spec + Postman + guides + skills

- **Two new platforms: `shopify` (Shopify Blog) and `webflow` (Webflow CMS).** They are article destinations on a site linked to your organization, not social networks. They are opening in stages: `GET /api/platforms` includes each one once your organization can connect it, on the Channels page.
- **`platformSpecific.shopify`**: `title`, `excerpt`, `tags`, `draft`, `authorName`. **`platformSpecific.webflow`**: `title`, `excerpt`, `slug`, `draft`. Keyed by channel id, or flat for every channel of that platform. Without a title, the first line of the text becomes it. A `draft` still reports `published`, with no `platformUrl`.
- Both take the post type `article`, up to 100,000 characters of plain text, and images only. Shopify Blog uses the first image. First comments, comments and metrics other than link clicks are not available on either.
- A Webflow cover image over 4 MB is reduced to fit, except a GIF. `postTypeOverrides` also accepts `post` for these two, which older clients send.
- MCP: both platforms in the tool inputs, with a `post_to_shopify` and a `post_to_webflow` prompt.
- The `schedule-post` skill said first comments do not work on TikTok and Discord. They do.

## 2026-12-25 — Plan figures, the API page, and what is not open yet

Node SDK **1.57.3** · Python **0.57.3** · MCP **1.68.4** · spec + Postman + guides + skills

- **Partner API and webhooks are marked as not open yet.** The guide, the READMEs, the spec and Postman described them as available. The partner program has not launched, so those endpoints, `returnUrl` and the `BulkPublish-Workspace` header do not work today. Nothing was removed.
- **Agency is named wherever a plan is.** The Inbox, review links and client connect links are on Pro, Business and Agency. RSS feeds: 125 on Agency, checked every 15 minutes. API requests: 125,000 a day.
- **Short links are on every plan except Free**; the docs said Pro and Business only, leaving out Lifetime and Agency.
- **The plan table in the `using-bulkpublish` skill matches the current plans.** It still had the old Free limits (3 posts and 30 API requests a day; now 1 and 10) and the old Business channel limits (75, 5 per network; now 50 in any mix), and had no Lifetime or Agency.
- **X on Free:** the platforms guide said X needs a paid plan. It can be connected on every plan; Free and Lifetime post to X with prepaid X credits.
- **Where to get an API key:** the Node SDK's missing-key error linked to a page that does not exist. Keys are made on the API page, `app.bulkpublish.com/developer`.
- MCP: upgrade prompts that name the Agency plan are removed from error text, as those naming the other plans already were.

## 2026-12-24 — The hosted MCP server answers faster

MCP **1.68.3**

- Requests to the hosted MCP server are answered much sooner, most of all when many assistants connect at once. Tools, their descriptions and every response are unchanged.

## 2026-12-23 — TikTok video quality is documented

Spec + guides (no package changes)

- **TikTok:** the `platformSpecific` description and the platforms guide now say that there is no HD or quality option, because TikTok's posting API offers none, and that videos are passed to TikTok exactly as uploaded.

## 2026-12-22 — Figures are read by a post's age, on every network

Node SDK **1.57.2** · Python **0.57.2** · MCP **1.68.2** · spec + Postman

- **LinkedIn Page figures update like every other network's**: hourly in a post's first day, then every 6 hours to day 3, every 12 hours to day 7 and daily to day 30, where they used to update once a week. LinkedIn limits how many Page figures can be read in a day, so new posts are read first and on a busy day older posts are read less often.
- **X figures are read 1, 3, 7 and 14 days after a post is published** (for channels with `metricsSyncEnabled`), where they were read once a week at whatever age the post had reached. The number of reads per post, and so the charge against the workspace's X allowance, is unchanged.
- `POST /api/analytics/refresh` is documented as it behaves: it reads the posts that are due, at most once every 5 minutes per workspace, and does not read X early.
- Spec: the descriptions of `PATCH /api/channels/{id}`, `GET /api/analytics/engagement`, `GET /api/analytics/post-history` and `POST /api/analytics/refresh`. Node, Python, MCP and the platforms guide: the same schedule in their doc comments. No request or response shape changed.

## 2026-12-21 — A post that fails gives its day back

Node SDK **1.57.1** · Python **0.57.1** · MCP **1.68.1** · spec + Postman

- **Failed posts no longer use up the posts-per-day allowance.** A post that fails on every channel, with nothing live, is taken back off `usage.postsToday` (and `usage.postsThisMonth`) for the day it was counted on. Sending it again counts it again, on the day that happens: retry, publish, and scheduling it (through `PUT /api/posts/{id}` or the bulk `retry` and `reschedule` actions). If that day's or month's allowance is already used, the request is refused with 403 `QUOTA_EXCEEDED` and `resource` `posts_per_day` or `posts_per_month`. A post that went live on any channel, or may have (`unconfirmed`), still counts.
- Spec: `POST /api/posts/{id}/retry` now documents its 403; the publish, update and bulk 403s and the `GET /api/quotas/usage` description say the above.
- Node and Python: the `postsToday` doc comments say it. MCP: the `retry_post` description says it, so an assistant can tell the user why a retry was refused.

## 2026-12-17 — Templates keep each network's publish options

Node SDK **1.57.0** · Python **0.57.0** · MCP **1.68.0** · spec + Postman

- **`platformSpecific` on caption templates.** `POST /api/templates` and `PUT /api/templates/{id}` accept it, and every template response returns it: the same object a post takes as `platformSpecific` (TikTok's privacy and its comment, duet and stitch switches, YouTube privacy, a Pinterest board, and so on), checked the way a post's is. A post started from the template in the app gets those options, so a template can, for example, keep TikTok comments on. At most 64 KB; `null` or `{}` clears it on update. A template that sets only `platformSpecific` may have no text. `first_comment` templates still refuse every setup field (400).
- Node: `platformSpecific` on `TemplateSetup` (so on `templates.create()`, `templates.update()` and `PostTemplate`).
- Python: `platform_specific=` on `templates.create()` and `templates.update()` (sync and async), and `platformSpecific` on `PostTemplate`.
- MCP: `platformSpecific` on `create_template` and `update_template`.

## 2026-12-14 — First comments on TikTok and Discord

MCP **1.67.0** · spec

- **`_firstComment` now posts on TikTok and Discord.** The supported list is X, Instagram, Facebook, LinkedIn, YouTube, Threads, Bluesky, Mastodon, Telegram, TikTok and Discord; Pinterest, Google Business, Tumblr and Snapchat still have no way to comment, and a post there publishes with no comment (it is no longer recorded as failed).
- **TikTok:** only on accounts with comments and insights turned on; on other accounts the first comment is recorded as skipped, not failed. It is posted once TikTok makes the video public, which can be a few minutes after the post publishes, never on a draft (`sendToDrafts`) or a `SELF_ONLY` video, and it may be at most 1,200 characters.
- **Discord:** a message in the post's thread (a forum post, or a message sent with `startThread`), otherwise a reply to the post in the same channel, at most 2,000 characters. It does not ping anyone.
- Documented in the spec, the platforms guide, the README, the MCP `_firstComment` description and the platform-reference skill. No SDK changes: the field is unchanged.

## 2026-12-13 — Partner API and webhooks

Node SDK **1.56.0** · Python **0.56.0** · spec + Postman

- **Partner API** (new **Partners** group) for products that publish for their own customers. `GET`/`PATCH /api/partner` reads the partnership and sets `connectReturnOrigins` (exact https origins, up to 10). `GET`/`POST /api/partner/workspaces` lists (`externalId`, `limit` 1 to 100, `before` = `nextBefore`) and creates (`{name, externalId?}`) customer workspaces; `GET`/`PATCH`/`DELETE /api/partner/workspaces/{id}` reads, renames or re-ids (`externalId: null` clears it) and deletes one. `GET /api/partner/app-credentials` and `PUT`/`DELETE /api/partner/app-credentials/{provider}` (`meta` or `google`) register your own network apps. A workspace that is not a partner gets 403 `NOT_A_PARTNER`. Join from the app: API page, Partner program.
- **`BulkPublish-Workspace` header** on every other operation: a partner's API key acts in one of its customer workspaces, given by id (`456`) or by your own id (`ext:salon-42`). A workspace that is not one of your customers, or a partnership that is not active, answers 403 `WORKSPACE_NOT_ACCESSIBLE`; the `/api/partner` routes refuse the header with 400 `PARTNER_ROUTE_IN_CHILD`. Ignored for OAuth tokens.
- **Webhooks** (new **Webhooks** group): `GET`/`POST /api/webhook-endpoints`, `GET`/`PATCH`/`DELETE /api/webhook-endpoints/{id}` (`isActive`, `rotateSecret: true`), `GET .../deliveries` (`limit`, `before`), `POST .../test` and `POST .../deliveries/{deliveryId}/redeliver`. Events `post.published`, `post.partial`, `post.failed`, `channel.connected`, `channel.disconnected` (and `webhook.test`), delivered as a `WebhookEvent` body with `BulkPublish-Event`, `BulkPublish-Delivery` and `BulkPublish-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`. Available to partner workspaces and their customer workspaces; others get 403 `FEATURE_DISABLED` for now.
- **`returnUrl`** on `POST /api/client-connect-links` (partners and their customer workspaces): where to send the client when they finish, with `bp_link_id`, `bp_status`, `bp_platform`, `bp_channel_id` and `bp_error` added.
- **New plan value `partner`** on `Organization.plan`: a partner's customer workspace.
- Postman: **Partners** and **Webhooks** folders, and a `workspace` collection variable that adds the `BulkPublish-Workspace` header to every request outside the Partners folder when set.
- Node: `workspace` client option and `bp.forWorkspace()`, `bp.partner` (with `workspaces` and `appCredentials`), `bp.webhooks`, `verifyWebhookSignature(rawBody, header, secret, toleranceSeconds = 300)`, `returnUrl` on `clientConnectLinks.create()`, the new types, and `'partner'` in `Organization.plan`.
- Python: `workspace=` client option and `for_workspace()` on both clients, `bp.partner` (with `workspaces` and `app_credentials`), `bp.webhooks`, `verify_webhook_signature(raw_body, header, secret, tolerance_seconds=300)`, `return_url` on `client_connect_links.create()`, and the new types.
- New guide: [Partners](guides/partners.md).

## 2026-12-12 — One channel allowance per owner, Business without a per-platform limit, the Agency plan

Node SDK **1.55.0** · Python **0.55.0**

- **A plan's channel limits are one allowance for every workspace its owner has on that plan**, not one per workspace. `GET /api/quotas/usage` gains `sharedChannels: { workspaces, used, slots }`: the active channels and extra slots across the workspaces sharing the allowance. `channelSlots.effectiveChannelLimit` now adds the slots of every sharing workspace, and a 403 from a channel connect reports the shared count in `current`. `usage.channels` is still the workspace's own count. With one workspace nothing changes.
- **Business connects 50 channels with no per-platform limit** (it was 75, at most 5 on a platform). `limits.channelsPerPlatform` is `-1` on Business.
- **New plan value `agency`**: 200 channels with no per-platform limit, up to 25 organizations with 25 team members each. It appears wherever a plan is returned (`plan` on quota usage and on the organization).
- Node: `QuotaUsage.sharedChannels` and `'agency'` in the plan unions. Python: `sharedChannels` documented on the quota type, and the usage example prints the shared count.

## 2026-12-11 — A first comment per network

Node SDK **1.54.0** · Python **0.54.0** · MCP **1.66.0**

- **`platformSpecific.<platform>._firstComment`** gives one network its own first comment. It wins over the top-level `platformSpecific._firstComment` (which still applies to every network), an empty or blank string means no first comment on that network, and `null` or leaving it out falls back to the top-level text. Set per platform: one inside a channel-id key, or a network-level value that is not a string or `null`, is rejected with 400 `VALIDATION_ERROR`. Posts that already carry a first comment only inside a platform's key now get it on that network: it used to be ignored, with no attempt recorded. Documented in the spec, the platforms guide, the Node and Python SDK docs, the MCP `create_post` / `update_post` / schedule schemas, and the schedule-post skill.
- **MCP: a top-level `_firstComment` reaches the API again.** The `create_post` and `update_post` schemas listed only platform keys, so the top-level first comment was dropped before the request was sent (since the typed schemas of 2026-06-04); the schedule tools refused it outright. All four now accept it.
- **Node SDK: `platformSpecific` on create and update params is typed as `PlatformSpecificInput`**, which allows the top-level `_firstComment` string beside the platform objects. It used to need a cast.
- **LinkedIn first comments wait for the post.** LinkedIn can take a moment to make a new post commentable; a first comment it refused for that reason is now tried again after a short wait instead of being recorded as failed.

## 2026-12-10 — AI-content label for Facebook, X and Pinterest

Node SDK **1.53.0** · Python **0.53.0** · MCP **1.65.0**

- **`platformSpecific.facebook.isAiGenerated`** (boolean). `true` shows Facebook's "AI info" label, a self-disclosure that the post contains AI-generated content. Text, link and photo posts, Reels and video Stories (including a video shared to Story); Facebook offers no label on regular video posts or photo Stories, where it is ignored. On text, link and photo posts Facebook takes the label only as an edit of the published post, so it is added a moment after publishing, and a refused label leaves the post published without it; on a Reel or video Story it is sent with the post, and a refused label also leaves the post published without it.
- **`platformSpecific.x.isAiGenerated`** (boolean). `true` discloses to X that the post contains AI-generated media. Sent on a single post, on the first post of a thread and on every later part that carries media; not sent on a repost.
- **`platformSpecific.pinterest.isAiGenerated`** (boolean). `true` shows Pinterest's "AI modified" label on a `pin`, `video_pin` or `carousel`.
- For all three, only `true` is sent: `false` or leaving it out adds nothing, and the platform may still label a post on its own. A non-boolean value is rejected with 400 `VALIDATION_ERROR`. Documented in the spec, the platforms guide, the Node and Python SDK docs, the MCP `create_post` / `update_post` schemas and per-platform guidance, and the platform reference skill.

## 2026-12-08 — Telegram renders Markdown

MCP **1.64.3**

- **Telegram posts render Markdown**, the same syntax Discord reads: `**bold**`, `*italic*` or `_italic_`, `__underline__`, `~~strikethrough~~`, `||spoiler||`, `` `code` ``, code blocks and `[anchor text](https://…)`. They used to arrive with the marks showing and links without their anchor text. Every other character is still sent as written, so `&`, `<` and `>` stay safe; a backslash keeps a mark literal; content with no Markdown is sent exactly as before. The 1,024-character caption limit counts the visible text, not the marks or a link's address. Documented on `platformSpecific.telegram` in the spec, the platforms guide, the MCP tool and the platform reference skill.
- **Telegram's 4,096-character limit counts the text a reader sees**, after the Markdown is read: marks and link addresses no longer count against it, as Telegram itself counts. Stated beside Telegram in the spec's and Postman's character-limit list.
- **`platformSpecific.telegram` documents its options in the spec.** The schema said Telegram accepts no options while the summary listed eight; it now describes `silent`, `protectContent`, `pin`, `threadId`, `buttons` (up to 3, label up to 64 characters, left off an album of two or more photos or videos, which Telegram sends without buttons), `spoiler`, `disablePreview` (posts with no media) and `poll`, with their limits.
- **The Telegram section of the platforms guide is current**: photos up to 10 MB and videos, GIFs and other files up to 50 MB (it gave the old 5 MB / 20 MB by-link limits); more than 10 media items is refused when a post is scheduled or published (it said they went as extra albums); a `pin` the bot has no right to do leaves the post unpinned.

## 2026-12-05 — Threads topic on videos

Node SDK **1.52.2** · Python **0.52.2** · MCP **1.64.2**

- **A Threads video keeps its caption and drops `topicTag` when the two name different topics.** Threads allows one topic per post and the caption's first hashtag already is one; a video sent with a different `topicTag` beside it failed to publish and ended "unconfirmed". The caption is now published as written and its first hashtag is the post's topic. A matching pair (`topicTag: "NASCAR"` with `#NASCAR`), a caption with no hashtag, and non-video posts are unchanged. Documented on `platformSpecific.threads` in the spec, the platforms guide, the SDK docs, the MCP tool and the platform reference skill.

## 2026-12-04 — Reply length limits are checked before sending

Node SDK **1.52.1** · Python **0.52.1** · MCP **1.64.1**

- **A reply longer than the platform allows is refused with a 400 that names the limit**, instead of being sent and coming back as the platform's own error. Applies to `POST /api/inbox/conversations/{id}/messages` and `POST /api/posts/{id}/comments/reply`: Facebook Messenger 2,000 characters, Instagram messages 1,000, Instagram comments 2,200, Threads 500, Bluesky replies 300 and messages 1,000, TikTok 150, LinkedIn 1,250, Discord 2,000. The spec, Postman collection, inbox guide, SDK docs and the `reply_to_conversation` / `reply_to_comment` tool descriptions say so.
- **An Inbox reply to a reply-to-a-comment reaches the right thread** on Instagram, YouTube and TikTok without the caller passing anything: it is addressed to the thread's top-level comment.

## 2026-12-04 — Telegram file sizes in the platform reference skill

- **Telegram takes images up to 10MB and video up to 50MB.** The skill said 5MB and 20MB, the limits for a file Telegram fetches by link; BulkPublish now uploads larger files itself. A file past 10MB/50MB fails before anything is sent, with its size and the limit in the error.

## 2026-12-03 — SDK and MCP catch up with the posts, schedules and channels contract

Node SDK **1.52.0** · Python **0.52.0** · MCP **1.64.0**

### Fixed

- **Python `posts.update(if_unmodified_since=...)` now works.** The keyword was sent as `if_unmodified_since` instead of `ifUnmodifiedSince`, so the server never saw the precondition and the update overwrote a teammate's newer version. Fixed for the sync and async clients.
- **The queue-slot example in the scheduling guide** passed `channelId`, which the endpoint does not read. The queue is workspace-wide: the guide now shows `?timezone=America/New_York`, `position=end` and `excludePostId`, and the MCP README describes `get_queue_slot` as the workspace's next free slot.
- **`PUT /api/posts/{id}` edits draft, scheduled, failed or partial posts**, as the README and MCP README now say (they said draft or scheduled).
- **The User-Agent carries the real SDK version.** Node sent `bulkpublish-node/1.2.0` and Python `bulkpublish-python/0.1.0` whatever was installed. Node reads it from a constant that a test keeps equal to `package.json`; Python from `bulkpublish.__version__`, which a test keeps equal to `pyproject.toml`.
- **Node errors keep `code` when the server puts it beside the message** (`{ "error": "...", "code": "..." }`) rather than inside it. `CHANNEL_NEEDS_RECONNECT` from `channels.options()` used to arrive with `code: undefined`.

- **The OpenAPI spec and Postman collection match the server again.** `POST /api/posts` quota refusals are 403 `QUOTA_EXCEEDED` (the 422 is gone); `labels` takes post label ids only (names get 400, another workspace's or a non-post label 403); `PUT /api/posts/{id}` documents `timezone`, `deleteMediaAfterPublish`, `repeatSchedule`, `platformThreadParts`, auto-plug and auto-repost plus its 403 and 404; schedules document `postTypeOverrides` and `platformSpecific`; post engagement and comment moderation cover TikTok and Facebook/Instagram Stories; multipart upload documents `expiresIn` (six hours) and its storage 403; `DELETE /api/api-keys/{id}` is app-only; the character-limit list covers all fifteen networks. Postman also gains the `expiresAt` key on API key creation and a 409 `CHANNEL_NEEDS_RECONNECT` example on channel options.
- **The content-organisation skill lists Inbox labels** (`type: inbox`, applied with `set_conversation_labels`), in the skill source so a regeneration keeps it.

- **Queue slot response shape.** `posts.queueSlot()` / `posts.queue_slot()` were typed as `{ suggestedTime, timezone }`, so following the examples read `undefined` (Node) or raised `KeyError` (Python). The server returns `{ scheduledAt, dayLabel }`; the types, examples, scheduling guide and the spec's queue-slot response now say so.
- **Python errors carry `code`.** `BulkPublishError.code` reads the machine-readable code from either error shape, so `err.code == "CHANNEL_NEEDS_RECONNECT"` works as the docs say.
- **Smaller doc fixes:** detaching a post from its repeat schedule always deactivates that schedule; `CHANNEL_NEEDS_RECONNECT` is answered when the platform refuses the channel's access (a token that has only expired is a different error); the repeat-schedule refusal for `platformThreadParts` applies to a network posting its own thread. The spec also documents that schedules refuse an unknown post type, and Postman gains the response examples the spec lists (API keys, multipart upload, inbox notes, labels and saved replies, schedules).

### Added

- **`channels.mentions()` in both SDKs** for `GET /api/channels/{id}/mentions`: Node `bp.channels.mentions(id, { q })` (`MentionSearchParams`, `MentionSearchResponse`, `MentionUser`), Python `bp.channels.mentions(channel_id, q=...)` (sync and async; `MentionSearchResult`, `MentionUser`).
- **`posts.patch()` in both SDKs** for `PATCH /api/posts/{id}`: change the assignee (`assignedUserId`) or the repeat-schedule link (`recurringScheduleId`), `null` to clear either, with the optional `ifUnmodifiedSince`. Node `PatchPostParams`; Python keeps an explicit `None` (it clears) apart from an omitted argument. Sync and async.
- **Python `posts.create()`** takes `platform_thread_parts`, `repeat_schedule`, `auto_plug_enabled`, `auto_plug_text`, `auto_plug_threshold`, `auto_repost_enabled` and `auto_repost_threshold`, and `posts.update()` converts the same names.
- **Python `posts.list()`** takes `scheduled_from`, `scheduled_to`, `recurring` and `assigned_to` (sync and async).
- **Repeat schedules take `postFormat` and `threadParts`**: Node `CreateScheduleParams` / `UpdateScheduleParams`, and MCP `create_schedule` / `update_schedule`, which also take `postTypeOverrides` and `platformSpecific` and forward all four. The Python `schedules.create()` docstring lists them.
- **MCP `update_post` takes `platformThreadParts`**, and `postTypeOverrides.threads` accepts `thread`, so a Threads destination can publish its own thread from one post as X, Bluesky and Mastodon already could.
- **`409 CHANNEL_NEEDS_RECONNECT` on `GET /api/channels/{id}/options`** is documented on Node `channels.options`, the Python `options` docstring (raised as `ConflictError`), MCP `get_channel_options` and the platforms guide: the platform refused the channel's access, the channel is flagged `needsReconnect`, and it needs reconnecting from the Channels page.
- **TikTok comments:** MCP `list_post_comments` and `moderate_comment`, the comments prompt and the Inbox guide now say TikTok comments can be read, answered and moderated (like, unlike, hide, unhide, delete) once comments and insights are enabled for the account.
- Platform-reference and schedule-post skills regenerated; host-parity snapshots refreshed.

## 2026-11-29 — Facebook Page mentions and Instagram account lookup

Node SDK **1.51.0** · Python **0.51.0** · MCP **1.63.0** · spec + Postman

### Added

- **Facebook Page mentions in `content`:** write `@[Display Name](facebook:page:PAGE_ID)`. It publishes as a real mention on Facebook (in the post text and in a first comment) and as plain `@Display Name` on every other channel of the same post, and counts as `@Display Name` toward every character limit. The mention links only when the mentioned Page allows others to tag it. Instagram needs no token: a plain `@username` becomes a mention by itself.
- **`GET /api/channels/{id}/mentions` on Facebook and Instagram.** Facebook matches Pages exactly by the username in the Page's address (`facebook.com/<username>`), a numeric Page ID or a pasted Page URL; a person's profile is never returned. Each result's `handle` is the ready-to-insert token and `vanityName` the username (or ID) it matched. Instagram matches business and creator accounts by exact username and returns a plain `@username`; it needs the account connected through Facebook (`metadata.connectionMethod: "facebook"`), and an account connected with Instagram sign-in answers `{ users: [], notice }`. When a Facebook or Instagram lookup finds nothing, the response carries a `notice` saying what to type instead.
- `vanityName` is now present on LinkedIn and Facebook results, and `notice` is described as a sentence to show the user in every case it appears.
- **MCP:** `search_mentions` describes the Facebook and Instagram lookups; the `create_post` `content` description and the Facebook prompt guide carry the Facebook token.
- Documented in the spec (the mentions endpoint, its 200 response, `vanityName`, and `content` on `POST /api/posts`), the Postman mentions request, the platforms guide (new Mentions sections under Facebook and Instagram), the README and MCP README tables, the Node `CreatePostParams.content` JSDoc, the Python `create` docstring, and the platform-reference and manage-channels skills. Host-parity snapshots refreshed.

## 2026-11-28 — Music on Instagram Reels

Node SDK **1.50.0** · Python **0.50.0** · MCP **1.62.0** · spec + Postman

Not live yet: this documents a server change that goes live when connecting Instagram through Facebook is switched on in production. Until then no Instagram channel reports `metadata.connectionMethod: "facebook"`, the music search answers `unavailable`, and the `audio` field publishes no music.

### Added

- **`platformSpecific.instagram.audio`** (object or `null`): licensed music on a Reel, `{ audioId, audioVolume?, videoVolume?, title?, artist?, coverUrl? }`. `audioId` is required, digits only (a number is accepted); `audioVolume` and `videoVolume` are whole numbers 0 to 100 (Instagram's default 100) for the music and the video's own sound; `title`, `artist` (up to 200 characters) and `coverUrl` (`https` only, anything else dropped without an error) are display only and never sent to Instagram. Post types `reel` and `feed_video`; ignored on others. Absent, `null` or `{}` means no music. A non-numeric `audioId`, a bad volume, or a non-empty object without `audioId` is a `400 VALIDATION_ERROR`.
- **Only Instagram accounts connected through Facebook get music** (`metadata.connectionMethod: "facebook"` on the channel, now described on `Channel.metadata`). On an account connected with Instagram sign-in the field is accepted but dropped, and the Reel publishes without music. A video with no sound gets a silent sound track added to a copy (the picture is unchanged) so the music can be applied; if that is not possible the post fails with a message saying so.
- **Music search on `GET /api/channels/{id}/options`** for an Instagram channel: `{ type: "audio", items: [{ id, title, artist?, coverUrl?, durationMs?, previewUrl? }] }`. No `q` lists trending tracks, `q` searches, `audioType=original_sound` searches original sounds instead of music, and `probe=1` only reports whether the account can add music. A channel not connected through Facebook answers `{ type: "audio", unavailable: "facebook_required", items: [] }`; `unavailable: "disabled"` means music is not available for this workspace right now. `type` gains `audio`, and `unavailable` is now a boolean or a string.
- **`channels.options()` in both SDKs**, which had no method for this endpoint: Node `bp.channels.options(id, { q, boardId, audioType, probe })` with `ChannelOptionsParams` / `ChannelOptionsResponse` / `ChannelOptionItem`, Python `bp.channels.options(channel_id, q=, board_id=, audio_type=, probe=)` (sync and async) with `ChannelOptions` / `ChannelOptionItem`.
- **MCP:** `create_post` and `update_post` take `platformSpecific.instagram.audio`; `get_channel_options` takes `audioType` and `probe` and describes the audio items and `unavailable` answers. The Instagram prompt guide mentions music.
- Documented in the spec, the Postman collection (Create post bodies and the options request), the platforms guide, the README endpoint table, the Node and Python READMEs, the Node `platformSpecific` JSDoc and `Channel.metadata` type, the Python `create` docstring and `Channel` type, and the platform-reference, manage-channels, using-bulkpublish and video-publishing skills. Host-parity snapshots refreshed.

## 2026-11-28 — X limit notes name the smallest-limit rule; server.json version

Node SDK **1.49.2** · Python **0.49.4**

### Fixed

- **X's limit, stated in full.** The Node `platformContent` JSDoc, the Python `platform_content` docstring, the Node README platform table and the schedule-post and using-bulkpublish skills now also say that a post to several X accounts uses the smallest of their limits.
- **Skill fact check:** the stale X-limit rule now catches any line that states 280 for X without the condition ("X limit is 280 characters", "X: 280 characters max", a `| X | 280 |` row, "280 characters on X"), and passes lines that name 25,000, a standard account or a paid X subscription. Covered by `mcp-server/test/facts.test.ts`.
- **`mcp-server/server.json`** said 1.53.0; it now says 1.61.1, the current MCP server version, for both the server and its npm package. Nothing generates or checks this file, so it has to be bumped by hand with `mcp-server/package.json`.

## 2026-11-28 — Long X posts for accounts with a paid X subscription

Node SDK **1.49.1** · Python **0.49.3** · MCP **1.61.1** · spec + Postman

Not live yet: this documents a server change that has not been released. Until it is, every X channel is held to 280 characters and none reports `xSubscription`.

### Changed

- **X allows 25,000 characters for an account with a paid X subscription** (Basic, Premium or Premium+), 280 for every other account. The subscription is read when the account is connected and is returned as `metadata.xSubscription` on `GET /api/channels` (`Basic`, `Premium`, `PremiumPlus` or `None`), with `metadata.xSubscriptionCheckedAt`. A channel connected before then has no value and counts as 280 until it is reconnected; after subscribing, reconnect the channel once. A post going to several X accounts is held to the smallest of their limits, and thread parts follow the same rule. The 280 refusal now says so. Documented in the spec (`Create post` and `Channel.metadata`), the Postman collection, the platforms guide, the Node `Channel.metadata` type and `platformContent` JSDoc, the Python `Channel` type and `platform_content` docstring, the `list_channels` and `create_post` tool descriptions, and the platform-reference, schedule-post and using-bulkpublish skills.
- **Skill fact check:** the rule that flagged "25,000" as a stale X claim now flags the opposite, an unconditional "X has a 280-character limit".
- **Host-parity snapshots** refreshed. Besides the two descriptions above, they now include the thread-part `poll` schema and the Instagram `feed_video` wording from the 1.60.2 and 1.61.0 releases, which had not been written to the snapshots.

## 2026-11-28 — Adding a channel slot no longer charges twice for one slot

spec

### Fixed

- **`POST /api/quotas/channel-slots/checkout` adds nothing when an earlier slot is still being applied.** If the slot subscription is already billed for more seats than the organization has active slots, the call now makes those slots active and answers `{ updated: true, seats, synced: true }` with the seat count unchanged, instead of adding and charging for another seat. A seat increase also makes its slot active before it answers, rather than shortly after. Call again to add a slot once `synced` comes back. Documented in the spec.

## 2026-11-24 — A poll on any thread part; one post can send X a thread

Node SDK **1.49.0** · Python **0.49.2** · MCP **1.61.0** · spec + Postman

### Added

- **A poll on any part of a thread.** Each `threadParts[]` (and `platformThreadParts`) item takes an optional `poll: { options, durationMinutes }`: 2 to 4 choices of 1 to 25 characters, 5 to 10080 minutes, default 1440. X and Threads post it on the part that carries it, replies included; Mastodon only on the first part; Bluesky has no polls. A part with a poll cannot carry media (400 `VALIDATION_ERROR`). Node `ThreadPart.poll` / `ThreadPartPoll`; the MCP tools' thread part schemas accept it (they dropped unknown keys before, so a poll would have been stripped); Python docstring.
- **One post, some networks as threads.** In a post that is not a thread, a platform with `postTypeOverrides[platform] = "thread"` and at least two parts in `platformThreadParts[platform]` publishes those parts as its own thread while the other platforms publish the post as usual, for example an X thread and an Instagram Reel from one post. Its parts are measured against its own limit instead of `content`, and the shared media is not checked against it. Documented on `platformThreadParts` in the spec, the Node and MCP descriptions, the platforms guide and the schedule-post skills.

## 2026-11-23 — An Instagram feed video is a Reel

MCP **1.60.2** · Python **0.49.1** · spec

### Changed

- **`feed_video` on Instagram now behaves exactly like `reel`.** Instagram publishes every video post as a Reel, and both post types were already sent the same way. `trialReel`, `graduationStrategy`, `shareToFeed` and licensed music now apply to `feed_video` as well, where they used to be ignored. A `feed_video` post you already send without those fields publishes exactly as before. The spec, the platforms guide, the MCP tool descriptions, the Python docstring and the platform-reference skills say so.

## 2026-11-23 — Hosted connector updates without dropping requests

MCP **1.60.1**

### Fixed

- **The hosted connector at `https://mcp.bulkpublish.com/mcp` no longer drops a request when it updates.** A request that arrived at the moment a new version took over could time out; it is now answered by the outgoing version, which finishes the requests it already has before stopping. Nothing changes for callers.

## 2026-11-21 — Inbox notes, labels, saved replies and mentions over the API; best times to post

Node SDK **1.48.0** · Python **0.49.0** · MCP **1.60.0** · spec + Postman

### Added

- **Internal notes on Inbox conversations.** `POST /api/inbox/conversations/{id}/notes` leaves a note for your team; it is never sent to the other person. Notes now come back inline in `GET /api/inbox/conversations/{id}/messages` with `direction: "note"` and their `author`, and `q` on the conversation list also matches them. Write `@[Display Name](user:USER_ID)` to mention a teammate, who is notified. Node `inbox.addNote()`, Python `inbox.add_note()`.
- **Inbox labels.** Labels gain a third type, `inbox`, on `GET`/`POST /api/labels`. `PUT /api/inbox/conversations/{id}/labels` sets a conversation's labels, each conversation carries `labels`, and the conversation list filters by `labelId` and `labelIds`. Node `inbox.setLabels()` and `LabelType` gains `'inbox'`; Python `inbox.set_labels()`, and `labels.list()` / `labels.create()` take `type`.
- **Saved replies.** `GET`/`POST /api/inbox/saved-replies` and `PUT`/`DELETE /api/inbox/saved-replies/{id}`: reusable answers shared by the workspace, with the placeholders they may contain. Node `listSavedReplies` / `createSavedReply` / `updateSavedReply` / `deleteSavedReply`, Python `list_saved_replies` / `create_saved_reply` / `update_saved_reply` / `delete_saved_reply`.
- **Mentions in the Inbox.** `kind: "mention"`: a post by someone else that mentions one of your accounts, with `url` linking to it when the network provides one. A reply answers that post. Mentions appear only from networks that deliver them on your plan.
- **Best times to post and "compared with usual".** `GET /api/analytics/engagement` takes `bestTimes=1` (published posts grouped by weekday and hour in `tz`, average engagements and impressions per slot, and up to 5 best slots, each holding at least 3 posts; `enoughData: false` when none does) and `vsMedian=1` (each `platformMetrics[]` entry gets `vsMedian {impressions, engagements, basis}`, its figure over the same account's median in the window; `null` means no comparison is possible). Node `EngagementParams.bestTimes` / `vsMedian` with `EngagementBestTimes`, `BestTimeSlot` and `EngagementVsMedian` types; Python `analytics.engagement(best_times=True, vs_median=True)`.
- **MCP: 9 new tools.** `add_conversation_note`, `set_conversation_labels`, `list_saved_replies`, `create_saved_reply`, `update_saved_reply`, `delete_saved_reply`, `get_best_times` (the best weekdays and hours, nothing else), `get_post_metrics_history` (one post's figures over time), and `get_link_analytics` (short-link clicks). `get_engagement_analytics` takes `bestTimes` and `vsMedian`; `list_conversations` takes `kind: "mention"`, `labelId` and `labelIds`; `list_labels` and `create_label` take `type: "inbox"`.
- **The hosted connector at `https://mcp.bulkpublish.com/mcp` serves 9 more tools (46 to 55):** the seven new tools above other than `update_saved_reply` and `delete_saved_reply`, plus `create_schedule` (it already served changing and deleting repeat posts, but not making one) and `bulk_posts`. `https://mcp.bulkpublish.com/mcp/full` and the npm package serve all 91.

### Changed

- **API keys and OAuth apps now see what the app sees in the Inbox**: team notes, labels and mentions are no longer withheld. OAuth apps reach notes, labels and saved replies with the existing `inbox:read` / `inbox:write` scopes; a read-only API key can read them and change nothing.
- The Inbox guide, the SDK READMEs and the MCP README describe all of the above. The MCP README's tool table now marks every tool the hosted connector serves.
- **MCP `bulk_posts` says what each action really does**: `reschedule` moves every post to the same time and turns drafts in the list into scheduled posts (or approval requests for a role that cannot publish), `retry` never touches unconfirmed destinations, and `delete` leaves a post that is mid-publish alone. The behaviour is unchanged; only the description was too thin to use safely.
- **Five new skills** for connectors on the Inbox profile (which `https://mcp.bulkpublish.com/mcp` serves) and the full set: `performance-review`, `best-time-scheduling`, `next-week-plan`, `mention-monitoring` and `saved-replies-library`. Each was written against calls made to a running server. The skill folder READMEs now say the hosted connector serves the Inbox profile.

### Fixed

- **A note or assignment made with an API key now names the key's owner.** Teammates' notifications for an Inbox note or a post or conversation assigned through an API key (and so through the MCP server) showed a blank name. OAuth apps and the app itself were not affected.

## 2026-11-21 — One X allowance per owner, shared by their workspaces

Node SDK **1.47.1**, Python SDK **0.48.1** (documentation only)

### Changed

- **The X allowance included in a plan is now one per owner, shared by every workspace they have on that plan.** It used to be granted again in each workspace. `GET /api/quotas/x-usage` returns the combined use in `budget.usedDcents` and says so with a new `budget.shared: true`; `usage.xApiSpendDcents` on `GET /api/quotas/usage` is the same combined figure. X credits stay per workspace and pay for that workspace's own use beyond the shared allowance.
- **An image description (alt text) sent to X now counts against the X allowance**, at $0.005 per image, which is what X charges for it. It appears as `media_metadata` in the `costs` and per-action breakdowns of `GET /api/quotas/x-usage`.
- **A post to X is retried, not failed, while other posts on the same allowance are being sent and would leave too little for it**, and while the allowance cannot be checked. Both clear within moments and the post goes out on a retry. Only a used-up allowance puts a post on hold.

## 2026-11-21 — `GET /api/channels/{id}/options` says when a channel needs reconnecting

### Changed

- **A channel whose network refuses its stored access now answers `409` with `code: CHANNEL_NEEDS_RECONNECT`** and a message naming the network, instead of a `500` "Could not load options". The channel is also marked as needing a reconnect, as it already was after a failed publish. Any other failure answers as before.

## 2026-11-20 — Hosted MCP server: 14 more tools, safety hints that match what each tool does

MCP **1.59.0**

### Added

- **The hosted connector at `https://mcp.bulkpublish.com/mcp` serves 14 more tools**, the ones people ask for while working on posts: `get_account_analytics`, `get_engagement_analytics`, `get_channel_health`, `get_media`, `update_media` (alt text), `delete_media`, `list_templates`, `list_hashtag_groups`, `list_schedules`, `update_schedule` (pause, resume or change a repeating post), `delete_schedule`, `share_post` and `unshare_post` (a review link for one post), and `create_label`. Every tool keeps its existing name and arguments. `https://mcp.bulkpublish.com/mcp/full` and the npm package already serve every tool; the changes below apply to them too.

### Changed

- **Safety hints now say "destructive" wherever a tool can do something that cannot be taken back in any of its modes**, so Claude and ChatGPT ask before calling it: `create_post` (a scheduled post publishes on its own, and `deleteMediaAfterPublish` removes the files once it does), `create_schedule` and `create_rss_feed` (they publish on their own), `reject_post` (it cancels a pending approval), `update_conversation` (it replaces the status or assignee), and `share_post` (`regenerate` stops the old link working, so it is also no longer marked idempotent; it is marked as reaching outside the workspace, since anyone with the link can open the post).
- **`get_channel_health` describes what it really does.** It checks the connection live with the network, renews an expired token when it can, and marks a channel that the network refuses as needing reconnection; on X it uses the workspace's monthly X read allowance. It is no longer marked read-only.
- **Refusals no longer end with an upgrade suggestion.** An error still says why the call failed, including which plan a feature is on. A network's own advice (for example Hashnode's about its billing) is kept. The Inbox and comment skills now name the plans that include a feature instead of suggesting an upgrade.

### Fixed

- **`delete_media` said it detaches the file from posts.** It does not: posts that used it keep a small preview, and a draft or scheduled post that still uses it will fail to publish. The description now says so.
- **`get_media` said it returns labels.** It does not; the description now lists what it returns.

## 2026-11-20 — Read-only API keys

Node SDK **1.47.0** · Python **0.48.0** · MCP **1.58.1** · spec + Postman

### Added

- **Read-only API keys.** When you generate a key on the API page you now choose its **Access**: **Full access** (the default, and what every existing key is) or **Read-only**. A read-only key can read posts, schedules, RSS feeds, labels, templates, hashtag groups, review links, calendar notes, media, analytics, quota usage, channels and channel sets, and the Inbox, and nothing else. A change is refused with `403 INSUFFICIENT_SCOPE`, or `403 FORBIDDEN` on surfaces it may not reach at all, even to read: account administration (team, organizations, billing, API keys, webhooks) and channel settings. Reads that fetch live data from a network (mention search, the channel health check) still work and, on X, count against the X read allowance. It reaches exactly what an OAuth token holding every `:read` scope reaches. Use it for reports, dashboards, spreadsheets and agents that should only look.
- **`access`** (`"full"` or `"read_only"`) on each key in `GET /api/api-keys` and on the `POST /api/api-keys` request and response. In the spec, the Postman request, `ApiKeyInfo` / `CreateApiKeyParams` / `CreateApiKeyResponse` and the new `ApiKeyAccess` type in Node, and `ApiKey` in Python.

### Changed

- **`capabilities` on `GET /api/channels`** now reflects the credential as well as the team role: a read-only key, or an OAuth token without `posts:write`, reports `canCreatePosts`, `canPublishPosts` and `canApprovePosts` as `false`. The MCP `list_channels` description, its output schema, the server instructions and the manage-channels skill say so, so an assistant on a read-only key knows not to try a write.

### Fixed

- **The authentication guide showed creating and revoking keys with curl and an API key.** Both are refused with `403`: keys are created and revoked in the app only, so a leaked key can never mint itself a replacement. The guide, the spec and the `createApiKey` docs in Node now say so, and the spec documents `expires_in_days`, which it had left out.
- **Node `listApiKeys()` returned an array typed as `{ keys: ApiKeyInfo[] }`**, so `.keys` was always `undefined`. It is now typed `ApiKeyInfo[]`, which is what the server has always sent. Code that read `.keys` never worked; read the array directly.
- **Python `ApiKey` described fields the server does not send** (`id` as a string, `prefix`). It now matches the list response: `id` (int), `name`, `keyPreview`, `access`, `lastUsedAt`, `expiresAt`, `isActive`, `createdAt`. The `list_api_keys()` example printed `key['prefix']`, a `KeyError`; it now prints `keyPreview` and `access`.

### Deprecated

- **Node `createApiKey()` / `deleteApiKey()` and Python `create_api_key()` / `delete_api_key()`** (sync and async). Both routes only accept a signed-in session in the app, so these always failed with `403` for an SDK client. They are kept so existing code still builds and imports; Python now also emits a `DeprecationWarning`. They will be removed in the next major version (Node) and in 1.0 (Python).

## 2026-11-19 — MCP server: protocol 2026-07-28, tasks for long uploads and publishes, a check before a risky retry

MCP **1.58.0**

### Changed

- **MCP server:** answers clients on MCP protocol revision 2026-07-28 as well as every earlier revision (2024-11-05 through 2025-11-25), over both stdio and the hosted server. Clients that connect the older way see exactly the tools, descriptions, schemas and panels they saw before; nothing to change on your side. The hosted server card lists 2026-07-28 among its supported protocol versions.

### Added

- **MCP tasks:** on protocol 2026-07-28, a client that supports tasks gets `upload_media` and `publish_post` back as a task it can check on, instead of waiting on the call. As a task, `publish_post` also waits for your channels to finish and returns the post's final status (published, partial or failed), not just "queued". Cancelling stops the wait; publishing itself carries on. Every other client, and every other tool, answers exactly as before.
- **MCP `retry_post`:** when a retry is refused because a platform never confirmed the original post (it may already be live), assistants that support tasks and confirmation forms now ask you to check the account instead of returning the error. Only "it is not live" retries it; anything else retries nothing. Every other retry answers exactly as before, so automated retries are unchanged, and passing `republish: true` still retries without asking. `publish_post` itself never asks for confirmation.

## 2026-11-19 — Instagram carousels of up to 20, an AI info label for Instagram and Threads, two analytics tools

Node SDK **1.46.2** · Python **0.47.2** · MCP **1.57.0** · spec + Postman

### Added

- **`platformSpecific.instagram.isAiGenerated` and `platformSpecific.threads.isAiGenerated`** (boolean). `true` shows the platform's "AI info" label, a self-disclosure that the post contains AI-generated content. Instagram: feed photos, videos, Reels and carousels (not Stories, where Meta documents no support), set on the carousel itself rather than its items. Threads: text, image, video and carousel posts, and every part of a thread. Only `true` is sent; `false` or leaving it out adds no label, and either platform may still label a post on its own. A non-boolean is refused with `400 VALIDATION_ERROR`. In the spec, the Postman bodies, the Node and Python docs, the MCP `create_post` / `update_post` schemas and prompts, the platform guide and the platform-reference skill. Facebook has no documented equivalent, so it is not offered there.
- **MCP `get_account_analytics`** (`GET /api/analytics/account`: daily followers, impressions, reach and profile views per channel) **and `get_engagement_analytics`** (`GET /api/analytics/engagement`: likes, comments, shares, views and reach across posts, per platform and per day, with a ranked top-posts list). Both read-only, in the `full` profile; the local server now serves 82 tools. The `core` and `inbox` profiles are unchanged apart from the new optional `isAiGenerated` fields.

### Changed

- **Instagram carousels take 2 to 20 items**, images, videos or a mix (it was 10). The platform guide, the media-uploads table, the MCP prompt and the skills say so.

### Fixed

- `PATCH /api/posts/{id}`: `recurringScheduleId` must be a repeat schedule in your organization (another id is `422 VALIDATION_ERROR`) and a positive integer or `null` (`400 VALIDATION_ERROR`). The spec, the Postman responses and the MCP `update_post` description say so; the `400` also names `assignedUserId`'s type check, which was already enforced.
- TikTok `sendToDrafts`: a video draft carries no caption, and TikTok may show its own default description on it until the creator replaces it. In the spec, the Node and Python docs, the MCP schema and the skills.

## 2026-11-19 — TikTok privacy: the default is documented, and the listed values are right

Node SDK **1.46.1** · Python **0.47.1** · spec

### Fixed

- **The Node and Python docs listed TikTok privacy values the API refuses.** `platformSpecific.tiktok.privacyLevel` was described as `SELF_ONLY|PUBLIC|FRIENDS`; `PUBLIC` and `FRIENDS` are rejected with `400 VALIDATION_ERROR`. The values are `PUBLIC_TO_EVERYONE`, `MUTUAL_FOLLOW_FRIENDS`, `FOLLOWER_OF_CREATOR` and `SELF_ONLY`.
- **What happens when it is left out is now stated everywhere.** A TikTok post with no privacy level (the field left out, or `null`) is published as `PUBLIC_TO_EVERYONE`; an empty string is refused with `400 VALIDATION_ERROR`. This has always been the behaviour; the spec now gives it as the field's `default`, and the Node and Python docs say so. Pass `SELF_ONLY` to keep a post private. The MCP tool already described it, so it is unchanged.
- The spec's `POST /api/posts` `platformContent` description says which text each platform's character limit is measured against: its own override when it has one, `content` otherwise.

## 2026-11-18 — MCP create_post no longer spends API calls looking up media

MCP **1.56.1**

### Fixed

- **`create_post` with `mediaFileIds` no longer makes one extra API call per attached file.** Before checking a post against each platform's media rules, it looked up every file with `GET /api/media/{id}`, and each lookup counted toward the daily API allowance. On a plan with 10 calls a day, uploading five photos (two calls each) and then creating a post ran out during the lookups, so the post was never created. The file types now come from the upload, finalize, get and list results the server has already received, so the check costs nothing. When a file was not seen that way (for example, it was uploaded in an earlier session), the server skips its own check and the API's media check when the post is created decides.
- **Any refusal is now reported as the API's own message.** A failed lookup used to be reported as `Media ID ___ not found` whatever the cause, including `429 DAILY_QUOTA_EXCEEDED`, while the file existed. With the lookups gone, a quota refusal now reads `Daily API quota exceeded (11/10). Resets at midnight UTC.`

## 2026-11-16 — Per-platform media on repeat schedules; template format without threads

Node SDK **1.46.0** · Python **0.47.0** · MCP **1.56.0** · spec + Postman

### Added

- **`platformMediaFileIds` on repeat schedules** (`POST /api/schedules`, `PUT /api/schedules/{id}` and the `Schedule` response), with the same shape and meaning as on posts: which of the schedule's `mediaFileIds` each platform gets, and every run's post carries the same choice. Every id must also be in `mediaFileIds`, otherwise `400 VALIDATION_ERROR`. On update, sending it replaces the stored choice; if it is left out while `mediaFileIds` changes, files no longer attached drop out of each list, and a platform left with none of them goes back to all of them. Node `CreateScheduleParams` / `UpdateScheduleParams` / `RecurringSchedule`, the Python `schedules.create` / `schedules.update` docs and `Schedule` type, the MCP `create_schedule` / `update_schedule` inputs, and the scheduling guide carry it.
- A post created with `repeatSchedule` copies its `platformMediaFileIds` onto the schedule (described on the Node field and the MCP `repeatSchedule` input).

### Changed

- **A template's `postFormat` no longer accepts `thread`**; it is one of `post`, `video`, `reel`, `story`, `carousel`, and `thread` is refused with `400`, because a template cannot keep thread parts. Node `TemplatePostFormat`, the Python docs, the MCP enum and the content-organisation skill follow.
- **`POST /api/templates` refuses empty text when the setup sent holds nothing** (for example only `channelIds: []`): `400 "content is required"`. The Node, Python and MCP descriptions say so.
- The post `platformMediaFileIds` descriptions add that Instagram's `userTags` `mediaIndex` keeps counting `mediaFiles`, and TikTok's `photoCoverIndex` counts the images in TikTok's own list.

## 2026-11-16 — Per-platform media on posts; templates that keep a post setup

Node SDK **1.45.0** · Python **0.46.0** · MCP **1.55.0** · spec + Postman

### Added

- **`platformMediaFileIds` on posts** (`POST /api/posts`, `PUT /api/posts/{id}`, and every post response): which of the post's `mediaFiles` each platform publishes, keyed by platform, e.g. `{ "instagram": [12, 14], "x": [12], "linkedin": [] }`. A platform that is not listed publishes all of `mediaFiles`, in order, exactly as before. A listed platform publishes exactly the files in its list, in that order; an empty list publishes it without media. Every id must also be in `mediaFiles`, otherwise `400 VALIDATION_ERROR`, and each platform's media limits are checked against its own list. On update, sending it replaces the stored choice; if it is left out while `mediaFiles` changes, files no longer attached drop out of each list, and a platform left with none of the files it named goes back to all of the post's media. Thread posts ignore it. Node `CreatePostParams` / `UpdatePostParams` / `Post`, Python `posts.create(platform_media_file_ids=…)` / `posts.update(…)` and `Post`, and the MCP `create_post` / `update_post` inputs carry it; the platforms guide has a new Per-Platform Media section.
- **Caption templates can keep a post setup.** `POST /api/templates` and `PUT /api/templates/{id}` accept six optional fields: `channelIds`, `postFormat` (`post`, `video`, `reel`, `story`, `carousel`, `thread`), `postTypeOverrides`, `mediaFileIds`, `platformMediaFileIds` (ids must be among the template's `mediaFileIds`) and `platformContent`. On update, `null` clears one. Channels and media must belong to the workspace (`403` otherwise), and sending any of them on a `first_comment` template is a `400`. A file a template uses is kept in the media library. Node `templates.create` / `templates.update` (new `TemplateSetup`, `TemplatePostFormat`, `TemplateMediaFile` types), Python `templates.create` / `templates.update` (on update, passing `None` clears a field; leaving it out keeps it), and the MCP `create_template` / `update_template` tools take them.
- **Template responses include `media`**: the template's files that are still in the media library, in its order, each with `id`, `originalUrl`, `thumbnailUrl`, `fileName`, `mimeType`, `sizeBytes`, `width`, `height`, `duration` and `altText`.

### Changed

- **`content` is no longer required on `POST /api/templates`** when a caption template sets any of the setup fields above. Node and Python make it optional; MCP `create_template` too.
- Template descriptions no longer say templates are text only. Per-platform publish options (`platformSpecific`) still belong to the post.

## 2026-11-16 — Empty thread parts are left out when a thread publishes

Node SDK **1.44.8** and MCP **1.54.2** (descriptions only)

### Changed

- **A thread part with neither text nor media is left out when the thread publishes.** No network accepts an empty segment, so a blank part used to fail its network after the parts before it were already live. It is now skipped and the rest of the thread publishes in order. The `threadParts` descriptions in the API reference, the Node SDK and the MCP server say so. No request or response shape changed.

## 2026-11-13 — Tumblr link blocks are no longer shortened

MCP **1.54.1** (descriptions only)

### Changed

- **Tumblr `link` is no longer sent as a short link.** Tumblr builds the link block's card from the address it is given and labels it with that address's site, so a short link could show our domain instead of yours. It now goes straight to your site, with the workspace's automatic UTM tags when those are on, the same as Pinterest `link` and Google Business `ctaUrl` / `redeemOnlineUrl`. Snapchat `link` is still sent as a short link.
- **Snapchat `linkStickerText` and `linkStickerPosition` are ignored without a `link`**, not refused. The field descriptions said "Needs link"; they now say so.

## 2026-11-13 — X posts take up to 20 images

Node SDK **1.44.7** (README only)

### Changed

- **X allows 20 images per post, up from 4.** The API now accepts up to 20 images on an X `tweet`, and on each part of an X thread. One video per post and no mixing of images with video are unchanged. The Node SDK README, the media uploads guide and the platform reference skill say so. No request or response shape changed.

## 2026-11-11 — MCP server: discovery documents, a setup page, and fuller output descriptions

MCP **1.54.0**

### Added

- **MCP Server Cards:** `GET /mcp/server-card` and `GET /mcp/full/server-card` describe each endpoint in the standard Server Card format (name, version, description, website, icon and the address to connect to), so a client or directory can read who the server is before connecting. Cards do not list tools; those are still read after sign-in.
- **AI Catalog:** `GET /.well-known/ai-catalog.json` on `mcp.bulkpublish.com` and on `www.bulkpublish.com` points at both cards.
- **Setup page:** opening `https://mcp.bulkpublish.com/mcp` (or `/mcp/full`) in a browser now shows how to connect from Claude, ChatGPT, Cursor, Grok and other MCP clients, instead of an error. Only a browser sees it: a request that asks for an event stream or JSON, which is every MCP client request, is handled exactly as before.

### Changed

- **Output fields are described in full.** Results that carried nested objects described only in passing now declare and describe them: each destination of a post (`postPlatforms`), its labels and its author, approver and assignee; the `latest` and `history` figures and `totals` of `get_post_metrics`; the `capabilities` of `list_channels`; `byPlatform`, `byDay`, `previous` and `previousWindow` of `get_analytics`; media file details; the TikTok `info` of `get_channel_options`; and the conversation, message and comment results. Posts also document `updatedAt`, `rejectionReason`, `publishWhenApproved` and `platformContent`, which were already returned.
- The older card at `/.well-known/mcp/server-card.json` is unchanged apart from one added field, `remotes`.

No tool, input, description, annotation or capability changed, the responses themselves are unchanged, and no output field became required: every added field is optional and results may still carry fields the schema does not list.

## 2026-11-10 — MCP server: handshake metadata and complete input descriptions

MCP **1.53.0**

### Added

- **Server metadata in the handshake:** a display title (`BulkPublish`), a one-line description, the website link and a scalable icon, so clients and directories can show the server properly. The identifier `bulkpublish` is unchanged.
- **Server instructions:** a short note sent on connection that tells an assistant where to start (`list_channels`), the order to create a post in, and to confirm before `publish_post`.
- **Descriptions for every `create_post` / `update_post` input** that had none: each platform under `platformContent` and `postTypeOverrides`, and the YouTube, Pinterest, Google Business Profile and TikTok options, `shareToStory`, Threads `quotePostId`, and the Discord embed colour and poll `multiselect`.

### Changed

- **Analytics opens beside the conversation in Claude:** the analytics panel asks Claude to open in the side panel without a click, matching its full-screen preference in ChatGPT. Where the side panel is not available it stays in the conversation.
- The handshake now reports the package version instead of a fixed `1.0.0`.
- ID inputs say which tool supplies them (`list_channels`, `list_posts`, `list_labels`).
- The post `status` output description lists `publishing`, which `approve_post` and `publish_post` can return.
- **Output fields are described** on every tool, so an assistant can tell what each returned value is for, and five tools (`upload_media`, `get_queue_slot`, `get_channel_options`, `view_channels`, `finalize_media_upload`) now say what they return. The post result also documents `threadParts`, `threadMediaFiles` and `recurringSchedule`, which `get_post` already returned.
- **ChatGPT panels:** each panel carries a short description for the model and a status line while it loads and when it is ready.

### Fixed

- **Output schemas name the fields actually returned:** `list_channels` rows carry `id`, `isActive` and `needsReconnect` (not `channelId` / `active`); `list_media`, `upload_media` and `finalize_media_upload` files carry `fileName` and `originalUrl` (not `filename` / `url`). The responses themselves are unchanged.
- **Results no longer fail in clients that check them strictly:** the output schemas said no fields beyond the listed ones were allowed, while results such as `get_post` carry more. A client that validates results against the schema refused calls that had succeeded. The schemas now allow additional fields.
- Each panel resource now has a standard description.
- **Panels respect the host's safe area:** when the app showing a panel reports that part of an edge is covered (a phone's navigation bar, the chat box over a full-screen panel, the conversation beside a side panel), the panel pads itself so its buttons stay reachable. Nothing changes where no inset is reported.
- **ChatGPT panel domain** is sent as a full origin (`https://bulkpublish.com`) instead of a bare hostname, the form OpenAI's reference and submission scan expect. The host is unchanged.

No tool, input, annotation or capability changed, and no output field became required: only descriptions, handshake metadata and ChatGPT-only panel metadata.

## 2026-11-09 — Snapchat: link sticker, on-screen text and Story length

MCP **1.52.0** · Node SDK **1.44.6** · Python SDK **0.45.5**

### Added

- **Snapchat Story and Spotlight options** under `platformSpecific.snapchat.<channelId>`: `link` (a full http(s) URL, opened from a link sticker on the snap), `linkStickerText` (up to 40 characters, one line, no emoji), `linkStickerPosition` and `overlayPosition` (`top`, `middle` or `bottom`), and `overlayText` (on-screen text, up to 250 characters, no emoji). A video carrying a link or on-screen text must be vertical (9:16); photos of any shape work. Saved Stories ignore all of them.
- **Links in post options are tracked like caption links** when link tracking is on for the post. Snapchat `link` (not on a Saved Story) and Tumblr `link` are sent as short links, so their clicks are counted in the Links report; if Snapchat refuses the short link, the post is published with the link as written. Pinterest `link` and Google Business `ctaUrl` / `redeemOnlineUrl` are never shortened and still point straight at your site, because Pinterest may block links that redirect. All of them get the workspace's automatic UTM tags when those are on, like caption links. Stored values always stay as written.
- **Snapchat `storyDurationDays`** (Story only): `1` (24 hours, the default), `2`, `3` or `7`.
- Invalid values are refused with `400 VALIDATION_ERROR` when the post is saved, whatever its post type. Sticker text and position without a `link` are ignored, not refused. The MCP `create_post` / `update_post` schemas, the OpenAPI spec, the Postman collection, the SDK docs and the platform-reference skill describe all six.

### Changed

- **Snapchat `saveToProfile` is deprecated.** It is still accepted but has no effect: Snapchat no longer lets an app choose whether a Spotlight is saved to the profile, so nothing is sent for it.

## 2026-11-05 — Auto-connect (enterprise-managed authorization) on the hosted server

MCP **1.51.0**

### Added

- **Hosted MCP server:** organizations can connect their members without each person signing in. The server accepts an identity assertion from the customer's Claude organization or identity provider at its token endpoint (`grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer`, the MCP `io.modelcontextprotocol/enterprise-managed-authorization` extension) and returns an access token for that member of the BulkPublish workspace that trusts the issuer. The workspace owner sets this up under API → MCP Auto-connect in BulkPublish. Access tokens from this grant last up to an hour and come with no refresh token; the client renews them with a new assertion. Off unless the server runs with `MANAGED_AUTH=on`.
- **Hosted MCP server:** Client ID Metadata Documents. A client whose `client_id` is an https URL (Claude's is `https://claude.ai/oauth/mcp-oauth-client-metadata`) is described by the document at that URL instead of registering. Only public clients are accepted. While auto-connect is on, the authorization-server metadata lists `client_id_metadata_document_supported: true` and the jwt-bearer grant; everything else in it is unchanged.
- **MCP server:** `npm test` (Node's test runner): the token-endpoint handler, the metadata additions and metadata-document parsing.

### Fixed

- **Hosted MCP server:** the sign-in form now accepts a loopback redirect on any port (RFC 8252), as the authorize step already did. A native client that registers `http://localhost/callback` and listens on a random port reached the form and was then refused.

### Unchanged

- Dynamic client registration, the authorization-code and refresh grants, and tokens already issued work exactly as before, with the feature on or off. Tools, prompts, resources and their schemas are unchanged.

## 2026-11-03 — MCP prompts; skills from one source

MCP **1.50.0** · Node **1.44.5** · Python **0.45.4**

### Added

- **MCP server:** 88 prompts, listed in an MCP client's prompt or slash menu: drafting, scheduling, publishing, threads, carousels, polls, reposts and stories; a guide per platform for all 15 platforms; editing, rescheduling and fixing failed posts; the approval queue; reports; comments and the Inbox; media; labels, templates, hashtag groups and calendar notes; recurring schedules and RSS feeds; client review and connect links. Each prompt is listed only when the server serves every tool it needs, so the hosted server lists 64, the `inbox` profile 70 and `full` 88. The full list is in the MCP server README.
- **MCP server:** the hosted server card lists the prompts.
- **Skills:** one source, `skills/src`, now generates every published skill set: `core-profile-skills` (the ChatGPT plugin), `inbox-profile-skills`, `social-media-content-skills`, and the AI toolkit's `skills/` folder (the Claude Code, Cursor and Gemini plugins). The copies had drifted apart, each with fixes the others lacked. `npm run build:skills` writes them; `npm run check:skills` fails on a copy that differs from the source.
- **Skills:** eight new ones. On every profile: `fix-failed-posts`, `manage-scheduled-posts`, `post-approvals`, `video-publishing` and `recurring-posts`. On the full profile: `content-organisation` (labels, templates, hashtag groups, calendar notes, channel sets) and `client-review-and-connect`. `rss-to-social` now carries the full feed reference. The core set grows from 22 to 27 skills and the full set from 24 to 33.
- **Skills check:** it now runs on all three profiles and compares skill text with the server's schema. It fails on a post type `postTypeOverrides` does not accept (in prose, JSON or a table), on a parameter a tool does not take, and on claims that were once true and are not any more. The prompt check runs the same rules on every rendered prompt.

### Fixed

- **Skills:** the TikTok post type is `photo_slideshow` (one table said `slideshow`, so a post built from it was refused); TikTok privacy defaults to `PUBLIC_TO_EVERYONE`, not `SELF_ONLY`; TikTok takes images as a slideshow, so it is no longer described as video-only. Post-type tables are generated from `create_post`'s schema, which adds the types several platforms were missing (X `video` and `repost`, Bluesky `video` and `repost`, Threads and Mastodon `repost`) and drops a Threads `thread` type that does not exist (a chain is `postFormat: "thread"`).
- **Skills:** the core set was written when the hosted server had 20 tools. It now uses `approve_post`, `reject_post`, `get_channel_options` and `update_channel`, which core serves, instead of saying approvals and board lookups cannot be done from there.
- **Skills:** `check-quota` no longer quotes a table of plan limits (it was two plan changes old and had no Lifetime column); it reads the live figures from `get_quota_usage`. X is no longer said to allow 25,000-character posts.
- **RSS feeds, everywhere:** a feed is checked every 60 minutes on Free and Lifetime, 30 on Pro and 15 on Business, and the number of feeds is capped by plan (1, 3, 10, 50; one more is 403 `QUOTA_EXCEEDED`). The OpenAPI tag, the Postman collection, the Node and Python SDK docs, the `list_rss_feeds` / `create_rss_feed` tool descriptions and the prompts said every 15 minutes and 20 feeds, with a 400.
- **MCP server, prompts, skills:** `delete_post` was described as taking only draft and failed posts. It takes any post except one that is publishing right now (409 `PUBLISH_IN_PROGRESS`). Deleting removes the post from BulkPublish only: a published post stays live on the platforms and its stats here go with it, and deleting a post made by a repeat schedule switches that schedule off. The tool description, the `delete_posts` prompt and the `fix-failed-posts`, `manage-scheduled-posts` and `recurring-posts` skills now say so.
- **Prompts:** `reschedule_post` says a new time must be in the future: `update_post` refuses a past one, unlike `create_post`, where a past time publishes at once.
- **MCP server:** `create_post` no longer refuses TikTok photo slideshows. It used to demand a video for every TikTok destination, although the API publishes 1 to 35 images as a slideshow. It now accepts images with `postTypeOverrides.tiktok = "photo_slideshow"` and refuses a slideshow that includes a video or more than 35 images. Images with no TikTok post type are still refused, because the API treats a TikTok post with no type as a video; the error now says to set `photo_slideshow`. The `create_post` description says the same.

### Unchanged

- Apart from the `create_post`, `list_rss_feeds` and `create_rss_feed` descriptions above, tools, their schemas and descriptions, resources and the interactive panels are byte-identical to 1.49.1 in every profile (`check:parity`). The server now also declares the `prompts` capability. Listing and reading prompts needs no sign-in, like listing tools; calling a tool still does.

## 2026-11-01 — Read one schedule by id; the schedule list is capped

Node SDK **1.44.4** · Python SDK **0.45.3** · MCP **1.49.1** (same release as the entries below)

### Added

- **`GET /api/schedules/{id}`:** returns one recurring schedule, in the same shape as a list item. 404 for a schedule that does not exist or belongs to another workspace. Same access as the list (API keys, and OAuth with `posts:read`).
- **Node SDK:** `schedules.get(id)`.
- **Python SDK:** `schedules.get(schedule_id)` and its async version.

### Changed

- **`GET /api/schedules`:** returns at most 500 schedules, newest first. A workspace with more gets the 500 most recently created; it used to return every schedule. Read any one with `GET /api/schedules/{id}`.
- **SDKs and MCP:** the `schedules.list()` / `list_schedules` docs say so.

## 2026-11-01 — Labels list is capped; link totals count every link

Node SDK **1.44.4** · Python SDK **0.45.3** · MCP **1.49.1** (same release as the entries below)

### Changed

- **`GET /api/labels`:** returns at most 500 labels, sorted by name with `id` breaking ties. A workspace with more gets the first 500 alphabetically; it used to return every label.
- **`GET /api/analytics/links`:** `totalClicks` and `totalLinks` (and `previous` with `compare=1`) now count every tracked link in the window. They used to be summed from `links`, which stops at the 2000 most-clicked, so a period with more than 2000 links reported low totals. `links` itself is unchanged; `totalLinks` greater than its length means it was capped.
- **SDKs and MCP:** the `labels.list()` / `list_labels` and `analytics.links()` docs say so.

## 2026-11-01 — Bulk post actions take at most 100 posts; disconnected channels are capped

Node SDK **1.44.4** · Python SDK **0.45.3** · MCP **1.49.1** (same release as the entries below)

### Changed

- **`GET /api/channels?active=false`:** returns every active channel plus at most 100 disconnected ones, the most recently updated first. It used to return every disconnected channel the workspace ever had. The default (`active=true`) is unchanged and still returns every active channel.
- **`POST /api/posts/bulk`:** `postIds` takes at most 100 posts per request. More than 100 is refused with 400 `VALIDATION_ERROR` and nothing is changed; send a larger selection in batches of 100. The spec now states `minItems: 1` and `maxItems: 100`.
- **MCP `bulk_posts`:** `postIds` is checked for 1 to 100 entries before the request is sent.
- **Node SDK:** `posts.bulk()` docs state the limit, and `BulkPostResponse` gains `skippedInProgress` (returned by `delete`).
- **SDKs and MCP:** the `channels.list()` / `list_channels` docs state the disconnected-channel cap. The Python docstring also said `active=False` returned only inactive channels; it returns active ones too, and now says so.
- **Python SDK:** `posts.bulk()` docs state the limit. `BulkOperationResult` now describes the response the endpoint actually returns (`success`, `action`, `affected`, plus `skippedInProgress` for `delete` and `scheduledAt` for `reschedule`); it used to list `success`/`failed`/`errors` counts the endpoint never sent.

## 2026-11-01 — Review links and client connect links are paged

Node SDK **1.44.4** · Python SDK **0.45.3** · MCP **1.49.1** (same release as the calendar-notes entry below)

### Changed

- **`GET /api/review-links` and `GET /api/client-connect-links`:** paged. They return 50 links per page by default (`limit` up to 100, `page` from 1) and now include `page`, `limit` and `total`, where `total` counts every link. Previously each returned every link in one response; a caller that relied on that should keep requesting the next page while `page × limit < total`.
- **Node SDK:** `reviewLinks.list()` and `clientConnectLinks.list()` take optional `{ page, limit }` and return the response's `page`, `limit` and `total`.
- **Python SDK:** `review_links.list()` and `client_connect_links.list()` (and their async versions) take optional `page` and `limit`. Called with neither, they still return every link, fetching the pages for you; with either, they return that one page.
- **MCP:** `list_review_links` and `list_client_connect_links` take optional `page` and `limit`.

## 2026-11-01 — Calendar notes and post history state their limits

Node SDK **1.44.4** · Python SDK **0.45.3** · MCP **1.49.1**

### Changed

- **`GET /api/calendar-notes`:** returns at most 1000 notes, earliest first. A range holding more returns the first 1000; request a narrower range to see the rest.
- **`POST /api/calendar-notes`:** a workspace may keep up to 5000 calendar notes. Beyond that the request is refused with 400 `LIMIT_REACHED`; delete old notes to add more.
- **`GET /api/analytics/post-history`:** returns at most one snapshot per destination per hour (the latest in that hour), so a series holds at most about 770 points. Posts that were not refreshed by hand keep every point they had.
- **SDKs and MCP:** the calendar-note and post-history docs say so.

## 2026-10-30 — X credit top-ups state a processing fee

Spec only; no SDK or MCP change.

### Changed

- **`POST /api/quotas/x-credits/checkout`:** `amountCents` is now the X usage to buy. Checkout charges it plus a processing fee (for example $0.72 on $5, $1.59 on $20), and the credit balance grows by `amountCents`. The response adds `creditCents`, `feeCents` and `totalCents`; `url` and `checkoutId` are unchanged.

## 2026-10-29 — A published channel cannot be dropped from a post

Node SDK **1.44.3** · Python SDK **0.45.2** · MCP **1.49.0**

### Changed

- **`PUT /api/posts/{id}`:** a `channels` list that leaves out a channel the post has already gone out on (destination status `published`, `publishing`, `processing` or `unconfirmed`) is refused with 400 `CHANNEL_ALREADY_PUBLISHED`, and nothing is saved. `error.channelIds` lists the channels concerned. Before, the channel was dropped and with it the record of the live post's link and metrics, while the post stayed up on the platform. Draft and scheduled channels, and failed ones, can still be removed as before.
- **SDKs and MCP `update_post`:** the `channels` docs say so.

## 2026-10-29 — Edit a post's channels from the MCP server

MCP **1.49.0**

### Added

- **MCP `update_post`:** `channels` (the full list the post should target, so a channel can be dropped from or added to a scheduled post), `platformContent`, `postFormat`, `threadParts`, and `assignedUserId` / `recurringScheduleId` (sent as a separate PATCH, after the save when both kinds are in one call). Every field the update endpoint documents is now reachable.
- **MCP `create_post`:** `platformThreadParts`, `deleteMediaAfterPublish`, `repeatSchedule`, and the auto-plug / auto-repost options.
- **MCP `list_posts`:** `labelIds`, `labelMode` and `recurring` filters.
- **MCP `list_post_comments`:** `reactionsLimit`.
- **MCP `update_channel`** (new): turn an X channel's analytics sync or direct-message/reply reading on or off. There is deliberately no tool to remove a channel.
- **Hosted `core` profile** grows from 20 to 26 tools: `list_labels`, `get_channel_options`, `approve_post`, `reject_post`, `list_post_comments` (moved from `inbox`, so `inbox` is now 32) and `update_channel`. `list_labels`, `get_channel_options`, `approve_post` and `reject_post` now declare output schemas.

### Compatibility

Additive only: no tool removed or renamed, no parameter removed, no parameter made required. Existing calls send exactly what they sent before.

## 2026-10-27 — Free plan limits updated

Free plan limits updated: 10 API requests/day, 3 pending scheduled posts, 1 post/day. Lifetime, Pro and Business are unchanged. The API usage description, the authentication and rate-limits guides and the README now state the new Free figure.

## 2026-10-24 — npx starts the server again

MCP **1.48.2**

### Fixed

- **MCP server:** `npx @bulkpublish/mcp-server` (and the `bulkpublish-mcp` command) exited straight away without starting. Running `node dist/index.js` was unaffected.
- **MCP `upload_media` (hosted):** a link that redirects up to 20 times is followed again, as before 1.48.0.

## 2026-10-24 — Tool descriptions match what each server offers

MCP **1.48.1**

### Fixed

- **MCP `create_post` / `update_post`:** on the hosted server's shorter tool set, option descriptions no longer tell the assistant to look values up with tools that set does not include. The full tool set keeps those pointers.
- **MCP `create_post`:** its usage hint now says plainly that it never publishes; `publish_post` does.
- **MCP `moderate_comment`:** the plan note now says replying to and moderating comments is on every plan except Free (it previously spoke only of replies).

## 2026-10-24 — ChatGPT file attachments in upload_media; a hosted endpoint with every tool

MCP **1.48.0**

### Added

- **MCP `upload_media`:** a `file` input for files you attach in ChatGPT, or that ChatGPT creates while working. ChatGPT fills it in; other assistants keep using `url` or `filePath`, unchanged. A file with no type is recognised from its contents (images, videos and PDFs).
- **Hosted server:** `https://mcp.bulkpublish.com/mcp/full` serves every tool, with the same sign-in as `/mcp`, which keeps the shorter set listed in the ChatGPT and Claude directories. The Claude Code plugin now connects here instead of installing the npm package.

### Fixed

- **Hosted server:** `upload_media` with `filePath` now refuses, explaining that it only works when the server runs on your own computer. On the hosted server that path pointed at our machine rather than yours, so it could never have uploaded your file.

## 2026-10-22 — TikTok drafts get their link once posted

Node SDK **1.44.2** · Python SDK **0.45.1** · MCP **1.47.1**

### Changed

- **TikTok `sendToDrafts`:** a draft's destination still becomes `published` with no `platformUrl` when TikTok delivers it. For about a week afterwards we check whether the creator has posted it from the TikTok app; once they have, `platformPostId` becomes the TikTok video id, `platformUrl` is filled in and analytics are collected. Descriptions updated in the spec, both SDKs and the MCP tool schema; no shape change.

## 2026-10-20 — Node SDK: compare on link analytics

Node SDK **1.44.1**

### Fixed

- **Node SDK:** `analytics.links()` now accepts `compare: '1'`, which returns `previous` and `previousWindow` for the equal-length window before `from` (ranges of 15 days or fewer). The Python SDK already took it.

## 2026-10-12 — X budget renews on the billing date

### Changed

- **`GET /api/quotas/x-usage`:** the monthly X budget now renews on the workspace's billing date instead of the 1st (still the 1st for a workspace without one, such as Free), and `budget.resetsAt` reports that date. A post the budget cannot cover is held for up to 24 hours, published as soon as credits cover it, and only then fails. Response shape unchanged; no SDK release needed.

## 2026-10-09 — More post options on every platform, documents for LinkedIn, comment moderation on Threads and Facebook

Node SDK **1.44.0** · Python SDK **0.45.0** · MCP **1.47.0**

### Added

- **X:** `platformSpecific.x.poll`, `quoteId`, `communityId` and `shareWithFollowers`. A poll cannot be combined with media or `quoteId`.
- **Bluesky:** `replyAllow`, `allowQuotes`, `quoteId`, `langs` and `contentLabel`.
- **Mastodon:** `poll`, `sensitive` and `quoteId`.
- **Threads:** `replyControl`, `pollOptions` and `linkAttachment`.
- **Instagram:** `userTags`, `shareToFeed` (Reels) and `locationId`.
- **Facebook:** `textFormatPresetId`, a coloured background for a short text post on a Page.
- **TikTok:** `sendToDrafts` (send a video or photo post to the creator's drafts instead of publishing it), `photoCoverIndex`, and `autoAddMusic` is now documented.
- **YouTube:** `containsSyntheticMedia`, `notifySubscribers`, `license`, `embeddable`, `publicStatsViewable`, `defaultLanguage`, `defaultAudioLanguage` and `recordingDate`.
- **Pinterest:** `boardSectionId` and `coverKeyFrameTime`. `GET /api/channels/{id}/options?boardId=<boardId>` lists a board's sections (MCP `get_channel_options` takes `boardId`).
- **Telegram:** `silent`, `protectContent`, `pin`, `threadId`, `buttons`, `spoiler`, `disablePreview` and `poll`. Telegram options are now keyed by channel id (or flat), like Discord's.
- **Discord:** `silent`, `buttons`, `startThread`, `threadName`, `embed`, `poll`, `pin` and `tags` A poll is left off a forum post, whose starter message cannot carry one.
- **Tumblr:** `state`, `slug`, `reblogInteraction` and `reblogUrl`.
- **LinkedIn:** three new post types, `document`, `poll` and `reshare`, and the options `documentTitle`, `poll`, `reshareId`, `thumbnailUrl`, `visibility` and `disableReshare`. The `article` fields (`url`, required on an article post, plus optional `title` and `description`) are now documented too.
- **Documents in the media library.** PDF, Word and PowerPoint files upload like any other file (up to 100MB) and `type=document` lists them (Node `media.list({ type: 'document' })`, Python `type="document"`, MCP `list_media`). A document can only be published to LinkedIn, as a `document` post; attaching one to any other platform is rejected with 400 `VALIDATION_ERROR` when the post is scheduled or published. The MCP `upload_media` tool and the Node SDK pick the right content type for these file extensions.
- **Comment moderation:** Threads supports `hide` and `unhide`; Facebook supports `hide`, `unhide` and `delete` (see `commentActions`). A comment you hid on Threads or Facebook comes back from the engagement read with `hidden: true`, and the Node `PostComment` type has the field.

### Changed

- X `replySettings` now also applies to the first post of a thread (it was ignored for threads before).
- Values outside these options' limits are refused with 400 `VALIDATION_ERROR` naming the path.

## 2026-10-09 — Reddit is no longer a supported platform

Node SDK **1.43.0** · Python SDK **0.44.0** · MCP **1.46.0**

### Removed

- Reddit platform support removed. **Breaking:** `reddit` is no longer a valid platform value anywhere in the API — channels, posts, `postTypeOverrides`, `platformContent` and client connect links all reject it. The published platform enum drops from 16 values to 15.
- `platformSpecific.reddit` and its options (`subreddit`, `title`, `type`, `url`, `flairId`, `thumbnailUrl`) are gone from the OpenAPI spec, Postman collection, Node and Python SDK docs and the MCP `create_post`/`update_post` schemas.
- `GET /api/channels/{id}/options` no longer documents the `subreddit` query parameter or the `subreddits`/`flairs` result types; the MCP `get_channel_options` tool drops its `subreddit` argument.
- Node and Python `CLIENT_CONNECT_PLATFORMS`, the Node `Platform` type, the composer widget's platform icons and the platform guide no longer list Reddit.

## 2026-10-06 — Clients can connect Bluesky through a client connect link

Node SDK **1.42.0** · Python SDK **0.43.0** · MCP **1.45.0**

### Added

- `bluesky` is now one of the platforms a client can connect through a client connect link. The client enters their handle and approves access on Bluesky; they are never asked for a password. Telegram is still connected by your own team.
- Node and Python `CLIENT_CONNECT_PLATFORMS` and the `create_client_connect_link` tool description list it.

## 2026-10-06 — Clients can connect Mastodon through a client connect link

Node SDK **1.41.0** · Python SDK **0.42.0** · MCP **1.44.0**

### Added

- `mastodon` is now one of the platforms a client can connect through a client connect link. The client enters the address of the server their account is on, then signs in on that server's own page. Bluesky and Telegram are still connected by your own team.
- Node and Python `CLIENT_CONNECT_PLATFORMS` and the `create_client_connect_link` tool description list it.

## 2026-10-06 — Clients can connect Facebook through a client connect link

Node SDK **1.40.0** · Python SDK **0.41.0** · MCP **1.43.0**

### Added

- `facebook` is now one of the platforms a client can connect through a client connect link. The client signs in to Facebook and then chooses which one of their Pages to connect. The link still connects one account.
- Node `CLIENT_CONNECT_PLATFORMS`, Python `CLIENT_CONNECT_PLATFORMS` and the `create_client_connect_link` tool description list it. Bluesky, Mastodon and Telegram are still connected by your own team.

### Fixed

- `POST /api/client-connect-links` description in `openapi.json` and the Postman collection: removed a sentence about templates that did not belong to this endpoint.

## 2026-10-06 — Each kind of X read has its own switch

Node SDK **1.39.1** · Python SDK **0.40.1**

### Changed

- On X channels, `metricsSyncEnabled` no longer turns on reading replies to a post; it covers analytics and the list of people who liked a post. Replies and direct messages are covered by `inboxSyncEnabled`, as documented. A value of `inboxSyncEnabled` set before 2026-10-06 is not carried over: send `PATCH /api/channels/{id}` with `inboxSyncEnabled: true` again to turn those reads back on. The request and response shapes are unchanged.
- `GET /api/posts/{id}/engagement`: on X, replies need `inboxSyncEnabled` and likers need `metricsSyncEnabled`; the description now says so.
- Node and Python: `channels.update` docs describe the above.

## 2026-10-05 — Two Inbox tools say they reach outside services

MCP **1.42.1**

### Changed

- `list_post_comments` and `update_conversation` are now `openWorldHint: true`. The first reads comments live from the social networks; the second can notify a teammate by email when it assigns a conversation. Behaviour is unchanged; only the annotations, which tell an assistant how careful to be, now match it.

## 2026-10-06 — Inbox and comment replies through the API, SDKs and MCP server

Node SDK **1.39.0** · Python SDK **0.40.0** · MCP **1.42.0**

### Added

- **Inbox endpoints** for API keys and OAuth apps: `GET /api/inbox/conversations` (filters `status`, `kind`, `platforms`, `channelId`, `assigned`, `q`; cursor paging with `nextCursor`), `PATCH /api/inbox/conversations/{id}` (read, archive, snooze, assign), and `GET`/`POST /api/inbox/conversations/{id}/messages` (read a thread, send a reply). The Inbox is part of the Pro and Business plans; other plans get `403 FEATURE_DISABLED` with `upgrade: true` and a `hint` naming the plan to upgrade to.
- **Comment replies and moderation:** `POST /api/posts/{id}/comments/reply` and `POST /api/posts/{id}/comments/moderate` (`like`, `unlike`, `hide`, `unhide`, `delete`). On every plan except Free; Free, or an account it has not reached yet, gets `403 FEATURE_DISABLED` with `feature: "comments_inbox"` (plus `upgrade: true` and a `hint` on a plan without it). Reading a post's comments through `engagement` stays on every plan.
- **OAuth scopes `inbox:read` and `inbox:write`.** `full` covers both. `posts:write` does not cover replying to people, so existing `posts:*` grants gain nothing.
- **Node SDK:** `bp.inbox.listConversations`, `updateConversation`, `listMessages`, `sendMessage`; `bp.posts.engagement`, `replyToComment`, `moderateComment`. `ForbiddenError` now carries the API's `hint`.
- **Python SDK:** `bp.inbox.list_conversations`, `update_conversation`, `list_messages`, `send_message`; `bp.posts.engagement`, `reply_to_comment`, `moderate_comment` (sync and async).
- **MCP server:** seven tools — `list_conversations`, `get_conversation`, `reply_to_conversation`, `update_conversation`, `list_post_comments`, `reply_to_comment`, `moderate_comment`. They are in the local server by default (72 → 79 tools) and in a new `inbox` profile (core + these seven, 27 tools) for the hosted server. The `core` profile is unchanged.
- **MCP error messages** now end with the API's hint when it sends one, e.g. "Error: This feature is not available on the Free plan. Upgrade to Pro to use it."
- [Inbox and Comments guide](guides/inbox.md).

## 2026-10-05 — Instagram stories list only the metrics they report

Node SDK **1.38.8** · MCP **1.41.6**

### Fixed

- **Instagram stories** listed likes, saves and shares in `supportedMetrics`, which a story never reports, so clients showed them as 0. A story now lists `impressions`, `reach`, `comments` (story replies) and `engagementRate`. This applies to `GET /api/posts/{id}/metrics`, `platformMetrics` in `GET /api/analytics/engagement`, and `GET /api/analytics/post-history`.

## 2026-10-05 — Alt text reaches six platforms

Node SDK **1.38.7** · Python SDK **0.39.6** · MCP **1.41.5**

### Changed

- **`PATCH /api/media/{id}`** no longer answers 403 `FEATURE_DISABLED`: setting alt text is available to every account.
- **Where alt text goes** is now described correctly everywhere (spec, `MediaFile.altText`, Node and Python `media.update`, the MCP `update_media` tool): Instagram, LinkedIn, X, Bluesky, Tumblr and Discord. On a video file only Discord passes it on. The spec's description of this endpoint also no longer claims it returns a template.

## 2026-10-04 — Repost post type available to every account

Spec only — no SDK or MCP release.

### Changed

- **`repost` post type** (X, Threads, Bluesky, Mastodon, via `postTypeOverrides`) is now accepted for every account. It previously answered 403 `FEATURE_DISABLED` unless switched on for yours. It is offered through the API only; the composer in the app does not have it.

## 2026-10-03 — Post metrics: TikTok insights and unsynced X posts

Node SDK **1.38.6** · MCP **1.41.4**

### Fixed

- **TikTok reach, saves and clicks** were returned for accounts that have granted TikTok insights, but `supportedMetrics` did not list them, so clients showed them as unavailable. They are now listed, and `conditionalMetrics` names them for TikTok, because accounts without insights still do not report them.
- **X posts that have never been synced** (their channel has not turned on X metrics sync) now come back with `metricsSupported: false` from `GET /api/posts/{id}/metrics` and in `platformMetrics` from `GET /api/analytics/engagement`, instead of a row of zeros that looked measured.

## 2026-10-03 — Deleting media keeps the previews of posts that used it

Node SDK **1.38.5** · MCP **1.41.3** · Python SDK **0.39.5**

### Changed

- **`DELETE /api/media/{id}` on a file a post still uses** now keeps the small preview images, so that post still shows a picture in Posts and Analytics. The file still leaves your library: `GET /api/media` no longer lists it, and `GET`/`PATCH`/`DELETE` on its id return 404. The full-size file is deleted and stops counting toward storage. A post that has not published yet and still uses the file will fail to publish, as before. The OpenAPI spec, the SDK docs and the `delete_media` tool say the same.

## 2026-10-02 — @mention search on Mastodon

MCP **1.41.2**

### Added

- **`search_mentions` works on Mastodon channels.** It searches the account's own server and returns each account as the address to put in the post: `@username` for someone on the same server, `@username@domain` for someone elsewhere. Type a full `username@domain` address to find an account that server has not seen before. The REST endpoint `GET /api/channels/{id}/mentions`, the OpenAPI spec and the Postman collection say the same.

## 2026-09-30 — Composer and panels: every platform named, schedule field on iPhone

MCP **1.41.1**

### Fixed

- **Snapchat, Reddit, Discord, Telegram and Tumblr channels** showed a blank icon and a lower-case name ("snapchat") in the composer, posts and channels panels, and a raw name in analytics. They now carry their mark and proper name like every other platform.
- **The "Schedule for" field on iPhone** showed as an empty grey box with a chevron. It now reads "Pick a date and time" until a time is chosen.

## 2026-09-30 — ChatGPT: sidebar, side panels and attachable posts

MCP **1.41.0**

### Added

- **Posts in ChatGPT's sidebar.** The posts panel can be opened from ChatGPT's sidebar, full screen, and beside any conversation. A link to the panel with `?status=failed` (or any other post status) opens it filtered to that status.
- **The composer beside a conversation.** In ChatGPT, the composer can be opened from a conversation's side panel as well as by asking for it.
- **Attach a post or file to the conversation.** In ChatGPT, clicking a post in the posts panel, or a file in the media panel, attaches it to your next message, so "rewrite this for LinkedIn" or "post this image to Instagram" needs no ID. Click it again, or remove the attachment, to detach it.
- **The analytics dashboard opens full screen** in ChatGPT.

### Changed

- **The posts panel keeps its status filter after an action.** Asking for, say, failed posts and then retrying one used to reload every post; it now reloads the failed ones, and the heading says which status is shown.

Claude and other clients see the same tools (20 on the hosted server), with the same names, descriptions and annotations, as in 1.40.10.

## 2026-09-29 — Templates, hashtag groups, calendar notes, review links and client connect links are available to everyone

Spec and Postman collection only; no package changes.

### Changed

- **These endpoints no longer answer `403 FEATURE_DISABLED` while rolling out**, because they have finished rolling out: `/api/templates`, `/api/hashtag-groups`, `/api/calendar-notes`, `/api/review-links`, `/api/posts/{id}/share` and `/api/client-connect-links`. The "Rolling out" notes are gone from their descriptions. Review links, share links and client connect links still answer `403 FEATURE_DISABLED` with `plan` and `upgrade: true` on the Free and Lifetime plans, as before.

## 2026-09-28 — Hosted MCP: sign-in rate limits are per caller

MCP **1.40.10**

### Fixed

- **Connecting the hosted server no longer shares one rate limit with every other client.** The sign-in endpoints (`/authorize`, `/register`, `/token`, `/revoke`) are meant to limit requests per caller, but every caller was counted together, so all clients drew from one allowance (client registration: 20 per hour in total). Each caller now has its own allowance. The npm package's stdio mode is unaffected.

## 2026-09-27 — Snapchat saved-story video length is not checked

Node **1.38.4**, Python **0.39.4**, MCP **1.40.9**

### Changed

- **A Snapchat `saved_story` video is no longer length-checked.** Snap documents video length for Spotlight (6–60s) and story (5–60s) only, and lists no media requirements for a saved story. The 5–60s range the server used to apply to saved stories had no source, so it is gone from the server and from these docs. Story and Spotlight are unchanged.
- **Length errors are worded more clearly:** `<platform> <type>: the video must be N–M seconds long (got Xs)`.

## 2026-09-27 — Bluesky and Pinterest video sizes

MCP **1.40.8**

### Fixed

- **Skills no longer state a Bluesky video size.** The 100MB figure was never verified: Bluesky publishes no upload limit for the path BulkPublish uses. About 19MB is proven to work.
- **Pinterest video pins:** 4 seconds to 5 minutes, with no published file size for ordinary pins. The 2GB figure is Pinterest's video-ads limit.

## 2026-09-27 — X video length corrected back to 140 seconds

MCP **1.40.7**

### Fixed

- **X videos are 140 seconds without Premium.** The previous release changed the skills and platform guide to 20 minutes, from X's API upload docs. X's own help center says accounts without Premium can post videos up to 140 seconds and 512 MB, and Premium accounts up to 4 hours. The skills and `guides/platforms.md` now say that.

## 2026-09-27 — Video length checked for more post types

Node **1.38.3**, Python **0.39.3**, MCP **1.40.6**

### Changed

- **Out-of-range videos are refused when you schedule or publish**, not after, for every post type whose platform documents a length: Instagram `reel`/`feed_video` 3 seconds to 15 minutes and `story` 3–60 seconds; Facebook `reel` 3–90 seconds and `story` 3–60 seconds; Threads `video`/`carousel` up to 5 minutes; LinkedIn 3 seconds to 30 minutes; Pinterest `video_pin` at least 4 seconds. The response is `400 VALIDATION_ERROR` naming the post type and the video's length. Drafts can still be saved. Other types and platforms are not length-checked. The full table is in `guides/platforms.md` under "Video length".

### Fixed

- **Skill media specs corrected.** X videos were listed as 140 seconds (X allows 20 minutes, longer on X Premium), Bluesky as 60 seconds and Mastodon as 5 minutes (neither sets a length), and Instagram Reels as 3–90 seconds (3 seconds to 15 minutes). TikTok's "1–10 minutes" is now "up to 3 minutes for every account, 5 or 10 for some".

## 2026-09-27 — Snapchat video length is checked when you schedule

Node **1.38.2**, Python **0.39.2**, MCP **1.40.5**

### Changed

- **A Snapchat video outside its length range is refused up front.** Stories and Saved Stories take 5–60 second videos and Spotlight takes 6–60 seconds. Those limits were already documented, but a post that broke them was accepted and then failed when it tried to publish. Scheduling or publishing such a post (`POST /api/posts`, `PATCH /api/posts/{id}`, `POST /api/posts/{id}/publish`) now returns `400 VALIDATION_ERROR` naming the post type and the video's length. Drafts can still be saved with it. Request and response shapes are unchanged.

## 2026-09-26 — Sign-in codes work once

MCP **1.40.4**

### Fixed

- **An authorization code can be exchanged only once.** A code stayed redeemable for its whole ten-minute lifetime, so the same code (with its PKCE verifier) could mint a second set of tokens. A repeat exchange now fails with `invalid_grant`, as OAuth 2.1 requires. Clients that exchange each code once, which is all of them in normal use, see no change.
- **A refresh token works only for the client it was issued to.** Refreshing with another client's token now fails with `invalid_grant`. Tokens issued before this release keep working until they expire.

## 2026-09-26 — get_analytics counts days in the user's timezone

MCP **1.40.3**

### Added

- **`tz` on the `get_analytics` tool.** The summary endpoint has always accepted an IANA timezone for day boundaries and daily counts, but the tool never forwarded one, so an agent's "today" and daily figures were UTC days. Pass the user's zone (e.g. `Asia/Karachi`); omitting it keeps UTC.

## 2026-09-24 — Skills for the core profile

MCP **1.40.2**

### Added

- **`skills/core-profile-skills`** — a skill set scoped to the 20 tools the hosted connector serves. `skills/social-media-content-skills` stays as-is for the npm server, which has the full profile. Built on 2026-09-10 on a release branch and brought into main now.
- **`npm run check:skills`** asserts the core set names no tool the hosted profile lacks and promises nothing it cannot do.

## 2026-09-24 — Approve and reject the version you reviewed

Node **1.38.1** · Python **0.39.1** · MCP **1.40.1**

### Added

- **`ifUnmodifiedSince` on `POST /api/posts/{id}/approve` and `/reject`** (optional body field). Send the post's `updatedAt` as you reviewed it: the call only succeeds on that exact version, and otherwise writes nothing and returns `409 CONFLICT` with the current value in `error.updatedAt`. This stops an approval from publishing an edit made after the approver loaded the post. A non-timestamp returns `400 VALIDATION_ERROR`. Omitted, behaviour is unchanged.
- Node: `ifUnmodifiedSince` on `ApprovePostParams` and `RejectPostParams`. Python: `if_unmodified_since=` on `posts.approve()` / `posts.reject()` (sync and async). MCP: `approve_post` and `reject_post` take an optional `ifUnmodifiedSince`.

### Changed

- **`409` on approve/reject is described accurately:** the post changed since you loaded it (checked when `ifUnmodifiedSince` is sent) or it is no longer awaiting approval. It never meant "the scheduled time moved".
- **`publishWhenApproved` is only ever `true` while a post is pending.** Approving or rejecting sets it to `false`, and a post that goes back for review (for example an approved post whose content is edited) starts from `false` unless the request sets it.
- **Rescheduling a post that was approved late keeps its approval only if nothing else changes.** Any other field that differs from the stored post, including auto-plug and auto-repost settings, media deletion, link tracking or a repeat schedule, sends it back for review.
- Updated: openapi.json, Postman collection, scheduling guide, `schedule-post` skill.

## 2026-09-24 — Approving a late post: publish it now or send it back

Node **1.38.0** · Python **0.39.0** · MCP **1.40.0**

### Added

- **`publishWhenApproved` (boolean, default `false`)** on `POST /api/posts` and `PUT /api/posts/{id}`, and on every post response. Set it on a post that waits for approval when it should go out as soon as it is approved, even if that is after its scheduled time. This is the "publish now" of someone who needs approval: schedule the post for now, with `requestApproval` (or a contributor key), and send `publishWhenApproved: true`. It is stored only when the post ends up with `approvalStatus` `"pending"`; otherwise it is saved as `false`. On update, an explicit value wins; when omitted it is kept, except that a different `scheduledAt` clears it, and it is always `false` once the post is no longer pending. A non-boolean returns `400 VALIDATION_ERROR`.
- **`whenLate` (`"publish"` | `"hold"`) on `POST /api/posts/{id}/approve`** (optional body). It only matters when the post's scheduled time passed more than 15 minutes ago: `"publish"` publishes it now (the response has `status` `"publishing"`); `"hold"` approves it but returns it to `"draft"` and asks the author for a new time. Without it, the post's `publishWhenApproved` decides (`true` = publish, `false` = hold), so existing calls behave exactly as before for posts that never set the flag. Any other value returns `400 VALIDATION_ERROR`. Posts whose time is ahead or passed less than 15 minutes ago are unchanged.
- Node: `publishWhenApproved` on `Post`, `CreatePostParams` and `UpdatePostParams`; `posts.approve(id, { whenLate })` with the new `ApprovePostParams` type.
- Python: `publish_when_approved=` on `posts.create()` / `posts.update()`, `publishWhenApproved` on `Post`, and `posts.approve(post_id, when_late=None)` (sync and async) sending `whenLate`.
- MCP: `approve_post` takes an optional `whenLate`; `create_post` and `update_post` take and forward `publishWhenApproved`. The `publish_post` description tells agents how to "publish now" for a user who needs approval.
- Updated: openapi.json + Postman collection (approve request body, create/update field), the scheduling guide and the `schedule-post` skill.
- **Team roles and seats documented, including the new `403 SEAT_LIMIT`.** The reference introduction now explains that every write runs with the role of the key's member (`403 FORBIDDEN`, or `APPROVAL_REQUIRED` when approval is needed), and that when a workspace has more members than its plan includes, the most recently joined members beyond the plan's seats are read-only and get `403 SEAT_LIMIT` until the owner upgrades or frees a seat. The Node `ForbiddenError` and Python `PermissionError` docs list these codes.

## 2026-09-24 — MCP sign-in codes are bound to their client

MCP **1.39.5**

### Security

- **An authorization code can only be redeemed by the app it was issued to, with the redirect address it was issued for.** The hosted MCP server ignored both at the token step, so any registered app could exchange another app's code (it still needed that code's PKCE verifier). A mismatch now returns `invalid_grant` as a 400 rather than a server error. Codes issued before this change (valid for 10 minutes) are not checked for the app, only for the redirect address.

## 2026-09-24 — Python: stories publish, and error messages read correctly

Python **0.38.0**

### Fixed

- **`posts.publish_as_story()` now sends the required `platform`.** The method took only `post_id` and posted an empty body, but `POST /api/posts/{id}/story` requires `{ "platform": "facebook" | "instagram" }` — so every call returned `400` "platform must be 'facebook' or 'instagram'". It now takes a required keyword-only `platform` (`Literal["facebook", "instagram"]`) and sends it, matching the Node SDK's `posts.story(id, { platform })` and the MCP `publish_story` tool. Callers must pass `platform=`.
- **Structured API errors carry the human message.** For the server's `{ "error": { "message", "code" } }` shape, the raised exception's `message` was the whole `{message, code}` dict instead of the string; it now extracts `message` (falling back to `code`), matching the bare `{ "error": "text" }` shape the SDK already handled.
- **A non-dict error body no longer crashes.** If a gateway returned a bare JSON string or array on an error status, `_raise_for_status` raised `AttributeError` (`'list'/'str' object has no attribute 'get'`) instead of a `BulkPublishError`. The body is now normalised to a dict first.

## 2026-09-24 — Approval docs say what happens; the 409 names every cause

Node **1.37.1** · Python **0.37.1** · MCP **1.39.4**

### Changed

- **Approve and reject describe the 409 fully.** `409 CONFLICT` means the post changed while you were reviewing it: someone else approved, rejected or withdrew it, or (on approve) its scheduled time moved. It used to mention only the first. Nothing is changed when it fires; reload the post and review again.
- **Approval wording describes the outcome.** `pending` and `rejected` posts, and every occurrence of a schedule with `requireApproval`, "do not publish" until approved. The reference, SDK docs, MCP tool descriptions, scheduling guide and skills no longer describe how that is done. Behaviour is unchanged.
- **Approval applies only to scheduled posts.** The scheduling guide and the `schedule-post` skill now say that a post saved as a `draft` ignores `requestApproval` and comes back with `approvalStatus` `"none"`. This has always been the server's behaviour.

### Fixed

- **Python: `ConflictError` is importable from the package root** (`from bulkpublish import ConflictError`). It was raised on a 409 but only importable from `bulkpublish.exceptions`.

## 2026-09-24 — Analytics days in your timezone

Node **1.37.0** · Python **0.37.0** · MCP **1.39.2** (unchanged — its analytics tool reads the summary, which already had `tz`)

### Added

- **`tz` on `GET /api/analytics/engagement` and `GET /api/analytics/links`** — an IANA timezone (e.g. `Asia/Karachi`) that sets where each day of `from`..`to` starts and ends, and how engagement's `byDay` is bucketed. It defaults to `UTC`, so existing calls return exactly what they did. These two used UTC days while `/api/analytics/summary` used the viewer's zone, so for anyone east of UTC an early-morning post on the first day was in the summary but missing from engagement and links. An unknown zone returns 400.
- **Both SDKs expose `tz`** on `analytics.summary()` (which the server has accepted for a while, but the SDKs never passed), `analytics.engagement()` and `analytics.links()` — Node `{ tz: 'Asia/Karachi' }`, Python `tz="Asia/Karachi"`.

### Fixed

- The Node SDK described `analytics.account()`'s `from` as clamped to 30 days before `to`; it is 30 days before today.

## 2026-09-23 — A late approval no longer publishes a stale post

Node **1.36.2** · Python **0.36.1** · MCP **1.39.3**

### Changed

- **`POST /api/posts/{id}/approve` publishes an overdue post only if its scheduled time passed less than 15 minutes ago.** It used to publish immediately however late the approval came, so a post meant for 9am and approved at 4pm went out at 4pm. Past the 15-minute window the post is still approved, but it is not published: it comes back with `status` `"draft"` (`approvalStatus` `"approved"`, `scheduledAt` unchanged) and the author is notified in-app to choose a new time. Check the returned `status` after approving: `"draft"` means it needs rescheduling. Posts whose time has not yet come are unchanged and publish at their scheduled time.
- **Approve and reject return `409 CONFLICT`** when the post stopped awaiting approval while the request was in flight (a teammate approved or rejected it first, or the author withdrew it). Nothing is changed and no one is notified; reload the post and review again. The Python SDK raises `ConflictError`.
- **`POST /api/organizations/leave` now describes everything it hands over.** Leaving a workspace reassigns everything you created there to the owner (posts, connected channels, repeat posts, RSS feeds, media, labels, channel sets, templates and similar), unassigns posts and conversations assigned to you, and revokes pending client connect links you created. The reference said only posts moved. openapi.json only; no SDK method or MCP tool covers this endpoint.
- Updated: openapi.json + Postman collection (new 409 examples on both requests), Node `posts.approve()` / `posts.reject()` JSDoc and the `PostApprovalStatus` doc, Python `posts.approve()` / `posts.reject()` docstrings and the `Post` doc, MCP `approve_post` / `reject_post` descriptions, the scheduling guide and the `schedule-post` skill.

## 2026-09-23 — MCP server refuses plain-http redirect addresses

Node **1.36.1** · Python **0.36.0** (unchanged) · MCP **1.39.2**

### Security

- **App registration on the hosted MCP server now refuses a plain `http://` redirect address** unless it is a loopback one (`localhost`, `127.0.0.1`, `[::1]`). `https://` addresses and app schemes such as `cursor://` or `vscode://` are accepted as before. A refused registration returns 400 `invalid_client_metadata`. An app registered earlier with a non-loopback `http://` address can no longer complete sign-in and needs to register again with an `https://` address.

## 2026-09-23 — Bulk reschedule states its limits

Node **1.36.1** · Python **0.36.0** · MCP **1.39.1** (all unchanged — response codes only)

### Changed

- **Posts per day / per month count creations.** Deleting a post no longer gives its slot back, so `usage.postsToday` and `usage.postsThisMonth` in `GET /api/quotas/usage`, and the `QUOTA_EXCEEDED` checks on create, stay at what was created (UTC days and months). Existing usage this month is carried over.
- **`GET /api/posts/queue-slot` documents its errors.** An unknown `timezone` now returns **400 `VALIDATION_ERROR`** (it used to come back as 422 `QUEUE_FULL`); **422 `QUEUE_FULL`** means only that no slot is free, and is now listed.
- **`POST /api/posts` refuses a disconnected channel on a scheduled or publish-now post** with **400 `CHANNEL_INACTIVE`**; `error.channelIds` lists the ones to reconnect or remove. Such a post used to be accepted and then fail at its scheduled time. Drafts may still name a disconnected channel.
- **`GET /api/analytics/account` `from` was described wrongly.** It is raised to 30 days before *today*, not 30 days before `to`; the reference and Postman collection now say so. Behaviour is unchanged.
- **`POST /api/posts/bulk` with `action: "reschedule"` now applies the scheduling limits** that creating a scheduled post already did. Drafts it moves into the queue count against the pending-scheduled limit, and posts it moves onto a day count against that day's limit (in the posts' own timezone; posts already on that day are not counted twice). Over a limit nothing changes and the call returns **403 `QUOTA_EXCEEDED`**; an unparseable `scheduledAt` returns **400**. Both responses are now in the reference. `delete` and `retry` are unchanged.

## 2026-09-20 — Descriptions say what happens, not who provides it

Node **1.36.1** · Python **0.36.0** (unchanged) · MCP **1.39.1**

### Changed

- **The payment processor is no longer named in the API reference.** `DELETE /api/organizations/{id}`, `GET /api/quotas/usage` and the three top-up/purchase endpoints described checkout in terms of the provider behind it; they now describe what the caller sees. Every figure, status code, field name and response shape is unchanged: a checkout still returns `{ url, checkoutId }`, extra channel slots are still a seat-based subscription at $2.99 per slot per month, and deleting an organization still does NOT cancel the subscription. The credit top-ups now say the balance rises 1:1 once the payment completes, instead of naming the webhook that does it.
- **The same pass removed the remaining infrastructure detail from descriptions.** `GET /api/usage/history` no longer says where today's count comes from, the metrics refresh and client-connect endpoints no longer describe background work, and the Node media docs and two MCP upload tool descriptions no longer name the storage provider. Behaviour is untouched throughout — `create_media_upload` and `finalize_media_upload` take and return exactly what they did.

## 2026-09-20 — Tell the AI what to do to a passage, not just what to write about

Node **1.36.0** · Python **0.36.0** · MCP **1.39.0** (all unchanged — the caption endpoint has no SDK method)

### Added

- **`action: "custom"` on `POST /api/ai/caption`** — applies your own `prompt` as an instruction to the text, rather than as a topic to write about. With `selection` set it rewrites just that passage and passes `text` along as surrounding context; without one it acts on the whole of `text`. It returns a single result, where the open-ended actions return several.

  This closes a gap that made one thing unexpressible: `generate` is the only other action that reads `prompt`, and it ignores `selection` entirely, so "rewrite this sentence to mention the discount" was read as a request for captions *about* that sentence. `prompt` is required (a few words minimum) and `custom` is refused with nothing to act on, like every other edit action.

### Changed

- The `prompt` and `selection` descriptions on that endpoint now say which actions read them. `prompt` had claimed to be "optional steering" everywhere; in fact the fixed edit actions have always carried their own instruction and ignored it.

## 2026-09-18 — Client collaboration is a Pro/Business feature

Node **1.36.0** · Python **0.36.0** · MCP **1.39.0**

### Changed

- **Client review links, per-post share links and client connect links now answer `403 FEATURE_DISABLED` on the Free and Lifetime plans.** Those plans have one seat and no client collaboration. The body carries `plan` and `upgrade: true` so a client can tell this apart from a feature that is still rolling out (which sends neither). Affected: `POST`/`DELETE /api/posts/{id}/share`, every `/api/review-links` operation, every `/api/client-connect-links` operation, and the MCP tools `share_post`, `unshare_post`, `list_review_links`, `create_review_link`, `delete_review_link`, `list_client_connect_links`, `create_client_connect_link`, `delete_client_connect_link`. Pro and Business are unchanged.

## 2026-09-17 — A fourth plan value: `ltd`

Node **1.35.0** · Python **0.35.0** · MCP **1.38.0** (unchanged)

### Added

- **`plan` can now be `ltd`** on `Organization`, `QuotasUsageResponse` and `ApiKeyUsage` — the Lifetime plan, granted by an AppSumo license rather than a subscription. Its limits sit between Free and Pro: one channel per platform (15 in all), 20 posts a day (600 a month), 2 API keys at 1,000 requests a day, 3 RSS feeds with auto-publish, no included X budget (X posts use prepaid credits, as on Free). Code that switches on the plan value should treat an unknown value as Free-like rather than failing; a Lifetime workspace can still upgrade to Pro or Business and shows that plan while the subscription runs.
- The plan-figure prose on API Keys, RSS feeds and API usage now lists the Lifetime column, and the API-usage description's Free figure is corrected to 30 requests a day (it said 100).

## 2026-09-17 — Read what is coming next, not what is furthest away

Node **1.34.0** · Python **0.34.0** · MCP **1.38.0**

### Added

- **`order` on `GET /api/posts`** — `desc` (the default, unchanged) is newest-first; `asc` is earliest-first. Posts sort by the timestamp that applies to each one: when it published, else when it is due, else when it was created. This matters with `limit`: asking for five scheduled posts newest-first returns the five scheduled FURTHEST out, not the five going out next. Available as `order` (Node, MCP `list_posts`) and `order=` (Python).

### Fixed

- **Python: `sort_order` never reached the server.** It was sent as `sortOrder`, a parameter the API does not read, so `posts.list(sort_order="asc")` silently returned newest-first anyway. It is now forwarded as `order` and does what it says. `sort_by` is deprecated and dropped: there has never been a server parameter behind it, and the sort field is not selectable.
- **Python (async): `label_ids` filtered nothing.** `AsyncBulkPublish(...).posts.list(label_ids=[...])` sent `labels`, which is the request-BODY spelling of that field — the query filter is `labelIds`, so the server ignored it and returned unfiltered results. The synchronous client was always correct.

### Changed

- **`status` and `approvalStatus` on `GET /api/posts` now answer `400` for a value outside their enum**, instead of failing as a server error. Approval is a separate axis from status: filter the review queue with `approvalStatus=pending`, never with a status value.

## 2026-09-14 — Engagement thresholds state their range

Node **1.33.1** · Python (no client change) · MCP (no client change)

### Changed

- **`autoPlugThreshold` and `autoRepostThreshold` now document their accepted range** — a whole number from 0 to 2147483647. A value above that was accepted by the client and then rejected by the server as an unexplained failure rather than a validation error; `POST /api/posts` and the update endpoint now answer `400 VALIDATION_ERROR` naming the field. The defaults (50 and 100) are unchanged, and any value that worked before still works.

## 2026-09-13 — A feed item with no picture can borrow one from its article

Node **1.33.0** · Python **0.33.0** · MCP **1.37.0**

### Added

- **`articleImage` on `fieldMapping`** (`"when_needed"` default / `"always"` / `"never"`) — where a picture comes from when a feed item carries no usable enclosure. Most news and blog feeds are text-only, which meant every channel on a platform that refuses text-only posts was skipped and the item was never published there at all. `when_needed` takes a picture from the article the item links to, but only when one of the feed's channels actually needs it.
- Candidates are tried in order: the article's share image, then a picture embedded in the item itself, then the largest pictures on the page. The first that imports cleanly and measures at least 200x200 wins, and at most four are tried per item.
- Like `mediaField`, this is post-level rather than per-channel: the picture attaches to the post, so every channel of the feed receives it. That is why the default is `when_needed` rather than `always`.

### Changed

- `mediaField`'s description no longer says image-required channels are skipped whenever an item lacks an enclosure. They are now skipped only when the article fallback also comes up empty, or when `articleImage` is `"never"`. The video-only platforms (TikTok, YouTube) are unaffected: a picture cannot satisfy them, and they are still skipped for items with no video.

## 2026-09-12 — Notes on your posts get their own notification toggle

Node **1.32.0** · Python **0.32.0** · MCP (no client change)

### Added

- **`inAppNotes` on `NotificationPreferences`** — an in-app notification when a teammate leaves a note on a post you wrote or are assigned to. On by default, like every other in-app category. Only the post's author and assignee are told, and someone already told through an @mention is not told twice.
- The Node and Python preference types now list every field the API returns: `emailOnChannelSlots`, `inAppInbox`, `inAppAssignments`, `inAppApprovals`, `inAppMentions`, `inAppNotes` and `emailOnApprovalRequest` were missing from the typed shape even though the API already accepted and returned them.

## 2026-09-11 — API error text reaches the caller

MCP **1.36.2**

### Fixed

- **Bare-string API errors were reported as "HTTP 400 error".** Routes that answer `{ "error": "text" }` (channel options, mention search, several validation paths) lost their message on the way through; the tool now returns that text. Nothing changed for routes that answer `{ "error": { "message" } }`.

## 2026-09-11 — create_post / update_post with media no longer report an error for a saved post

MCP **1.36.1**

### Fixed

- **`create_post` and `update_post` failed output validation whenever `mediaFileIds` was set.** The post was saved, then the tool answered with a schema error, so a host saw a failure for a post that existed — and a retry would have created a second one. The post shape now accepts media as the file IDs those two routes return as well as the resolved file objects `get_post` returns. `npm run check:annotations` now also validates every hosted tool's output schema against real API responses, so this class of mismatch fails the build.

## 2026-09-10 — Activity entries say who, and can be filtered by person and date

Node **1.31.0** · Python **0.31.0** · MCP **1.36.0** (no client change)

### Added

- **`actor` on every `GET /api/activity` entry** — `{ id, name, image }` for the
  member who performed it, or null when that account no longer exists.
- **`userId`, `from` and `to`** query parameters on the same endpoint. A bare
  date in `to` includes the whole day it names.

Documentation only for the SDKs: neither the Node nor the Python package has an
activity resource, and that stays true.

## 2026-09-10 — Assign a post to a teammate

Node **1.31.0** · Python **0.31.0** · MCP **1.36.0**

### Added

- **`assignedUserId` on `PATCH /api/posts/{id}`** — the member expected to act
  on the post next, or `null` to unassign. It must be a member of the
  organization; anyone else answers **422**.
- **`assignedTo` on `GET /api/posts`** — a user id, `me`, or `unassigned`.
  Assignment is orthogonal to status, so a post can be scheduled AND assigned;
  it is a separate parameter rather than another `status` value for exactly
  that reason. Exposed on MCP `list_posts` too.
- `assignee` (`{ id, name, image }`), `assignedUserId`, `assignedAt` and
  `rejectedBy` on `Post`.
- `inAppAssignments`, `inAppApprovals`, `inAppMentions` and
  `emailOnApprovalRequest` on `NotificationPreferences`.

Assignment is deliberately **not** on `PUT`. That is the full-document save, and
sending it there would clear an assignment a teammate made while the post was
open in somebody's editor.

## 2026-09-10 — Optional "don't overwrite a teammate" check on post edits

Node **1.30.0** · Python **0.30.0** · MCP **1.35.0**

### Added

- **`ifUnmodifiedSince` on `PUT` and `PATCH /api/posts/{id}`.** Send the post's
  `updatedAt` exactly as your last read returned it and the edit is refused with
  **409 CONFLICT** if somebody changed the post in between, instead of
  overwriting their version. The error body carries the post's current
  `updatedAt`, so a client can show what it is now or reload.
- Exposed as `ifUnmodifiedSince` (Node, MCP `update_post`) and
  `if_unmodified_since` (Python).

Omitting the field is byte-for-byte the previous behaviour, last write wins.

It is a body field rather than the `If-Unmodified-Since` header on purpose:
HTTP-date has one-second granularity while `updatedAt` is sub-second, so two
edits inside the same second would compare equal — exactly the case worth
catching — and several integrations are form-shaped with no header control.

## 2026-09-10 — Posts say who wrote them

Node **1.29.0** · Python **0.29.0** · MCP **1.34.0**

### Added

- **`author` and `approver` on every post**, from both the list and the single
  read and from the writes that return a post, so a client never has to guess
  whether a field is present. Each is `{ id, name, image }`, or null: `author`
  when that account no longer exists, `approver` unless the post is approved.
  `name` falls back to "Teammate" for an account without one.
- `userId` and `updatedAt` are documented on `Post`. Both have been returned all
  along; `author` carries the same person as `userId` with a display name.
- `TeamActor` in the Node and Python type packages.

Additive: nothing changes shape and no field is removed.

## 2026-09-10 — Roles enforced across the API; automations cannot bypass approval

Node **1.28.0** · Python **0.28.0** · MCP **1.33.0**

### Changed

- **Viewers are read-only everywhere.** Media (upload, presign, finalize,
  multipart, update, delete, labels), labels, templates, hashtag groups,
  calendar notes, channel sets, schedules, RSS feeds and
  `POST /api/analytics/refresh` all now answer `403 FORBIDDEN` for a viewer's
  key. Only posts and channels enforced this before; the rest were documented
  as read-only for viewers and were not.
- **Billing is owner-only.** `POST /api/billing/portal` and the three credit and
  channel-slot checkout endpoints answer `403 FORBIDDEN` for every other role.
  Any member could previously open the portal or buy add-ons on the owner's
  card.
- **Contributors no longer manage channels.** `DELETE` and `PATCH
  /api/channels/{id}` and channel connection now require owner, admin or
  approver. The spec named contributor as allowed; that has been corrected in
  every surface. Channel sets move the other way and now need only a role that
  can edit posts, so contributors keep choosing which connected accounts a post
  goes to.
- **`requireApproval` on schedules and RSS feeds is forced to `true` for roles
  without `post:publish`** — on create and on every update, including an update
  that does not send the field. A contributor could previously create a
  recurring schedule or an auto-publishing feed with the flag off and publish
  continuously without review, which defeated the role entirely. Recurring
  schedules have no draft mode, so every contributor-created schedule was a
  bypass. This matches the rule `requestApproval` on a single post has always
  followed.

If you issue API keys to teammates, check the role behind each key before
upgrading: a key held by a viewer will start getting 403 on writes, and a key
held by a contributor will start getting moderated automations.

## 2026-09-10 — Channel settings endpoint documented; viewer role enforced on channels

Node **1.27.0** · Python **0.27.0**

### Added

- **`PATCH /api/channels/{id}`** is now in the spec, with `channels.update()`
  (Node) and `channels.update()` (Python): the per-channel `metricsSyncEnabled`
  and `inboxSyncEnabled` opt-ins for X channels.
- `Channel` gains `needsReconnect`, `autoRenews` and `updatedAt`, which the API
  has returned all along; `accountType` is documented nullable.
- `GET /api/channels/{id}/options` documents every `type` the API returns
  (`subreddits`, `flairs`, `blogs`, `channels`, `locations`, `creator_info`),
  not only boards and playlists.

### Changed

- Disconnecting or reconfiguring a channel, connecting a new one, and creating,
  renaming or deleting a channel set now require a role that can manage
  channels (owner, admin, approver, contributor). Viewers, documented as
  read-only, could do all of these; they now get 403 FORBIDDEN.
- `GET /api/organizations/{id}` and `POST /api/organizations` return only the
  documented `Organization` fields. The raw row, including billing state and
  credit balances, was being returned to every member.
- Non-integer ids on channel and organization routes answer 400 instead of 500.

## 2026-09-10 — Rescheduling a partial post re-sends its failed channels

Node **1.26.2** · Python **0.26.2** · MCP **1.32.1**

### Fixed

- **`PUT /api/posts/{id}` with `status: 'scheduled'` on a partial post** now
  re-queues exactly the channels that failed. Previously the post showed as
  scheduled, nothing was sent at the time, and it dropped straight back to
  partial. Published channels are never re-sent. The `status` prose in every
  SDK said "failed/partial posts still auto-reset to draft", which had been
  stale since partial posts started keeping their status; corrected.
- **Tumblr `tags`** accepts the comma-separated string Tumblr's own API uses as
  well as an array. A string used to be accepted at create time and fail at
  publish. Any other shape is now rejected with 400 VALIDATION_ERROR instead
  of failing later.
- **Tumblr notes** (comments, reblogs, likes) for a post published to a side
  blog are read from that blog; they were requested from the primary blog and
  came back empty.

## 2026-09-10 — Output schemas on every hosted tool

MCP **1.32.0**

### Added

- **`outputSchema` on all 20 hosted tools.** OpenAI's review flagged the 15
  plain tools (the 5 widget tools already declared one): without a schema the
  host sees only an opaque JSON blob in a text block. Each schema is derived
  from the webapp handler that produces the response, not guessed.
- **`structuredContent` alongside it.** Declaring an output schema obliges the
  handler to return structured data — the SDK rejects the whole call when it is
  missing — so both halves ship together, injected at the same registration
  seam the annotations use rather than at 15 call sites. Failures set `isError`
  instead, which is the SDK's documented escape from output validation.
- The schemas are deliberately lenient (every field optional and nullable,
  numerics accept string-encoded values, objects pass extras through): a strict
  schema would turn a cosmetic review warning into failed tool calls.

### Changed

- `check:annotations` now also asserts every hosted tool declares an
  `outputSchema`, and runs in CI before the image is built and on
  `prepublishOnly`. Verified by removing a schema: the guard fails.

## 2026-09-10 — MCP tool profiles + complete tool annotations

MCP **1.31.0**

### Changed

- **The hosted MCP server now serves a 20-tool `core` profile by default.**
  OpenAI rejected the ChatGPT app (v1.0.1, 2026-09-09) because tool
  annotations "do not appear to match the tool's behavior" and must be
  "explicitly set to true or false (not null) for every tool". Seventy-two
  tools is also more than a reviewer can verify or a model can choose from
  well. `core` is the publishing workflow only: channels, posts, media,
  analytics and the five interactive panels. Every tool a panel calls back
  into stays in `core`. The local stdio server (`npx @bulkpublish/mcp-server`)
  still defaults to `full`; `BULKPUBLISH_TOOL_PROFILE=core|full` overrides
  either. `view_quota` / `get_quota_usage` are `full`-only, which also ends the
  `BULKPUBLISH_HIDE_BILLING` split between the two directories.
- **All four hints are explicit booleans on every tool.** `idempotentHint`
  was previously unset on most tools, and several values were re-derived from
  what the endpoint does under the review definitions: `update_*` is
  destructive (it overwrites the previous value), `publish_post` /
  `retry_post` / `publish_story` / `approve_post` are destructive (a live post
  cannot be recalled from here), `create_post` / `update_post` /
  `create_schedule` / `create_rss_feed` / `update_schedule` /
  `update_rss_feed` are open-world (they arm content to publish to public
  platforms), `upload_media` is open-world (it fetches the given URL), and the
  panel loaders (`compose_post`, `view_*`) are read-only because the call
  itself only fetches — any action in the panel is a separate call to a tool
  with its own hints. Each entry now carries a written justification;
  `npm run check:annotations --table` prints them for the submission forms.
- Registering a tool without an annotations entry now throws at startup
  instead of shipping unannotated.

## 2026-09-09 — Template quota enforced per kind

Node **1.26.1** · Python **0.26.1**

### Fixed

- **The 200-template cap was shared across kinds, not per kind as documented.**
  The spec, Node JSDoc, Python docstring and MCP tool description already said
  captions and first-comment snippets each get their own 200 — the server
  counted both kinds together, so an org with 200 caption templates got
  `LIMIT_REACHED` creating its first snippet. The count query now scopes by
  `kind`. No SDK method signature changed; the Node JSDoc and Python docstring
  wording is tightened from "per organization" to "per organization per kind"
  to match the spec exactly.

## 2026-09-09 — Instagram collaborators on carousels

Node **1.26.0** · Python **0.26.0** · MCP **1.30.0** · spec

### Fixed

- **`platformSpecific.instagram.collaborators` now applies to a carousel.**
  It was honoured on `feed_photo`, `feed_video` and `reel` and silently
  dropped on `carousel` — the post published with no co-authors and no
  error. Instagram takes the field on the carousel itself rather than on its
  individual items, which is where it is now sent. A `story` cannot carry
  co-authors at all, and the field is documented as ignored there.
- **`bulkpublish.__version__` reported `0.21.0`** while the package shipped
  as `0.25.0`. It now tracks the real version.

### Changed

- The spec, the Node JSDoc, the Python docstring and the MCP tool schema all
  state which post types `collaborators` applies to, matching how `trialReel`
  beside it has always been documented.
- `guides/platforms.md` examples dropped the leading `@` from collaborator
  usernames. The field is passed through as written and the contract has
  always said without it, so the examples were teaching a value that does not
  work.

## 2026-09-09 — Client connect links

Node **1.25.0** · Python **0.25.0** · MCP **1.29.0** · spec

### Added

- **`clientConnectLinks` resource** (`bp.clientConnectLinks` / `bp.client_connect_links` / MCP
  `list_client_connect_links` / `create_client_connect_link` / `delete_client_connect_link`) —
  one-time links for a client to connect their own platform account into your
  organization, with no BulkPublish account of their own. `POST
  /api/client-connect-links` takes `name` (your own label for the client,
  never shown to them) and returns `{ clientConnectLink, url }`; the `url`
  is shown once and cannot be recovered afterward, since the server stores
  only its hash. The client picks the platform on the page itself, from a
  fixed set of twelve that use a plain OAuth redirect: instagram, x, tiktok,
  youtube, threads, pinterest, gmb, linkedin, reddit, discord, tumblr,
  snapchat. Facebook, Bluesky, Mastodon and Telegram are not offered here —
  each needs a credential form of its own rather than a redirect, and stays
  a manual connect by your own team. A link expires in 7 days or the moment
  an account is connected through it, whichever comes first; creating again
  always mints a new link rather than reusing one. `GET
  /api/client-connect-links` lists every link with its status (`pending` |
  `used` | `revoked` | `expired`) and, once used, which channel and platform
  it connected. `DELETE /api/client-connect-links/{id}` revokes a still-
  pending link; idempotent, and the posts or channel a used link already
  produced are untouched either way.

## 2026-09-09 — Client review links for a whole batch of posts

Node **1.24.0** · Python **0.24.0** · MCP **1.28.0** · spec

### Added

- **`reviewLinks` resource** (`bp.reviewLinks` / `bp.review_links` / MCP
  `list_review_links` / `create_review_link` / `delete_review_link`) — the
  multi-post counterpart of `posts.share()` / `posts.unshare()`. One link
  covers up to 50 posts at once (`POST /api/review-links` with `postIds` and
  an optional team-only `name`), so an agency can hand a client one URL to
  review a whole batch — a week's schedule, a campaign — instead of one link
  per post. Every post id must belong to the caller's organization. Unlike
  the single-post link, creating again never reuses a token: each call mints
  a new link, even for the same posts. `GET /api/review-links` lists every
  link in the organization with its post count; `DELETE
  /api/review-links/{id}` revokes one without touching the posts it covered.

## 2026-09-09 — Deleting media after publish frees the storage it counted

spec

### Fixed

- **`deleteMediaAfterPublish` freed storage but not the storage figure.** The
  media-storage usage in `GET /api/quotas/usage` (`usage.mediaStorageMB`) summed
  every file in the workspace, including files whose original had already been
  deleted after publishing. Turning the option on freed the stored file while the
  reported usage never moved, so it appeared to do nothing. Usage now counts only
  files whose original is still stored. No request or response shape changed, and
  no SDK method changed — but the value you read back for media storage will drop
  for any workspace that has used the option, and uploads that were being refused
  against a full allowance may now be accepted.
- The media record itself is unchanged: it stays listed by `GET /api/media` with
  its preview and its original `sizeBytes`, flagged `isOriginalDeleted: true`.

## 2026-09-09 — Saved first-comment snippets

Node **1.23.1** · Python **0.23.1** · MCP **1.27.1** · spec

### Added

- **`kind` on post templates** — `caption` (default, unchanged behaviour) or
  `first_comment`. `templates.list()` takes an optional `kind` filter and
  `templates.create()` an optional `kind` field; name uniqueness is scoped per
  kind, so a caption and a first-comment snippet can share a name. Existing
  templates are all `caption` and every existing integration is unaffected —
  omitting `kind` anywhere behaves exactly as it did before this release.

## 2026-09-09 — Every thread part is length-checked

Node **1.23.0** · Python **0.23.0** · MCP **1.27.0** · spec

### Fixed

- **A thread's parts past the first were never measured.** `content` on a
  thread post is only its head part, so the per-platform character check saw
  part 1 and nothing else; `platformThreadParts` was never measured at all. An
  over-long part 3 was accepted, then rejected by the platform mid-thread,
  which leaves the post `partial` with its earlier segments already public and
  no way to take them back. Every part is now checked against every platform
  the post targets — on create, on update, and on a recurring schedule — and an
  over-long one is refused with 400 `VALIDATION_ERROR` naming the part number,
  the platform and its limit.
- **A per-platform override is measured against its own platform's limit.**
  A platform's `platformThreadParts` list replaces `threadParts` for that
  platform when it has entries, exactly as it does at publish time, so those
  are the parts checked for it.

Lengths count the way each platform counts: a URL is 23 characters on X and
Mastodon and its real length elsewhere, so a link-heavy part is not rejected
for length it does not have.

## 2026-09-09 — Custom video covers on Instagram and Facebook

Node **1.22.0** · Python **0.22.0** · MCP **1.26.0** · spec

### Added

- **`platformSpecific.instagram.coverUrl`** — the still shown before a video or
  Reel plays, as a public image URL. Instagram accepts either a cover image or
  a cover *moment* (`thumbnailTimestamp`) and rejects a request carrying both,
  so when both are sent only `coverUrl` is forwarded. Both apply to post types
  `feed_video` and `reel`.
- **`platformSpecific.facebook.thumbnailUrl`** — the same idea for a Facebook
  video or Reel. Facebook only accepts a cover once the video exists, so it is
  applied after the video publishes and lands a moment after the post. A cover
  that cannot be fetched, or that Facebook rejects, leaves the video published
  with Facebook's own chosen frame rather than failing the post.

### Fixed

- **`platformSpecific.instagram.thumbnailTimestamp` now applies to a feed video,
  not only a Reel.** Both post through the identical container, but only the
  Reel path read the field, so a timestamp set on a `feed_video` post was
  silently dropped. No request shape changed; a value that was being ignored is
  now sent.

### Documented

- **`platformSpecific.instagram.trialReel` applies to the `reel` post type
  only.** It has always been read on the Reel path alone, so a `feed_video`
  carrying it published as an ordinary reel with no indication that the trial
  had been dropped. Behaviour is unchanged; the spec, the MCP tool schema, the
  Python docstring and the platform guide now all say so, and
  `graduationStrategy` is marked as ignored unless `trialReel` is true.

## 2026-09-08 — Mention lookups say which Page they matched

MCP **1.25.0** · spec

### Added

- **`vanityName` on LinkedIn mention results.** `GET /api/channels/{id}/mentions`
  now returns the Page's URL slug alongside the token, because the token's
  display name is not enough to tell two similarly-named Pages apart — and the
  slug is what the search actually matched on. Additive and optional; other
  platforms do not send it, and nothing that ignores it changes behaviour.
  `search_mentions` says so in its description.

## 2026-09-08 — Reposts

Node **1.21.0** · Python **0.21.0** · MCP **1.24.0** · spec

### Added

- **Repost post type** on X, Threads, Bluesky and Mastodon:
  `postTypeOverrides.<platform> = "repost"` with the target in
  `platformSpecific.<platform>.repostId` (URL or ID; Threads needs the numeric
  post ID). The post's own text and media are ignored. Rolling out per
  account like the rest of the recent additions. MCP `create_post` enums and
  option schemas updated.

## 2026-09-08 — Post templates, review links, calendar notes

Node **1.20.0** · Python **0.20.0** · MCP **1.23.0** · spec

### Rollout

Everything in this entry, plus hashtag groups, media alt text and the
queue-move parameters from the previous entry, is switched on per account.
Until then the routes answer `403 { code: "FEATURE_DISABLED", feature }`.
Reads of posts expose `hasShareLink` (boolean) rather than the review-link
token, and only roles that can edit posts may create or revoke links.

### Added

- **Post templates.** `GET/POST /api/templates`, `GET/PUT/DELETE
  /api/templates/{id}`: named, org-wide post text to start a new post from
  (up to 200; names unique). Node `bp.templates`, Python `bp.templates`, MCP
  `list_templates`, `create_template`, `update_template`, `delete_template`.
- **Review links.** `POST /api/posts/{id}/share` returns a read-only page
  URL (`/p/<token>`) anyone can open without signing in, showing the post's
  text, media, destinations and timing; the first call creates the token
  (201), later calls return it (200), `{ regenerate: true }` replaces it.
  `DELETE` revokes. Posts now carry `shareToken`. Node `bp.posts.share` /
  `unshare`, Python `bp.posts.share` / `unshare`, MCP `share_post`,
  `unshare_post`.
- **Calendar notes.** `GET /api/calendar-notes?from&to`, `POST`, `PUT/DELETE
  /api/calendar-notes/{id}`: free text pinned to a calendar day with a
  colour; never published. Node `bp.calendarNotes`, Python
  `bp.calendar_notes`, MCP `list_calendar_notes`, `create_calendar_note`,
  `update_calendar_note`, `delete_calendar_note`.

## 2026-09-07 — Hashtag groups, media alt text, queue position

Node **1.19.0** · Python **0.19.0** · MCP **1.22.0** · spec

### Added

- **Hashtag groups.** `GET/POST /api/hashtag-groups` and
  `GET/PUT/DELETE /api/hashtag-groups/{id}`: named sets of 1-30 hashtags,
  org-wide, up to 100 per organization. Hashtags are normalised (leading `#`,
  deduplicated case-insensitively); spaces or punctuation are rejected with
  `400 VALIDATION_ERROR`, a duplicate name with `409 CONFLICT`. Node
  `bp.hashtagGroups`, Python `bp.hashtag_groups`, MCP `list_hashtag_groups`,
  `create_hashtag_group`, `update_hashtag_group`, `delete_hashtag_group`.
- **Media alt text.** `PATCH /api/media/{id}` with `{ altText }` sets the
  file's accessibility description; `GET /api/media` and `GET /api/media/{id}`
  return it. Sent to Instagram (feed photos and carousel images), LinkedIn and
  Bluesky. Node `bp.media.update(id, { altText })`, Python
  `bp.media.update(id, alt_text=...)`, MCP `update_media`.
- **Queue position.** `GET /api/posts/queue-slot?position=end` returns the slot
  after the last pending scheduled post (the bottom of the queue); `next`
  stays the default. Node `bp.posts.queueSlot(tz, 'end')`, Python
  `bp.posts.queue_slot(position="end")`, MCP `get_queue_slot` `position`.
  `excludePostId` leaves a post's own slot out of the booked set when the
  answer is for rescheduling that post.
- **Mentions and options endpoints documented** as they behave: LinkedIn on
  `/api/channels/{id}/mentions` (with the `notice` field), `q`/`subreddit`
  and the Threads `locations` type on `/api/channels/{id}/options`.

## 2026-09-07 — LinkedIn mentions, Threads topic and location tags

Node **1.18.0** · MCP **1.21.0** · spec

### Added

- **LinkedIn mentions.** `content` accepts `@[Display Name](urn:li:organization:ID)`
  for a Page and `@[Display Name](urn:li:person:ID)` for a person. The token
  publishes as a real mention on LinkedIn and as plain `@Display Name` on every
  other channel of the same post, and counts as `@Display Name` toward every
  character limit. `GET /api/channels/{id}/mentions` (and `search_mentions`)
  now works on LinkedIn channels: the query is a Page's URL slug, matched
  exactly, and each result's `handle` is the ready-to-paste token. A
  personal-profile channel borrows a connected Page's access for the lookup and
  returns a `notice` when none is connected. Reserved LinkedIn formatting
  characters elsewhere in the text are escaped at publish time.
- **Threads `topicTag` and `locationId`** in `platformSpecific.threads`. One
  topic per post without a leading `#` (periods and ampersands are rejected
  with `400 VALIDATION_ERROR`); `locationId` is a numeric place ID from
  `GET /api/channels/{id}/options?q=<place>` on a Threads channel, which
  answers `{ unavailable: true }` until the account has granted location
  tagging. Both apply to the root post of a thread only.
- **`get_channel_options`** (MCP) takes optional `q` and `subreddit`, matching
  what the endpoint already accepted for Reddit and now uses for Threads.

## 2026-09-07 — Organizations and notifications

Node **1.17.0** · Python **0.18.0** · spec

Two endpoints that have been in the published spec for a while had no SDK
method, so nothing could be written against them without hand-rolling a
request.

### Added

- **`organizations`**: `list()` and `create()`. `list()` returns every
  organization the key's user belongs to, with the role held in each. Where a
  user owns several, the `plan` reported is the highest among them, because
  owned organizations share a plan and that is the figure the app enforces.
- **`notifications`**: `list()`, `markRead()`, `delete()`, `preferences()` and
  `updatePreferences()`. `list()` returns a page plus `unreadTotal`, which
  counts unread across the account rather than the page and is unaffected by
  `unreadOnly`, so the number means the same thing however the list is
  filtered.

Both are available to an API key and **not** to an OAuth token. Account
administration is outside the OAuth scope allowlist, so it outlives a
disconnection and no third-party token reaches it whatever the user approved.
That is also why neither gained an MCP tool: the MCP server authenticates over
OAuth, and the tool would 403 on every call.

### Fixed

- **`Notification`** was missing four fields the endpoint returns
  (`userId`, `organizationId`, `organizationName`, `data`), and in the Python
  SDK it also had `id` as a string and the read flag as `read` rather than
  `isRead`. Corrected against the route.
- **`NotificationPreferences`** was missing `emailOnChannelSlots` and
  `inAppInbox`.
- Python's `__init__.__version__` had drifted a minor version behind
  `pyproject.toml`. Both now read 0.18.0.

### Not added

- **Webhooks.** They are registered, capped by plan and delivered by nothing:
  the delivery job has no callers, its queue has no worker, and the columns
  that would record a delivery have never been written. An SDK method would
  have published a contract for a feature that does not function.

## 2026-09-05 — Thread media, member capabilities

Node **1.16.0** · Python **0.17.0** · MCP server **1.20.0** · spec + Postman

### Added

- **`threadMediaFiles` on the post object**, returned by `GET /api/posts` and
  `GET /api/posts/{id}`. Media referenced by `threadParts[].mediaFileIds`,
  resolved to full objects and de-duplicated across parts. It is NOT in
  `mediaFiles`, which carries only the media on the post itself, so a client
  that reads `mediaFiles` alone renders a thread without its images. Typed in
  both SDKs; the MCP `get_post` description now says which field holds what.
- **`capabilities` in the `GET /api/channels` envelope**: `canCreatePosts`,
  `canPublishPosts`, `canApprovePosts` for the member whose key made the
  request. Check it before a write instead of learning the answer from a 403.
  Typed as `MemberCapabilities` in both SDKs.
- **`threadParts` documented on the response object.** It was already accepted
  on create and update and already returned; it had simply never been described
  as a field you get back.

### Notes

- `channels.list()` in the Python SDK is annotated `List[Channel]` but returns
  the response envelope, so read `["channels"]`. That predates this release and
  is shared by `labels.list()` and `schedules.list()`. Left as-is: changing it
  is a breaking change across the SDK rather than a documentation fix. The
  docstring now says so and the example was corrected.

## 2026-09-03 — Analytics filters, period comparison, post history and link performance

Node **1.15.0** · Python **0.16.0** · MCP server **1.19.0** · spec + Postman

### Added

- **Shared analytics filters** on `GET /api/analytics/summary`, `/engagement`,
  `/account` (channels/platforms only) and the new `/links`: `channelIds`,
  `platforms`, `labelIds` (comma-separated), `postFormat` (`post` | `thread`)
  and `mediaType` (`text` | `image` | `video`, by the post's first media file).
  A post must match every filter that is set. The legacy `channelId` still
  works and is merged into `channelIds`. Channel/platform filters also narrow
  the per-platform breakdowns to the matching rows of a cross-post.
- **`compare=1`** on summary and engagement: the equal-length window before
  `from` comes back as `previous` (totals; engagement also returns its
  `byDay`) with `previousWindow {from, to, days, available}`. `available` is
  false — and `previous` null — when that window would reach past the 30-day
  statistics-retention floor, i.e. comparison works for windows of 15 days
  or fewer.
- **`GET /api/analytics/post-history?postId=`** — every stored metrics
  snapshot for one post, per platform, oldest first. `post_metrics` is
  append-only, so this is the trend since publish (about one point per
  6-hour sync; weekly for opted-in X channels).
- **`GET /api/analytics/links`** — every bulkpubli.sh short link for a post
  published in the window with its click count, short URL, destination host,
  platform, account and post. Clicks are measured by BulkPublish's redirector,
  so they exist on every network.
- **Engagement response**: `byDay[]` now carries every metric (`reach`,
  `likes`, `comments`, `shares`, `saves`, `clicks`, `videoViews`,
  `engagements`, `posts`) plus a per-platform `platforms` map; `byPlatform`
  entries carry the same full set; new `byChannel[]`; each post has
  `engagements`, `reach`, `postFormat`, `mediaType` and `labels[]`; each
  `platformMetrics[]` entry has `channelId`, `accountName`, `reach`,
  `engagements`, `fetchedAt`; new `publishedCount`, `from`, `to`, `filters`.
  All additive — nothing was removed or renamed.
- **`sort`** accepts `reach`, `saves`, `clicks`, `videoViews`, `engagements`
  and `engagementRate` too. New **`topBy`** / **`topOrder`** rank `topPosts`
  by any metric, best or worst. **`heatmap=1`** returns `postTimes` for
  engagement-weighted best-time-to-post views.
- Node: `AnalyticsFilterParams`, `analytics.postHistory()`, `analytics.links()`,
  full response types (`EngagementBucket`, `EngagementDayData.platforms`,
  `AnalyticsPostHistoryResponse`, `AnalyticsLinksResponse`, …).
  `analytics.account()` now takes the shared filters and dates.
- Python: the same keyword arguments (`channel_ids`, `platforms`, `label_ids`,
  `post_format`, `media_type`, `compare`, `top_by`, `top_order`, `heatmap`),
  `analytics.post_history()` and `analytics.links()`, sync and async.
- MCP: `get_analytics` accepts the filters and `compare`.

## 2026-09-02 — Spec prose: edit keeps existing channel rows; `unconfirmed` also covers processing timeouts (docs only, no package bump)

### Changed

- **`PUT /api/posts/{id}` with `channels`** now documents the server behaviour:
  rows for channels that stay on the post keep their publish state (a channel
  that already published is not re-published on the next publish); removed
  channels are dropped, new ones added as `pending`.
- **`postPlatforms[].status = 'unconfirmed'`** description now also covers the
  case where the platform was still processing an upload when polling stopped
  (long video transcodes). As before: check the account, then retry with
  `republish: true` only if the post is not live.

- **`DELETE /api/posts/{id}`** returns `409 PUBLISH_IN_PROGRESS` while a post is
  publishing/processing. **`POST /api/posts/{id}/publish`** on a failed/partial
  post re-sends its failed channels; `400 UNCONFIRMED_REQUIRES_REPUBLISH` when
  only unconfirmed rows remain. **`POST /api/posts/{id}/story`** is single-flight
  per post+platform (`409 STORY_IN_PROGRESS`) and reports a lost response as
  `422 STORY_UNCONFIRMED`. **`POST /api/posts/bulk`** `retry` honours
  `maxRetries` and `delete` skips in-flight posts (`skippedInProgress`).
  Editing a partial post no longer resets it to draft.

## 2026-08-31 — Package homepage points at the product site (node 1.14.1, python 0.15.1, mcp 1.18.1)

### Changed

- **`homepage` / `Homepage` is now https://www.bulkpublish.com** on the npm and PyPI packages
  instead of the GitHub repo. The registry listings led with the source repo,
  which is not where someone evaluating the SDK wants to land. `repository`
  and `Issues` still point at GitHub, so the source is one click away on both
  registry pages.

### Fixed

- **Python `Documentation` URL 404'd.** It pointed at
  `https://bulkpublish.com/docs/api`, which does not exist on the marketing
  site; the API reference lives at `https://app.bulkpublish.com/docs`.


## 2026-08-31 — Media list: real `total` + server-side `type` filter (node 1.14.0, python 0.15.0, mcp 1.18.0)

### Added

- **`GET /api/media` now returns `total`** — the count of files matching the
  filters across ALL pages. Clients were showing `files.length` (capped at
  `limit`, max 100) as the library size, so libraries with more than 100 files
  read as exactly 100.
- **`GET /api/media` accepts `type=image|video`** (matches the MIME type
  prefix), so image/video filtering is server-side instead of filtering only
  the fetched page. Surfaced in the node SDK (`ListMediaParams.type`,
  `ListMediaResponse.total`), python SDK (`type=` kwarg), the MCP
  `list_media` tool, Postman, and the media-uploads guide.

### Fixed

- **Python docstring drift:** `media.list()` claimed the response carried
  `totalPages` — it never did (and `total` only exists as of this release).


## 2026-08-29 — Schedule surface docs: where API-created schedules appear in the app (mcp 1.17.6)

### Changed

- **`list_schedules` / `create_schedule` tool descriptions and the
  `/api/schedules` OpenAPI prose now say where schedules surface in the web
  app**: managed on the Repeat Posts page, upcoming runs projected on the
  Calendar, and a post record existing only once an occurrence fires (carrying
  `recurringScheduleId`). Agents kept concluding schedules were "not created"
  because nothing showed in post lists before the first run.
- **Drift fix:** `list_schedules` claimed schedules return a "cron expression" —
  the model is `frequency`/`timeOfDay`/`dayOfWeek`/`dayOfMonth`, and always has
  been.

## 2026-08-29 — Challenge unauthenticated `initialize` with 401 + WWW-Authenticate (mcp 1.17.5)

### Changed

- **Hosted MCP server: `initialize` now requires credentials.** A packet capture
  of Grok Bot's connector (Cursor MCP runtime) showed it never requests any
  `/.well-known/*` path and never receives a 401 during connect — such clients
  start the OAuth flow ONLY from a 401 + `WWW-Authenticate` challenge. With the
  handshake fully anonymous they connected, listed all tools, then had nowhere
  to sign in ("didn't provide a sign-in link"). Unauthenticated `initialize` now
  returns the same 401 challenge `tools/call` always did. Keyed clients
  (`?key=`, `Bearer bp_…`, `X-BulkPublish-Key`, Smithery `?config=`) and OAuth
  token holders are unaffected — regression-checked locally (8-case matrix).
  `tools/list` and resources stay anonymous for bare scanners, and
  `server-card.json` now reports `authentication: { required: true, type:
  "oauth2" }` instead of `false`. Hosted-server-only; no REST/SDK surface.

## 2026-08-29 — Serve OAuth protected-resource metadata at the bare root path too (mcp 1.17.4)

### Fixed

- **Hosted MCP server: RFC 9728 root fallback for OAuth discovery.**
  `GET /.well-known/oauth-protected-resource` (no `/mcp` suffix) 404'd; only the
  path-suffixed document existed. Clients that connect through the anonymous
  `initialize`/`tools/list` path never see our 401 `WWW-Authenticate` challenge,
  so they have no `resource_metadata` hint and fall back to the bare root path —
  Grok Bot showed "didn't provide a sign-in link" instead of starting OAuth.
  The root path now rewrites to the suffixed route, so the two documents are the
  same handler and cannot drift. No auth behavior changed: anonymous
  initialize/tools-list, `?key=` connectors, and the 401-on-`tools/call`
  challenge are all as before (regression-checked locally). Hosted-server-only —
  no REST contract change, no SDK/spec surface touched.

## 2026-08-27 — Extra channel slots open to every plan (node 1.13.2, python 0.14.2, mcp 1.17.3)

### Changed

- **Extra channel slots are purchasable on every plan, Free included.**
  `POST /api/quotas/channel-slots/checkout` no longer returns
  `403 SLOT_PLAN_INELIGIBLE` for Free organizations (the code remains reserved),
  and channel-limit `403 QUOTA_EXCEEDED` errors now include
  `addon: "channel_slot"` on every plan. The per-subscription seat clamp rose
  from 20 to 100 (`count` clamped to 1..100) — it is an abuse guard, not a
  product limit. Updated in both spec copies, the Postman collection, the Node
  and Python type docs, and the MCP quota tool description.

## 2026-08-26 — Drop outbound-webhook wording, correct the PyPI platform count (node 1.13.1, python 0.14.1, mcp 1.17.2)

### Removed

- **Every mention of outbound webhooks.** The BulkPublish API has no webhook
  delivery: the `webhooks` table is written by a CRUD endpoint and read by a
  quota counter, and nothing else in the codebase ever reads it — its
  `lastTriggeredAt` and `failureCount` columns are never written by anything.
  Documenting a limit for it (`limits.webhooks`, `usage.webhooks`) meant the
  SDKs and the MCP quota widget advertised a capability that does not exist.
  Removed from the Node types, the Python type docs, the MCP quota table, and
  the OAuth scope prose in both spec copies.

  This does not touch the publishing API, which is real and unchanged.

### Fixed

- **PyPI advertised 11 platforms.** `pyproject.toml`'s `description` is the
  summary line PyPI renders, and it had never been updated past 11 — the README
  in the same package said 15. The advertisable count is 15.

## 2026-08-26 — SDK parity sweep, corrected utility types, OpenAPI 3.1 nullability (node 1.13.0, python 0.14.0)

### Added

- **Node SDK: twelve account-level methods that only existed in Python.**
  `listApiKeys`, `createApiKey`, `deleteApiKey`, `apiKeyUsage`,
  `apiKeyUsageHistory`, `quotaUsage`, `listNotifications`,
  `getNotificationPreferences`, `updateNotificationPreferences`,
  `listOrganizations`, `linkPreview` and `activityLog`. Their response types
  were already declared in `types.ts` — only the methods were missing, so a
  Node consumer had no way to read quotas (including the channel-slot add-on
  state), API-key usage, notifications, organizations or the activity log.
- **Python SDK: the `platforms` resource**, sync and async, mirroring Node's.
  Both clients now expose the same nine resource namespaces. Without it a
  Python caller could not check platform availability before offering a connect
  button or creating a post against a platform in state `off`.
- `ApiKeyUsage`, `ApiKeyPerKeyUsage`, `ApiKeyUsageHistoryEntry`,
  `NotificationPreferences`, `UpdateNotificationPreferencesParams`,
  `Organization` and `LinkPreview` types in the Node SDK.

### Fixed

- **Python's utility types described a contract the server does not return.**
  Traced each against its route rather than the existing docstring:
  - `ApiKeyUsage` claimed `{used, limit, remaining, resetsAt}`; the route
    returns `{today, limit, plan, perKey[]}` — three of four names wrong. The
    `api_key_usage()` docstring and its example were wrong to match.
  - `NotificationPreferences` claimed `{email, push, publishSuccess,
    publishFailure, weeklyDigest}`; every one of those is invented. The real
    columns are `emailOnFailure`, `emailOnTokenExpiry`, `inAppPublished`,
    `inAppFailed`, `inAppScheduleReminder`, `inAppTokenExpiry`.
  - `Organization` typed `id` as a string (it is an integer) and omitted
    `plan` and `ownerId`.
  - `LinkPreview` omitted `domain`.
- **`ListNotificationsResponse` omitted `unreadTotal`** in both SDKs. The
  server returns it deliberately counted account-wide rather than from the
  page, so clients reconstructing it from `notifications.filter(...)` under-
  report it on any paginated fetch.
- **`nullable: true` in an `openapi: 3.1.0` document.** 3.1 does not define the
  keyword, so 36 fields that are routinely null — `publishedAt` on an
  unpublished post, `recurringSchedule` on a one-off, media `width`/`height` —
  were advertised to every 3.1 consumer and generator as never-null. Now
  `"type": ["x", "null"]`; `redocly lint` goes from 36 errors to valid.
- **The two `openapi.json` copies had diverged in both directions.** This one
  documented `/api/api-keys` (4 paths) that the in-app copy did not; the in-app
  copy documented the live OAuth 2.1 `/api/oauth/token` and `/api/oauth/revoke`
  that partners reading this spec could not see. Both now carry all of them
  with matching tag declarations, and are identical apart from
  `/api/push/tokens`, which stays webapp-only as a mobile-app internal.
- **Channel slots were still documented as "a one-time $2.99 purchase valid 30
  days"** in the `quotas/usage` description here, in the webapp copy, and in
  the Postman collection. They have been a seat-based subscription at $2.99 per
  slot per month since the model changed; the checkout endpoint's own
  description was already correct. The documented slot shape also gains
  `autoRenews`, which the response has carried since.
- **The engagement endpoint claimed "eleven of the fifteen platforms" and
  "exactly four" with no comment API.** Snapchat's handler returns
  `unsupported: true`, making five of sixteen. All sixteen classifications
  re-verified against the handlers.

## 2026-08-23 — Agent-readiness: operationIds, per-operation OAuth scopes, widget CSP, server card (mcp 1.17.1)

### Changed

- **Every operation in both spec copies now has a unique `operationId`** (76 in
  the webapp copy, 79 here including the api-keys endpoints). Names follow the
  resource-verb convention (`listPosts`, `createPost`, `getQueueSlot`, …) so
  LLM function-calling imports and SDK generators get stable, descriptive ids.
- **Per-operation `security` now declares the minimal OAuth scope** next to the
  API-key scheme (e.g. `oauth2: [posts:write]` on `POST /api/posts`), traced
  from `webapp/src/lib/oauth-server/scopes.ts` `SCOPE_MAP`. Operations OAuth
  tokens cannot reach at all (organizations, notifications, checkouts,
  api-keys, `POST /api/analytics/refresh`, `DELETE /api/channels/{id}`) list
  only `apiKey` — the existing prose in the oauth2 scheme description already
  documents that boundary. `/api/oauth/token` and `/api/oauth/revoke` are
  `security: []` (they are how you GET a token). This repo's spec copy also
  gains the `oauth2` security scheme it was missing.
- **mcp-server 1.17.1**: widget HTML now embeds a `Content-Security-Policy`
  `<meta>` (injected at build time by `scripts/embed-ui.mjs`, same origin lists
  as `_meta.ui.csp`), and `/.well-known/mcp/server-card.json` gains the
  top-level `name`, `description`, `version`, `serverUrl` fields agents expect
  (the `serverInfo` shape stays for MCP-initialize-style readers).
- Postman collection, Node and Python SDKs are unchanged: none of them surface
  `operationId` or per-operation security, and no endpoint, field, or default
  moved.

## 2026-08-22 — Snapchat is live: platform counts corrected everywhere

### Changed

- `info.description` in both spec copies (this repo and the webapp's
  `public/openapi.json`) went from "14 social media platforms" to **15** —
  Snapchat's Public Profile API access is approved and the platform is a normal
  connect option now. The count still deliberately excludes Reddit, which stays
  off pending Reddit API approval.
- Same correction in the Postman collection, the Python package docstring and
  README, the Node README and package description, `mcp-server/server.json`,
  and both Cursor plugin manifests — those variously claimed 11, 14 or 16.
- No schema, enum, default or endpoint changed: Snapchat's post types
  (`story`, `saved_story`, `spotlight`), options and media rules were already
  documented across the spec, SDKs and MCP tools as of 2026-08-20.

## 2026-08-22 — Engagement: comment-scoped notice + disconnected-channel error (spec only)

### Added

- **`GET /api/posts/{id}/engagement`: `engagement.commentsNotice`** — why the
  COMMENT list specifically is empty, set whenever the comment read did not
  succeed (missing token, a declined gate such as X analytics being off, a
  platform API error, or no thread existing for the post). `notice` mixes
  comment- and reaction-scoped messages; clients that render only comments
  should show `commentsNotice`, and treat empty `comments` with the field
  absent as a genuine measured zero. Source: `EngagementData` in the webapp's
  `lib/platforms/types.ts`; every handler that can fail a comment read sets it.
- **Same endpoint: per-platform `error` documented** — set when the live read
  threw, or when the post is published (`platformPostId` present) but the
  channel has no stored token and needs reconnecting. `engagement: null` plus
  `error` means the post IS live and the data could not be read; `null` without
  `error` means the post never published to that channel.

No SDK code changes: neither the node nor the Python SDK types this endpoint's
per-platform payload beyond passthrough. Spec + webapp copy updated; Postman
regeneration pending.

## 2026-08-21 — Channel slots become a monthly subscription (node 1.12.0, mcp 1.17.0, python 0.13.0)

### Changed

- **`POST /api/quotas/channel-slots/checkout` is now a seat-based SUBSCRIPTION
  purchase** ($2.99 per slot per month), replacing the one-time 30-day slot.
  Body gains optional `{ count }` (default 1, clamped 1..20). With no existing
  slot subscription the response is unchanged (`{ url, checkoutId }` → hosted
  checkout); with an existing one the server increases its seats (prorated) and
  returns `{ updated: true, seats }` with **no redirect** — clients must handle
  both shapes. New `400 SLOT_MAX_REACHED` at the 20-slot cap. Slots renew with
  the subscription, and slots no connected channel is using are auto-canceled
  or reduced shortly before renewal (email sent), so orgs are never billed for
  unused headroom. Spec + Postman updated.
- **`GET /api/quotas/usage`: `channelSlots.slots[]` entries gain `autoRenews`**
  (boolean) — whether the slot renews with the subscription or lapses at
  `expiresAt`. Typed in the node SDK, documented in the Python types and the
  MCP `get_quota_usage` tool description.

## 2026-08-21 — Fix long-stale quota-usage SDK types (node 1.11.1, python 0.12.1)

### Fixed

- **`GET /api/quotas/usage` response types corrected in both SDKs.** The node
  `QuotasUsageResponse` claimed per-resource `{used, limit, allowed}` objects
  (`daily`, `monthly`, `scheduled`, …) and the Python `QuotaUsage` claimed
  `posts`/`channels`/`media` dicts — shapes the server has never returned. The
  real response (source: `getAllUsage()` in the webapp's `lib/quotas/check.ts`,
  returned verbatim with `organizationId` added by the route) is
  `{organizationId, plan, limits, subscription, channelSlots, usage}` where
  `usage` holds flat counters (`channels`, `postsToday`, `postsThisMonth`,
  `pendingScheduled`, `scheduledToday`, `apiKeys`, `webhooks`,
  `recurringSchedules`, `mediaStorageMB`, `labels`, `orgMembers`,
  `xApiSpendDcents`, `xCreditDcents`, `aiRunsUsed`, `aiRunsLimit`,
  `aiCreditDcents`, `subscriptionRefundCount`) that pair with `limits` keys.
  Node adds a `QuotasPlanLimits` interface for `limits`; `channelSlots` (added
  in 1.11.0 / 0.12.0, already correct) is now non-optional. The Python
  `quota_usage()` docstring example (`quotas['posts']['used']`) was updated to
  the real keys.
- **Python `__version__` was stale** (`0.11.0` while pyproject said `0.12.0`);
  both now read `0.12.1`.


## 2026-08-21 — Extra channel slots add-on (node 1.11.0, mcp 1.16.0, python 0.12.0)

### Added

- **`POST /api/quotas/channel-slots/checkout`** — creates a checkout for
  the Extra Channel Slot add-on (fixed price $2.99; no request body, unlike the
  PWYW credit checkouts). One purchase grants one slot valid 30 days: it raises
  the org's effective total channel limit by one and allows one channel above
  the per-platform cap (slots are generic and shared across platforms).
  Purchase is Pro/Business-only (`403 SLOT_PLAN_INELIGIBLE`); granted slots keep
  working on any tier until expiry. Added to openapi.json and the Postman
  collection.
- **`GET /api/quotas/usage` now returns `channelSlots`** —
  `{ active, slots: [{id, expiresAt}], baseChannelLimit, effectiveChannelLimit }`.
  Typed in the node SDK (`QuotasUsageResponse.channelSlots`) and the Python SDK
  (`QuotaUsage.channelSlots`); the MCP `get_quota_usage` tool description now
  mentions it.
- **Channel-limit `403 QUOTA_EXCEEDED` errors** on paid plans carry a new
  `addon: "channel_slot"` field signalling that buying a slot (not only a plan
  upgrade) lifts the limit.

### Behavior notes

- When a slot expires (or its order is refunded) and the org is left over its
  limit, the webapp suspends the most recently connected excess channels —
  paused with tokens kept, not disconnected — after 7-day and 1-day warning
  emails.

## 2026-08-19 — Snapchat platform (node 1.10.0, mcp 1.15.0, python 0.11.0)

### Added

- **Snapchat is the 16th platform** (`snapchat`, display name "Snapchat"),
  mirroring webapp commit 396624a. Added to every platform enum — openapi
  Channel + PlatformAvailability schemas, node `Platform` union, MCP
  `PLATFORM_ENUM` / `platformSpecific` / `platformContent` /
  `postTypeOverrides`, Postman example body, and the manage-channels skill.
- **Post types** (`postTypeOverrides.snapchat`): `story` (default; the caption
  is NOT sent to Snapchat), `saved_story` (title max 45 chars, defaults to the
  caption's first line truncated), `spotlight` (video only, 6–60s; the caption
  becomes the description, max 160 chars, truncated; hashtags clickable).
- **Media rule:** every Snapchat post requires exactly ONE file — images
  jpg/png, videos mp4/mov, vertical, 5–60s (Spotlight 6–60s), max 1GB.
- **`platformSpecific.snapchat`** is keyed by BulkPublish channel id (flat
  object also accepted): `title` (Saved Story title, 45 chars),
  `locale` (Spotlight, default `en_US`), `saveToProfile` (Spotlight only,
  default true; false sends `skip_save_to_profile`). Documented across
  openapi, node JSDoc, python docstrings, MCP zod schemas, the platforms
  guide, and the plugin skills.
- **Metrics:** impressions, reach, likes, comments, shares, clicks, videoViews
  (never saves) — added to the support matrix. Engagement (individual
  comments/reactions) and `_firstComment` are NOT supported on Snapchat; the
  unsupported-first-comment lists now include it.
- **Character limit 160** documented — used only as the Spotlight description
  / Saved Story title fallback.

### Changed

- README platform count 14 → 15 and Snapchat added to the enumerations and the
  Supported Platforms table. The count still deliberately excludes Reddit
  (switched off pending Reddit API approval), matching `info.description` in
  the webapp's openapi.json, which remains "14 social media platforms".
- Versions bumped: node 1.9.0 → 1.10.0, mcp-server 1.14.2 → 1.15.0,
  python 0.11.0 (from 0.10.0).

## 2026-08-19 — X metered reads now consume the org's X budget

### Changed

- **Follow-up (same day):** the separate per-day read cap is gone — reads and
  writes draw from ONE monthly X budget (pro $3/mo, business $10/mo, rescaled
  from $5/$15), and metered reads are unavailable on the Free plan even with
  credits. Description updated in openapi.json + Postman; still docs-only.

- **`GET /api/quotas/x-usage` description** (openapi.json + Postman): metered X
  reads (metrics sync, engagement, user search, health checks) are now billed
  to the org's monthly X budget — plan allowance first, purchased credits as
  overage — instead of being absorbed by BulkPublish; a per-day read cap
  remains as a circuit breaker. `absorbedDcents` stays in the response for
  compatibility but only covers historical pre-2026-08 usage. Response shape
  unchanged, so the SDKs are untouched and unbumped.

## 2026-08-17 — the API docs now point at the MCP server

### Changed

- **`openapi.json` (`info.description`)**: the `/docs` intro said only
  "Publish to 15 social media platforms from a single API" and mentioned MCP
  nowhere, while `/docs` also strips Scalar's own MCP buttons — so the one
  page developers land on gave no route to the MCP server at all. It now
  carries a short "Using this API from an AI agent" section: the hosted
  endpoint `https://mcp.bulkpublish.com/mcp` (OAuth 2.1, or `?key=`), the
  local `npx -y @bulkpublish/mcp-server` setup, and a link to the AI toolkit.
  Mirrors the webapp copy at `webapp/public/openapi.json`.
- **Platform count corrected to 14.** 15 counted Reddit, which is switched off
  pending Reddit API approval; verified against `GET /api/platforms/public`.
  Docs-only — no endpoint, field, or enum changed, so the SDKs are untouched
  and unbumped.

## 2026-08-16 — `bulk_posts` is an open-world tool

### Fixed

- **MCP server (1.14.2)**: `bulk_posts` was annotated `openWorldHint`
  absent (reported as false) even though its `retry` action re-publishes
  posts to the connected third-party platforms — exactly what `retry_post`
  does, and that one was already `openWorldHint: true`. The hint describes
  a tool's widest reach, so `bulk_posts` now sets it too. `delete` and
  `reschedule` remain internal-only; `destructiveHint` is unchanged.

## 2026-08-16 — Fix `openai/widgetCSP` field names (ChatGPT widget scanning)

### Fixed

- **MCP server (1.14.1)**: the ChatGPT compatibility key
  `_meta["openai/widgetCSP"]` was being handed the same camelCase object as
  the MCP Apps standard `_meta.ui.csp` (`connectDomains` /
  `resourceDomains`). ChatGPT's key expects **snake_case**
  (`connect_domains` / `resource_domains`), so it saw no recognized domain
  list and the OpenAI plugin directory's tool scan failed with
  *"openai/widgetCSP must contain at least one CSP or redirect domain list"*.
  The OpenAI key is now derived from the same `csp` object under snake_case
  names, so the two cannot drift.

  No behavior change for Claude or any other MCP client: `ui.csp` is
  untouched, and the domains allowed are identical on both keys.

## 2026-08-15 — New platform status `unconfirmed`; opt-in `republish` on retry

Mirrors webapp commit `bedafa4`.

### Added

- **New per-platform status `unconfirmed`** (joins pending, publishing,
  published, failed, processing). Terminal: the publish request may have
  reached the platform but its response was lost — the post may already be
  live. Never auto-retried.
- **`POST /api/posts/{id}/retry` accepts an optional JSON body
  `{ "republish": boolean }`** (default `false`; server resolves
  `body?.republish === true`). Without it, only `failed` platforms are
  retried; if the post has `unconfirmed` platforms and no failed ones, the
  endpoint returns 400 with code `UNCONFIRMED_REQUIRES_REPUBLISH`. Passing
  `republish: true` also retries unconfirmed platforms — check the account
  first, since the post may already be live and retrying can duplicate it.
- Synced: `openapi.json` + Postman collection, node SDK (`PlatformStatus`
  union, `posts.retry(id, { republish })`, **1.9.0**), python SDK
  (`posts.retry(post_id, republish=...)`, `PostPlatform` docstring,
  **0.10.0**), MCP server `retry_post` tool (**1.14.0**), curl
  quick-reference example.

## 2026-08-15 — Metrics audit: Reddit and Discord report per-post metrics; X reports saves

Every platform's metrics/engagement/account-analytics wiring was verified
against the platform's current official API documentation. Three under-claims
were real and are fixed server-side; the doc surfaces here are re-synced.
The response schemas are unchanged — only which platforms/keys carry data.

### Changed

- **Reddit now reports per-post metrics** — likes (`score`), comments
  (`num_comments`) and shares (`num_crossposts`) via `GET /api/info`. It no
  longer appears in `unmeasuredPlatforms`, and `metricSupport.reddit` /
  `supportedMetrics` list `likes, comments, shares` (plus `linkClicks`).
  Impressions are still not claimed: `view_count` is null through the data API.
- **Discord now reports per-post metrics** — likes (sum of `reactions[].count`)
  and comments (the started thread's `message_count`). No views field exists on
  the Message resource, so nothing else is claimed.
- **X now reports `saves`** — `public_metrics.bookmark_count` was already being
  fetched and is now surfaced as the `saves` metric instead of a
  platform-specific extra. Quote counts remain in `platformSpecificMetrics`.
- **The unmeasured list shrank and its wording is now precise**: Google
  Business and Telegram have no readable metrics API; Tumblr reports only a
  combined note count that cannot be split into likes/reblogs/replies (so it
  stays unmeasured, but the platform is not metric-less); LinkedIn
  personal/profile channels stay unmeasured because the Member Post Analytics
  API is approval-gated, not because the platform lacks one.
- **Fixed a false doc claim**: the spec said "Pinterest reports no likes or
  comments" — Pinterest's pin analytics return `TOTAL_REACTIONS` and
  `TOTAL_COMMENTS`, and the server has always mapped them. The support matrix
  in `guides/platforms.md` and both spec copies now match the server's
  `METRIC_SUPPORT` table exactly.
- Synced: `openapi.json`, node SDK JSDoc (1.8.4), python SDK docstrings
  (0.9.5), MCP server tool description (1.13.1), `guides/platforms.md`.

## 2026-08-15 — Post engagement now covers eleven platforms, not seven

`GET /api/posts/{id}/engagement` previously returned `unsupported: true` for
eight of the fifteen platforms. Four of those eight had a readable comment API
the whole time, so the endpoint was reporting "this network has no comments"
about networks that do. Implemented in the webapp handlers and re-documented
here; the response schema is unchanged.

### Changed

- **`GET /api/posts/{id}/engagement` description** — now names exactly which
  platforms return what, instead of "e.g. TikTok".
  - **Newly returning data:** Reddit (comment tree; votes are anonymous so it
    sets `reactionsUnsupported`), Tumblr (notes — replies and
    reblogs-with-commentary become `comments`, likes and bare reblogs become
    `reactions`), Discord (reactors, plus replies in a thread started from the
    message) and X (replies via conversation search + liking users).
  - **X is gated and says so:** reads are billed per tweet and per user, so
    `comments`/`reactions` come back empty with an explanatory `notice` unless
    the channel has `metadata.metricsSyncEnabled` and the org is inside its
    daily read budget. X replies also come from recent search, which only
    covers the last 7 days.
  - **Still `unsupported: true`, now with a `notice` explaining why:** TikTok
    (comments are Research-API only), Pinterest (v5 exposes no Pin comments),
    Google Business (reviews attach to the location, not the post) and Telegram
    (a bot only learns of comments through pushed updates).

No SDK, MCP or integration change: none of them wrap this endpoint — it is
documented in `openapi.json` only.

## 2026-08-08 — Reddit, Discord and Telegram options documented (node SDK 1.8.3, python SDK 0.9.4, MCP 1.13.0)

Reddit, Discord and Telegram have been publishable for a while, but no surface
described what they accept in `platformSpecific`. Traced from the handlers
(`webapp/src/lib/platforms/reddit.ts`, `discord.ts`, `telegram.ts`) and the
worker that feeds them (`publish.worker.ts`, which passes
`post.platformSpecific[platform]` to the handler).

### Added

- **`platformSpecific.reddit`** — `{ subreddit, title, type, url, flairId, thumbnailUrl }`. `subreddit` is required, falling back to the one stored on the channel; `webdev`, `r/webdev` and `/r/webdev` are all accepted. `title` defaults to the first line of `content` truncated to 300 characters. The submission kind is derived, not set: image attached → `image`, video → `video`, `type: "link"` or `url` → `link`, else `self`. A media post accepts exactly one file. Also documented: Reddit returns HTTP 200 on a rule rejection (surfaced as a failed post), and media submissions confirm asynchronously with a 20-second timeout after which the post fails with a "may still have appeared" warning — verify before retrying to avoid a duplicate.
- **`platformSpecific.discord`** — `{ channelId }`, required. The inner `channelId` is the target Discord *text channel* snowflake, which is **not** the BulkPublish channel id used as the outer key; a connected Discord "channel" in BulkPublish is an entire server. Publishing uses a global bot token rather than the per-user OAuth token, so a failure is never a reconnect situation and the channel is never flagged `needs_reconnect` — the causes are bot permissions.
- **`platformSpecific.telegram`** — documented as accepting **no options**; the destination chat is fixed when the channel is connected. Content is sent without a parse mode (so `&`, `<`, `>` are safe and Markdown is not rendered), media is fetched by URL (5 MB images / 20 MB video, well under Telegram's upload limits), and text over the 1,024-character caption limit is posted as a second message alongside captionless media rather than being truncated.
- **The channel-id-keyed shape is now documented generally.** `reddit`, `discord` and `tumblr` nest options under the BulkPublish channel id (`{"reddit": {"12": {…}}}`) because each connected account commonly targets a different subreddit / Discord channel / blog. A flat object is also accepted and applies to every channel of that platform. Previously only the Tumblr guide mentioned this.
- **Object schemas** for `reddit`, `discord`, `telegram` and `tumblr` in `PlatformSpecific` in both OpenAPI copies — they were described in prose only (Telegram not at all) and had no `properties` entries. Character limits and post types for the four platforms were also missing from the platforms guide's tables (Reddit 40,000, Discord 2,000, Telegram 4,096, all post type `post`).
- **MCP `create_post` / `update_post`** now expose real field shapes for these four platforms instead of empty `passthrough()` objects, so a model gets field hints rather than guessing (Reddit's required `subreddit` in particular). Both the channel-keyed and flat shapes validate. `postTypeOverrides` gained the missing `mastodon`, `reddit`, `discord`, `telegram` and `tumblr` keys, all `post` — they were valid server-side but rejected by the tool schema.

### Fixed

- **`reddit.thumbnailUrl` is documented as optional, matching the handler.** An in-flight draft of this entry claimed the poster-frame fallback was never implemented; it was traced against a worktree branched before the fallback landed. `reddit.ts` does fall back to `videoFile.posterUrl`. What genuinely differs from Pinterest is that Reddit has no *attached-image* fallback — a media post accepts exactly one file, so a video post cannot also carry a cover image. Every surface says that now.
- The node SDK JSDoc and python SDK docstring for `platformSpecific` listed only eight platforms; they now cover Reddit, Discord, Telegram and Tumblr too. The node package description still advertised "11 platforms" — corrected to 15.
- **"All platforms support `_firstComment`" was wrong.** Five do not: Discord, Pinterest, TikTok, Google Business and Tumblr have no `publishComment` implementation, so the base handler returns "does not support first comments". The post still publishes and the comment is recorded as `failed` — documented in the guide and the OpenAPI description, along with the fact that `_firstComment` sits at the **top level** of `platformSpecific` rather than inside a platform key (resolution site: the first-comment block of `publish.worker.ts`, which reads it off the whole object).
- The Discord section's character-limit note and the link-tracking paragraph both omitted **Google Business (1,500)** from the list of limits tighter than Discord's 2,000.

## 2026-08-08 — Pinterest video-pin cover images (node SDK 1.8.2, python SDK 0.9.3, MCP 1.12.3)

### Added

- **Reddit video posts no longer hard-require `platformSpecific.reddit.thumbnailUrl`.** Same fallback as the Pinterest cover below: an omitted thumbnail falls back to the video's auto-extracted poster frame (resolution site: `publishPost` video branch in `webapp/src/lib/platforms/reddit.ts`); it only fails when neither exists. The webapp composer also gained media-library pickers for all three cover/thumbnail fields (Pinterest, YouTube, Reddit) — the API contract is unchanged (still URL strings).

- **`platformSpecific.pinterest.coverImageUrl`** on `POST /api/posts` / `PUT /api/posts/:id`. Pinterest requires a cover image on video pins; until now nothing could set one, so every `video_pin` failed with "A video pin needs a cover image". The field is optional: when omitted the server falls back to an image attached alongside the video, then to the video's auto-extracted poster frame (resolution site: `publishVideoPin` in `webapp/src/lib/platforms/pinterest.ts`), and fails only when all three are missing. Documented in both OpenAPI copies, the Postman collection, the node SDK JSDoc, the python SDK docstring, the `create_post`/`update_post` MCP tool schemas, and the platforms guide (which also picks up the previously undocumented `dominantColor`).

## 2026-08-05 — `platformContent` values must be strings (python SDK 0.9.2)

### Changed

- **The server now rejects non-string `platformContent` values with 400 `VALIDATION_ERROR`.** `platformContent` maps platform name → caption *string* (e.g. `{"youtube": "clip #fyp"}`). A client that sent nested objects (`{"youtube": {"content": "..."}}`) previously had them stored verbatim and the post crashed at publish time with `content.split is not a function`; the malformed shape is now caught at create/update. Documented in both OpenAPI copies. The node SDK and MCP server already typed this as string-valued (no change); the python SDK's `platform_content` tightens from `Dict[str, Any]` to `Dict[str, str]` (0.9.2 — also fixes `__version__` lagging at 0.9.0). Postman examples were already string-valued.

## 2026-08-01 — `GET /api/posts` ordering (node SDK 1.8.1, python SDK 0.9.1, MCP 1.12.2)

### Changed

- **`GET /api/posts` is ordered by the timestamp that applies to each post**, newest first: `publishedAt` if the post is live, else `scheduledAt` if it is due, else `createdAt`, with `id` descending as a tiebreaker. It previously ordered by `createdAt` alone, so a post drafted weeks before it published sorted among the day it was *written* rather than the day it went live — on a real account a post published today sat 92 rows down its own Published listing. Drafts and scheduled posts are unaffected in practice, since their applicable timestamp is the one they were already sorted by. Documented in the spec, the Postman collection, both SDK list methods, and the `list_posts` MCP tool. No request or response field changed.

## 2026-08-01 — tool descriptions no longer steer the host model (MCP 1.12.1)

Raised by the Anthropic MCP Directory review.

### Fixed

- **`get_analytics` and `search_mentions` no longer tell the model to avoid its own tools.** Their appended "use this when…" hints ended with "never use web browsing for this" and "never use built-in web search". A tool description states what the tool does and when it is useful; which tool to reach for is the host model's decision. Both hints now describe the tool only, and the comment above `TOOL_USE_HINTS` says so for future entries.
- **`search_mentions`'s hint described the wrong tool.** It read as brand/keyword monitoring across social media; the tool returns @mention *suggestions* for a single connected channel, which is what the hint now says.

## 2026-08-01 — link tracking: `linkClicks` and `linkTrackingOverride` (node SDK 1.8.0, python SDK 0.9.0, MCP 1.12.0)

Catches the public spec and every SDK up with the shortlink feature, which shipped server-side without its contract-sync fan-out.

### Added

- **`linkTrackingOverride` on `POST /api/posts` and `PUT /api/posts/:id`.** Per-post override for link tracking (`bulkpubli.sh`): `true` forces links in the post to be shortened and their clicks counted, `false` forces them to publish as written, `null` (the default) inherits the organization's Link Tracking setting. Exposed as `link_tracking_override` in the python SDK, `linkTrackingOverride` in the node SDK and on the `create_post` / `update_post` MCP tools.
- **`linkClicks` on metrics and engagement responses**, plus `totals.linkClicks` and `totalLinkClicks`. Clicks on `bulkpubli.sh` short links, measured by BulkPublish rather than reported by the platform. It sits **outside** `latest` on `GET /api/posts/:id/metrics` because it is not a platform snapshot, and it is deliberately **not** folded into `clicks`/`totalClicks` — one visit can register in both, so adding them double-counts. Because we measure it ourselves it is available on every platform, including those that report no per-post metrics at all, so `supportedMetrics` always contains it. Bot and link-preview traffic is excluded; it is 0 for organizations that have not enabled Link Tracking.
- **`sort` and `order` on `GET /api/analytics/engagement`.** `sort` accepts `date` (default), `impressions`, `likes`, `comments`, `shares` and `linkClicks`; `order` is `asc`/`desc` (default `desc`). Both apply to `allPosts`. Added to `analytics.engagement()` in both SDKs. Not surfaced on the MCP server, which has no engagement tool.
- **`largeUrl` on `MediaFile`** — the 1200px-wide webp derivative for lightboxes, alongside the existing `thumbnailUrl` (160x160 crop) and `previewUrl` (400px). For videos all three come from an extracted poster frame. `null` on media uploaded before the derivative existed, until the backfill runs.
- **`POST /api/organizations/leave`** was missing from the public spec copy.

### Documented

- **Shortening can be skipped to protect a publish.** A short URL is 28 characters and can be *longer* than the link it replaces, and validation runs on the rewritten text — so shortening is skipped for any channel where the rewrite would push the post past that platform's character limit, rather than failing a post the composer accepted. The post publishes with its original links and no short link is minted for that channel. See [Character Limits](guides/platforms.md#character-limits).
- **Python `update()` cannot clear a nullable field.** `_snake_to_camel_dict` drops `None` rather than sending JSON `null`, so `update(post_id, link_tracking_override=None)` leaves the existing override in place. Pass an explicit `True`/`False`, or call the REST endpoint directly. Pre-existing behaviour, now stated in the docstring.

### Fixed

- **`info.description` said 11 platforms.** The platform enum has carried 15 for some time (Reddit, Discord, Telegram and Tumblr were added without updating the prose). Corrected in both spec copies.
- **The public spec copy had drifted from the webapp's.** It is now rebased on `webapp/public/openapi.json` verbatim, which reorders keys throughout — the only intentional divergence left is the `/api/api-keys*` surface and its two tags, which are public-SDK-only. Diffing the two now yields nothing but those.

## 2026-07-29 — analytics accuracy: engagementRate semantics (node SDK 1.7.2, python SDK 0.8.2)

### Fixed

- **`avgEngagementRate` on `GET /api/analytics/engagement` was averaged over only the posts with non-zero engagement.** The server stores `engagement_rate` as engagements ÷ impressions and writes 0 when impressions is 0, so filtering on `rate > 0` dropped every post that genuinely got no engagement — 66% of measurable rows in production — and reported a mean over only the posts that performed. It is now averaged over every row with `impressions > 0`, which is exactly when the stored rate is meaningful. Expect this number to go DOWN, and to be correct.
- **`engagementRate` on `GET /api/analytics/account` is now `null`, never `0`.** No platform handler computes an account-level engagement rate — the internal `getAccountAnalytics` contract has no such field — so the column was its default 0 on every row and was indistinguishable from a measured 0%. Both SDKs already typed it as nullable, so this is not a breaking change. For a real rate use `platformMetrics[].engagementRate` from the engagement endpoint.

### Documented

- **`platformMetrics[].engagementRate` vs the post-level `engagementRate`** on the engagement response are different numbers: the post-level value is the mean over the post's channels that were measurable, the per-channel value is that one channel's own rate. Rendering the post-level average beside a single channel's counters shows one network's percentage next to another network's zeros.
- **`profileViews` is Facebook-only** (`page_views_total`) and **`websiteClicks` is Google-Business-only**. A 0 on any other platform means "not reported", not "measured zero".

## 2026-07-29 — RFC 9207 issuer validation on the MCP OAuth server (MCP 1.11.0)

### Added

- **`iss` on every authorization response.** RFC 9207, required by the MCP 2026-07-28 spec (SEP-2468): the authorization server names itself in the redirect back to the client, so a client configured with several authorization servers cannot be tricked into redeeming our code at a different one (the "authorization server mix-up" attack). The value is byte-identical to the `issuer` in `/.well-known/oauth-authorization-server` — including its trailing slash, which `URL.href` adds to an origin-only URL — because clients compare the two as exact strings. `authorization_response_iss_parameter_supported: true` is now advertised in the authorization-server metadata so clients know to validate it.
- **`application_type` survives Dynamic Client Registration.** SEP-837: desktop and CLI clients register as `native` so an authorization server knows not to reject their localhost redirects. It was echoed in the registration response but dropped from the sealed `client_id`, so reading the client back lost it. We accept any registered `redirect_uri`, so no request that previously worked behaves differently.

### Changed

- **Consent screen restyled to match `app.bulkpublish.com/login`.** It was styled from scratch — system font stack, bordered input, dark button, drop shadows, and an amber (`#d97706`) that is not our accent — so next to the app's own sign-in it read as a different product. Now uses the app's Inter/DM Sans, logo, card geometry, filled input, and accent pill button. The light-only palette is deliberate: the dark-mode block was where the off-brand amber lived, and the webapp is light-only.
- **`@modelcontextprotocol/ext-apps` 1.7.2 → 1.7.5.**

### Notes on MCP 2026-07-28

The v2 SDKs (`@modelcontextprotocol/core`/`server`/`client`, all 2.0.0) implement the new spec; this server still runs `@modelcontextprotocol/sdk` 1.29.0, whose newest protocol version is `2025-11-25`. Migrating is tracked separately — it retires the `initialize` handshake and `Mcp-Session-Id`, requires `Mcp-Method`/`Mcp-Name` headers, and replaces server-initiated elicitation/sampling with Multi Round-Trip Requests. Our transport is already stateless (`sessionIdGenerator: undefined`, fresh server per request), so the architectural shift is not a rewrite. Dynamic Client Registration is now formally deprecated in favour of Client ID Metadata Documents, with a twelve-month minimum window.

## 2026-07-29 — platform variants: LinkedIn company pages gated separately (node SDK 1.7.1, python SDK 0.8.1, MCP 1.10.1)

### Added

- **`variants` on `GET /api/platforms` entries** — sub-platforms gated independently of their parent, keyed by the channel `accountType` they cover. Today the only one is `linkedin.organization` (company pages): LinkedIn requires the Community Management API that company pages use to be the *only* product on its application, so pages live in a separate LinkedIn app with its own review and can be paused while personal-profile posting is fully live. The platform-level state describes personal profiles — check `variants.organization` before offering a company-page connect. Each variant carries `label`, `enabled`, `state`, `reason`, `canConnect`, `canPublish`, `message`, and (owners/admins only) `envVar`. A variant is never more permissive than its parent: a platform in state `off` means every variant is off too.
- **`accountType` on `PLATFORM_DISABLED` errors** from post create, bulk create and publish-now, naming the variant that is unavailable when a variant — rather than the whole platform — is what blocks the write. Absent when the platform itself is off.

### Fixed

- **Python package version was reported two ways.** `pyproject.toml` said 0.8.0 while `bulkpublish.__version__` still said 0.7.1. Both now read 0.8.1.

## 2026-07-28 — per-metric support on analytics responses (node SDK 1.7.0, python SDK 0.8.0, MCP 1.10.0)

### Added

- **`metricSupport`, `supportedTotals`, `partialTotals` and `conditionalMetrics` on `GET /api/analytics/engagement`**, plus **`supportedMetrics`** on every `platformMetrics` entry and on each platform of `GET /api/posts/{id}/metrics`. Platform support is not all-or-nothing: each platform reports a *different subset* of the eight metric columns, and the server stores all eight as NOT NULL integers, so a field the platform API never returns was persisted as `0` and was indistinguishable from a measured zero. X reports impressions/likes/comments/shares only — never reach, saves, clicks or video views — so an X-only account saw four confident zeroes that were not measurements. A key absent from `supportedMetrics` / `supportedTotals` must be rendered as unavailable (a dash), never as `0`. `partialTotals` names the platforms excluded from an otherwise-real total; `conditionalMetrics` flags supported-but-permission-gated metrics (Facebook insights need `read_insights`).
- **`metricsDisabledChannels` on the engagement response** — channels whose metrics sync is switched off, whose posts therefore contribute zeroes. X is the only platform this applies to: its reads are billed, so per-post sync is opt-in per channel and runs at most once every 7 days. `POST /api/analytics/refresh` will not produce X figures for a channel that has not opted in.

### Fixed

- **Bluesky reported no saves.** `app.bsky.feed.defs#postView` carries `bookmarkCount` — the atproto equivalent of a save — and it was never read. Bluesky now reports `saves`.
- **Negative counts are clamped to 0.** LinkedIn documents that `likeCount` can go negative (an unlike on a *sponsored* share counts as organic while the original like never did). Stored raw it subtracted from org-wide totals; `engagementRate` is now computed from the clamped values too.
- **Pinterest pins always reported 0 likes and 0 comments.** The server sent `metric_types=LIFETIME`, which is in neither of Pinterest's two `metric_types` enum sets. Pinterest tolerated it (the parameter's documented default is "all") so impressions, clicks and saves still came through — but an invalid value cannot request `TOTAL_REACTIONS` / `TOTAL_COMMENTS`, so engagement was permanently zero. Those are now requested explicitly, with a fallback to the standard-only metric set because video metric names are valid for video pins only.
- **Threads post metrics never returned anything.** The insights call included `reach`, which is a Threads *user*-level metric; Meta rejects the whole request when any metric is invalid. `reach` is gone (and correctly reported as unsupported for Threads), and off-platform `shares` are now summed with `reposts`.
- **Instagram account-level insights never returned anything.** The call requested `profile_views` and `website_clicks`, both removed from the IG User metric set; their replacements (`views`, `profile_links_taps`) are `total_value` metrics that cannot be combined with `period=day`. Split into two calls, so reach and views/link-taps are recorded again.

## 2026-07-28 — engagement metrics: unmeasured platforms + top-only mode (node SDK 1.6.1, python SDK 0.7.1)

### Added

- **`GET /api/quotas/usage` accepts `tz`** (IANA name, defaults to `UTC`) and the response gains **`usage.scheduledToday`** — posts scheduled FOR the current day, excluding `draft`/`failed`. It pairs with `limits.scheduledPerDay` (3/day on Free), which previously had **no** usage figure anywhere, so callers could not see the tightest limit in the product until a write 403'd. `tz` only picks the day boundary, so the figure matches the day the limit is enforced against; a malformed value falls back to `UTC`.
- Note the three post limits are distinct and must not be read interchangeably: `usage.postsToday` ↔ `limits.postsPerDay` (posts *created* today), `usage.scheduledToday` ↔ `limits.scheduledPerDay` (scheduled *for* today), `usage.pendingScheduled` ↔ `limits.maxPendingScheduled` (all pending, any date).

### Deprecated

- **`groupBy` on `analytics.engagement` (node + python) is deprecated and was always ignored.** The server has never read it; `byDay` is daily buckets, so passing `'week'`/`'month'` silently returned daily data. Aggregate client-side. The field is retained this release so existing builds keep compiling, and will be removed in the next major.

### Added

- **`GET /api/analytics/engagement?top=1`** returns only the ranked `topPosts` leaderboard; `allPosts` comes back as an empty array. For dashboards that render a short list and should not download every post in the window. `bp.analytics.engagement({ top: '1' })` (node), `bp.analytics.engagement(top=True)` (python).

### Documented

- **`unmeasuredPlatforms` on the engagement response**, plus `metricsSupported` on each `platformMetrics` entry. These name the platforms in the window that cannot report per-post metrics **at all**: Google Business, Telegram, Discord, Reddit and Tumblr have no metrics API, and LinkedIn exposes share statistics only for **organization** pages — personal/profile channels never report. Posts on those platforms are still counted in every total, **with zeroes**, so a zero for one of them means "not reported", not "measured zero". Previously nothing in the response distinguished the two, and clients rendered an unmeasurable post as a confident `0 impressions`.
- The engagement figures are a **synced snapshot** (every 6 hours, or on demand via `POST /api/analytics/refresh`) — not a live read of the platform. This was never stated.

## 2026-07-25 — Tumblr platform + platform availability (mcp-server 1.9.0, node SDK 1.6.0, python SDK 0.7.0)

### Added

- **Tumblr is now supported — 15 platforms.** `tumblr` is a valid value everywhere `platform` appears (post channels, `platformContent`, `platformSpecific`, `postTypeOverrides`, the `Channel` schema). Post type is `post`; content limit 32,768 characters.
- **`platformSpecific.tumblr` is keyed by channel ID**, because one Tumblr account can own several blogs and each connected channel may target a different one. Fields: `blogName` (defaults to the blog the channel was connected as), `title` (rendered as a heading), `tags` (array, no leading `#`), `link`, `sourceUrl`. List a channel's blogs with `GET /api/channels/{id}/options`.
- Tumblr media rules: up to **30 images**, **or exactly one video** — a video cannot be mixed with images in the same post. Content over 4,096 characters is split across multiple Neue Post Format text blocks automatically.
- **`GET /api/platforms`** — returns every supported platform with its current availability (`state`, `reason`, `canConnect`, `canPublish`, `message`). Disabled platforms are **included** with `enabled: false` rather than omitted, so callers can tell "switched off right now" from "not supported". `envVar` is returned only to organization owners/admins. Exposed as `bp.platforms.list()` (node), `bp.channels.list_platforms()` (python, sync + async), and the `list_platforms` MCP tool.
- **`platformAvailable`, `platformState`, `platformMessage` on the `Channel` object** — a channel can be perfectly healthy while its platform is switched off server-side.
- **`PLATFORM_DISABLED` (403)** on `POST /api/posts`, bulk create, and `POST /api/posts/{id}/publish` when a target platform is disabled server-side. Distinct from `FEATURE_DISABLED` (not on the org's plan): `PLATFORM_DISABLED` is temporary and resolves on its own, and posts already scheduled when a platform is disabled are **held, not failed** — they publish automatically once it returns. Do not delete and recreate them.
- New "Platform Availability" section in the platforms guide covering the three states (`on` / `connect_off` / `off`) and both error codes.

### Documented

- **`PATCH /api/posts/{id}` is now in the spec** — it was previously an undocumented route. It only accepts `recurringScheduleId` (pass `null` to detach a repeat schedule); every other field is now rejected with 400 and `unsupportedFields`. **To edit a post — including moving a draft to `scheduled` — use `PUT /api/posts/{id}`** with `{"status": "scheduled", "scheduledAt": "<future ISO 8601>"}`. Previously PATCH silently ignored those fields and still returned 200, which read as success.
- `platformSpecific` prose now documents the **Reddit** (`subreddit`, `title`, `flairId`, …) and **Discord** (`channelId`) option shapes, which were never described when those platforms landed.

## 2026-07-24 — approval gating for automated sources (mcp-server 1.8.0, node SDK 1.5.0, python SDK 0.6.0)

### Added

- **`requireApproval` (boolean, default false) on recurring schedules** — `POST /api/schedules` and `PUT /api/schedules/{id}`; also returned on the schedule object. Every occurrence the schedule generates lands with `approvalStatus` `pending` and the scheduler skips it until an approver releases it via `POST /api/posts/{id}/approve`.
- **`requireApproval` (boolean, default false) on RSS autopost feeds** — `POST /api/rss-feeds` and `PUT /api/rss-feeds/{id}`. Items auto-published from the feed land as `approvalStatus` `pending` and wait for approval. Only meaningful when `mode` is `publish` (draft items never publish on their own, and a feed force-demoted to draft by the plan gate stays ungated).
- Documented that creating a post with `repeatSchedule` while the post itself is approval-gated (`requestApproval`, or a contributor role) propagates the gate onto the created recurring schedule; editing such a post keeps the schedule's gate in step.
- Surfaces updated: openapi.json (4 request bodies + the `Schedule` schema), Postman collection (schedules + rss-feeds create/update bodies), node SDK (`CreateScheduleParams`/`UpdateScheduleParams`/`RecurringSchedule`, `CreateRssFeedParams`/`UpdateRssFeedParams` + resource JSDoc), python SDK (`Schedule`/`RssFeed` types, `schedules.create/update` docs, `rss_feeds.create/update` `require_approval` kwarg sync + async), MCP server (`create_schedule`, `update_schedule`, `create_rss_feed`, `update_rss_feed`), scheduling guide ("Gating automated sources").

### Fixed

- **Node SDK `schedules` resource used a stale cron-based model.** `SchedulesResource` declared its own local `RecurringSchedule`/`CreateScheduleParams`/`UpdateScheduleParams` with `cronExpression`/`content`/`mediaFiles`, which the API does not accept. It now uses the correct `frequency`/`timeOfDay`/`dayOfWeek`/`dayOfMonth`/`contentTemplate`/`mediaFileIds` types from `types.ts`, and the class example was corrected.

## 2026-07-24 — post approval flow (mcp-server 1.7.0, node SDK 1.4.0, python SDK 0.5.0)

### Added

- **Post approval flow (team roles Phase 2).** Posts now carry `approvalStatus` (`none` (default) | `pending` | `approved` | `rejected`), plus `approvedBy`, `approvedAt`, and `rejectionReason`. Approval is orthogonal to `status`; the scheduler skips `pending`/`rejected` posts even when scheduled and overdue.
- **`requestApproval` (boolean, default false)** on `POST /api/posts` and `PUT /api/posts/{id}` — holds a scheduled post for team approval (`approvalStatus` becomes `pending`). Forced server-side for API keys of members whose role lacks `post:publish` (contributors), regardless of the flag.
- **`approvalStatus` query param on `GET /api/posts`** — e.g. `pending` for the approval queue.
- **`POST /api/posts/{id}/approve`** — requires a role with `post:approve` (owner, admin, approver); releases a pending post (publishes immediately if its `scheduledAt` has passed). **`POST /api/posts/{id}/reject`** — optional `{reason}` (max 2000 chars); returns the post to draft with `approvalStatus` `rejected`; the author is notified. Both: 400 if not pending, 403 if the role lacks `post:approve`, 404 if not found.
- **`POST /api/posts/{id}/publish`** now returns `403 APPROVAL_REQUIRED` for roles without `post:publish`; publishing a pending/rejected post as an approver implicitly approves it.
- Surfaces updated: openapi.json + Postman collection (2 new requests, `requestApproval` in create/update bodies, `approvalStatus` list filter), node SDK (`posts.approve()` / `posts.reject()`, typed Post fields, params), python SDK (`posts.approve()` / `posts.reject()` sync + async, `request_approval` / `approval_status` kwargs), MCP server (`approve_post` / `reject_post` tools, `requestApproval` on create/update, `approvalStatus` on list_posts), guides (scheduling + authentication) and READMEs.

## 2026-07-19 — post update accepts `status` (mcp-server 1.6.2, node SDK 1.3.2, python SDK 0.4.2)

### Changed

- **`PUT /api/posts/{id}` now accepts an optional `status` (`'draft'` | `'scheduled'`)** to move a post between draft and scheduled. Previously a `status` field in the update body was ignored. Setting `'scheduled'` requires a future `scheduledAt` (in the request or already stored) and at least one channel; setting `'draft'` unschedules the post. Any other value is rejected (400). Omit `status` to leave it unchanged (failed/partial posts still auto-reset to draft on edit). To publish immediately, use `POST /api/posts/{id}/publish`.
- openapi.json (+ Postman collection) requestBody and endpoint prose updated (removed the "status is ignored / cannot be changed" note). Node SDK: `status` added to `UpdatePostParams` + an `update()` example. Python SDK: `status` documented on `posts.update()`. MCP: `status` enum input added to the `update_post` tool.

## 2026-07-18 — RSS custom-field caption tokens (docs) (mcp-server 1.6.1, node SDK 1.3.1, python SDK 0.4.1)

### Changed

- **openapi.json / mcp-server / node + python SDK types**: Documented that a feed item's own extra leaf fields (namespaced or not) can be used as `{fieldName}` caption tokens in addition to the standard set — the webapp editor surfaces a feed's real fields as pills after a preview. Docs/prose only; the `template` string is forwarded unchanged.

## 2026-07-18 — RSS polling hardening + link-card behavior docs (docs only, no SDK code changes)

### Changed

- **openapi.json prose** (mirrors the webapp copy):
  - `POST /api/posts` — documented that X and Mastodon count every URL as a flat 23 characters (server-side validation now measures content this way), and documented publish-time link-card behavior for text-only posts with a URL: Facebook `link` param, Bluesky external embed, LinkedIn `content.article` (no card if the page yields no title; LinkedIn's API never scrapes URLs), other platforms self-unfurl or render plain text (Instagram/TikTok caption links are not clickable).
  - `GET /api/rss-feeds` — documented polling behavior: conditional GET (ETag/Last-Modified), exponential error backoff (15 min → 24 h), auto-disable after 20 consecutive failed polls (`enabled` flips to false, `lastError` explains), and first-successful-poll backlog baselining.
- No request/response shapes changed; SDKs and MCP server are unaffected.

## 2026-07-18 — RSS field mapping (mcp-server 1.6.0, node SDK 1.3.0, python SDK 0.4.0)

### Added

- **RSS field mapping** — `fieldMapping` on `POST /api/rss-feeds` and `PUT /api/rss-feeds/{id}` (and in every feed response; `null` = the built-in default, which matches the previous behavior: template `"{title}\n\n{link}"`, no media, `stripHtml` true, `smart` truncation). Controls how each feed item becomes a post:
  - `template` (max 2000 chars) — tokens `{title} {link} {description} {content} {author} {categories} {feedName}`; a line whose tokens all render empty is dropped (defaults traced to `DEFAULT_FIELD_MAPPING` in `webapp/src/lib/rss/mapping.ts`).
  - `mediaField` (`none` default / `image` / `video` / `auto` = video else image) — the selected item enclosure is re-hosted to the org media library and attached to the post. Media selection is post-level; channels whose platform requires media (Instagram, TikTok, YouTube, Pinterest) are **skipped** for items lacking a usable enclosure, with the reason recorded in the activity log.
  - `stripHtml` (default `true`), `truncate` (`smart` default — word-boundary trim keeping a trailing link line / `hard` / `skip` = drop that channel), `hashtags` (max 500 chars, appended).
  - `channelOverrides` — per-channel **text** overrides keyed by channel id string (`template`, `hashtags`, `stripHtml`, `truncate`; `mediaField` cannot be overridden). Rendered per-channel text is written to the post's `platformContent`, so channels on the same platform share one text — the same model as composer overrides.
  - Node SDK: `RssFieldMapping`/`RssMappingChannelOverride` types + `fieldMapping` on create/update params. Python SDK: `RssFieldMapping`/`RssMappingChannelOverride` TypedDicts + `field_mapping` kwarg (`clear_field_mapping=True` sends `fieldMapping: null`). MCP: `fieldMapping` input on `create_rss_feed`/`update_rss_feed` (nullable on update to clear).
- The webapp also gained an internal `POST /api/rss-feeds/preview` (renders the feed's newest item per channel) — intentionally **not** in openapi.json, same as bulk-create.

## 2026-07-17 — channel sets, RSS autopost, multipart media uploads (mcp-server 1.5.0, node SDK 1.2.0, python SDK 0.3.0)

### Added

- **Channel Sets** — `GET/POST /api/channel-sets` + `PUT/DELETE /api/channel-sets/{id}`: saved channel groupings for one-click multi-channel targeting. Max 50 sets per organization; names are unique per org (duplicates fail with a 409, error code `DUPLICATE_NAME`). Node SDK `bp.channelSets`, Python SDK `bp.channel_sets`, and MCP tools `list/create/update/delete_channel_set`.
- **RSS Autopost** — `GET/POST /api/rss-feeds` + `PUT/DELETE /api/rss-feeds/{id}`: RSS/Atom feeds polled every 15 minutes; new items become posts on the chosen channels. Max 20 feeds per organization. `mode` defaults to `draft` (new items become draft posts for review); `publish` auto-publishes. Changing `feedUrl` re-baselines the feed — only items published after the change are posted, so the new feed's backlog is not flooded. Node SDK `bp.rssFeeds`, Python SDK `bp.rss_feeds`, and MCP tools `list/create/update/delete_rss_feed`.
- **Multipart media uploads** — `POST /api/media/multipart/create|complete|abort`: chunked direct-to-storage uploads for large files (videos up to 1GB; images stay capped at 100MB). Fixed 10MB part size, one presigned PUT URL per part (valid 3600s), ETag collected per part so a failed part can be retried alone; `complete` runs the same verification as `/api/media/finalize` and auto-aborts on failed assembly. Node SDK `media.createMultipart/completeMultipart/abortMultipart`, Python SDK `media.create_multipart/complete_multipart/abort_multipart`, MCP tools `create/complete/abort_multipart_upload`, and a new "Multipart Uploads" section in the media guide.
- openapi.json (+ Postman collection, regenerated) updated with the 7 new endpoints and the `Channel Sets` / `RSS Autopost` tags. The MCP server now exposes **48 tools**.

## 2026-07-16 — contract-drift audit (mcp-server 1.4.0, node SDK 1.1.0, python SDK 0.2.0, MCP registry 1.2.0)

### Fixed

- **MCP `create_schedule`/`update_schedule` rewritten to the server's real model** — `frequency`/`timeOfDay`/`dayOfWeek`/`dayOfMonth`/`contentTemplate` instead of the never-implemented `cronExpression`/`content` fields. The old `create_schedule` always returned a 400; the old `update_schedule` silently ignored content/cron changes. Python SDK `Schedule` type and docstrings updated to match.
- **MCP `get_queue_slot`** now takes `timezone` (the only parameter the server reads) instead of the silently-ignored `channelId`/`date`. Same fix in the Python SDK's `posts.queue_slot()`.
- **Python SDK labels were silently dropped** on post create/update — the SDK sent `labelIds` where the server reads `labels`.
- **MCP platform naming** — `google_business` renamed to `gmb` everywhere (the server's key); `postTypeOverrides.google_business` was silently ignored before. Added `reddit`, `discord`, `telegram` to platform enums (MCP + Node SDK).
- **MCP `update_post`** no longer offers a `status` field — the server's PUT never read it (use `publish_post` or `scheduledAt`).
- **MCP `bulk_posts`** now supports `reschedule` + `scheduledAt`, and its annotation no longer mislabels it as "Bulk-create posts".
- **`deleteMediaAfterPublish` default corrected to `false`** in openapi.json, the Node SDK JSDoc, and the media guide — media is kept and reclaimed by a 3-month retention sweep; the server also forces `false` for recurring and bulk-created posts.
- **`processing` added to post-status enums** (openapi, Node SDK, MCP list filter) — posts whose platforms are all in async processing report this status.
- **Python response types rewritten to match actual API responses** — integer IDs, `postPlatforms`/`platformUrl`, `fileName`/`sizeBytes`/`originalUrl`, `accountName`/`isActive`/`tokenStatus`, structured `Schedule`, `QueueSlot.timezone`.
- **openapi.json resynced from the app spec** — adds the engagement, presign/finalize, x-usage, credits-checkout, and AI-caption endpoints, the 3 new platforms, documents the 30-day analytics window clamp and status-reset-on-edit behavior, corrects the posts `limit` maximum (500), and makes `timezone` (schedules) and channel-item `platform` optional as the server treats them. Postman collection regenerated.

## 1.2.0 (2026-05-26)

### Added

- MCP server is now hostable over **Streamable HTTP** — a multi-tenant remote endpoint (`https://mcp.bulkpublish.com/mcp`) alongside the stdio bin, so web hosts (claude.ai custom connectors, Smithery's gateway, ChatGPT Apps) can connect. Serves `/.well-known/mcp/server-card.json` (skip-scan metadata) and `/health`. Per-request API key via `?key=` / `Authorization` / config; unauthenticated `initialize`/`tools/list` so scans succeed.
- **MCP Apps composer** (`compose_post`) and five read-only `view_*` widgets (`view_analytics`, `view_posts`, `view_channels`, `view_media`, `view_quota`) that render inline in MCP Apps hosts.
- In-composer **media upload** for images and video (presigned direct upload) via new tools `create_media_upload` + `finalize_media_upload`. The MCP server now exposes **37 tools**.

## 1.1.0 (2026-05-21)

### Added

- LinkedIn company pages: connect personal profiles **and** organization (company) pages from the dashboard. Both appear in `GET /api/channels` with `accountType` of `personal` or `organization` and are posted to by `channelId` like any other channel.
- Documented all LinkedIn post types — `post`, `multi_image`, `pdf_carousel`, `article` — plus media limits (images JPEG/PNG/GIF ≤10 MB, max 20; MP4 ≤500 MB, 3–1800 s) and the 3,000-character limit.
- `accountType` field on the Channel type (Python SDK; already present in the Node SDK).

### Changed

- `postTypeOverrides` LinkedIn options now list `pdf_carousel` and `article`.

### Removed

- `POST /api/channels/connect-linkedin-page` from the API spec — connecting a LinkedIn page is a one-time dashboard OAuth action, not an API operation. The API lists and posts to already-connected channels.
- `GET /api/channels/:id/options` no longer returns LinkedIn organizations (connection moved to the dashboard OAuth flow).

## 1.0.0 (2024-12-01)

### Added

- MCP server with 12 tools for Claude Desktop and other AI assistants
- Python examples: CSV bulk publish, weekly scheduling, cross-platform posting, analytics export
- Node/TypeScript examples: scheduling, upload-and-publish
- curl quick-reference with every API endpoint
- AI agent examples: LangChain, Anthropic tool_use, OpenAI function calling
