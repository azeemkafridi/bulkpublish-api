# BulkPublish Node.js SDK

Official TypeScript/Node.js SDK for the [BulkPublish](https://bulkpublish.com) social media API. Automate publishing to 15 social platforms, plus articles to Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV and Blogger, design shots to Dribbble and posts to Lemmy communities (all opening in stages), and to a block on your own website — built for developers, scripts, AI agents, LLMs, and agentic workflows.

## Installation

```bash
npm install bulkpublish
```

Requires Node.js 18+. Zero dependencies — uses native `fetch`.

## Quick Start

```typescript
import { BulkPublish } from 'bulkpublish';

const bp = new BulkPublish({ apiKey: 'bp_your_key_here' });

// List connected social media channels
const { channels } = await bp.channels.list();

// Upload media
const { file } = await bp.media.upload('./photo.jpg');

// Schedule a post to multiple platforms
const post = await bp.posts.create({
  content: 'Hello from the BulkPublish API!',
  channels: [
    { channelId: channels[0].id, platform: channels[0].platform },
    { channelId: channels[1].id, platform: channels[1].platform },
  ],
  mediaFiles: [file.id],
  scheduledAt: '2026-04-10T09:00:00Z',
  timezone: 'America/New_York',
  status: 'scheduled',
});
```

### Post Type Overrides

```typescript
// Post a reel to Instagram
const post = await bp.posts.create({
  content: 'Check this out!',
  channels: [{ channelId: 1, platform: 'instagram' }],
  mediaFiles: [mediaId],
  postTypeOverrides: { instagram: 'reel' },
});
```

## Built for Automation

BulkPublish is designed for programmatic social media management — no browser sessions, no UI, no OAuth flows at runtime. Connect your accounts once in the dashboard, then automate everything:

- **AI agents** — Use with Claude (MCP server), GPT (function calling), LangChain, or any LLM with tool use
- **Server-side scripts** — Cron jobs, CI/CD pipelines, content syndication
- **Bulk operations** — Iterate over data and schedule hundreds of posts programmatically
- **Analytics pipelines** — Pull engagement data into your own dashboards or AI analysis (check `supportedMetrics` before treating a `0` as a measurement — platforms report different subsets)

## Full TypeScript Types

Every request and response is fully typed. Works great with IDE autocomplete and LLM code generation:

```typescript
import type { Post, Channel, CreatePostParams } from 'bulkpublish';
```

## Available Resources

| Resource | Methods |
|----------|---------|
| `bp.posts` | `create`, `list`, `get`, `update`, `patch` (assignee and repeat-schedule link), `delete`, `publish`, `retry`, `approve`, `reject`, `bulk`, `queueSlot`, `metrics`, `story`, `share`, `unshare`, `engagement`, `replyToComment`, `moderateComment` |
| `bp.channels` | `list`, `get`, `update`, `delete`, `health`, `options`, `mentions` |
| `bp.media` | `upload`, `list`, `get`, `delete`, `getLabels`, `setLabels`, `createMultipart`, `completeMultipart`, `abortMultipart` |
| `bp.analytics` | `summary`, `engagement`, `refresh`, `account`, `postHistory`, `links` |
| `bp.platforms` | `list` — which platforms can be connected right now |
| `bp.labels` | `list`, `create`, `update`, `delete` |
| `bp.hashtagGroups` | `list`, `get`, `create`, `update`, `delete` |
| `bp.templates` | `list`, `get`, `create`, `update`, `delete` |
| `bp.reviewLinks` | `list`, `create`, `delete` — a read-only link covering a batch of posts at once, for client review |
| `bp.clientConnectLinks` | `list`, `create`, `delete` — a one-time link for a client to connect their own platform account, no BulkPublish account needed |
| `bp.calendarNotes` | `list`, `create`, `update`, `delete` |
| `bp.schedules` | `list`, `get`, `create`, `update`, `delete` |
| `bp.channelSets` | `list`, `create`, `update`, `delete` — saved channel groups for one-click targeting |
| `bp.rssFeeds` | `list`, `create`, `update`, `delete` — RSS/Atom autopost feeds (new items become posts; optional `fieldMapping` controls caption template, media, truncation, per-channel overrides) |
| `bp.organizations` | `list`, `create` — the organizations this key's user belongs to, and the role held in each. API key only: not reachable with an OAuth token |
| `bp.notifications` | `list`, `markRead`, `delete`, `preferences`, `updatePreferences` — publish failures, expiring connections. API key only |
| `bp.inbox` | `listConversations`, `updateConversation`, `listMessages`, `sendMessage`, `addNote`, `setLabels`, `listSavedReplies`, `createSavedReply`, `updateSavedReply`, `deleteSavedReply` — direct messages, reviews, comment threads and mentions, with team notes, labels and saved replies (Pro, Business and Agency plans). See the [Inbox guide](../guides/inbox.md) |
| `bp.partner` | `get`, `update`; `workspaces.list`, `workspaces.create`, `workspaces.get`, `workspaces.update`, `workspaces.delete`; `appCredentials.list`, `appCredentials.put`, `appCredentials.delete` — partners only. See the [Partners guide](../guides/partners.md) |
| `bp.webhooks` | `list`, `create`, `get`, `update`, `delete`, `deliveries`, `test`, `redeliver` — signed calls to your URL when a post finishes or an account connects or loses access (partner and customer workspaces) |

## Partners

**Not open yet.** The partner program has not launched: joining, the `/api/partner` and `/api/webhook-endpoints` routes, `returnUrl` and the `BulkPublish-Workspace` header do not work today. This describes how they will work, so you can plan for them.

A partner's key acts in one of its customer workspaces when the client is scoped to it. The `BulkPublish-Workspace` header is sent on every call except `bp.partner.*`, which always acts on your partner workspace.

```typescript
const salon = bp.forWorkspace('ext:salon-42'); // or a workspace id: bp.forWorkspace(456)
const { channels } = await salon.channels.list();

// or: new BulkPublish({ apiKey, workspace: 'ext:salon-42' })
```

Check webhook deliveries against the raw body:

```typescript
import { verifyWebhookSignature } from 'bulkpublish';

const ok = verifyWebhookSignature(rawBody, req.headers['bulkpublish-signature'] as string, secret); // 5-minute tolerance by default
```

See the [Partners guide](../guides/partners.md) for the whole flow.

## Platform Requirements

| Platform | Post Types | Media | Required Fields | Char Limit |
|---|---|---|---|---|
| Facebook | `post`, `reel`, `story` | Optional (reel/story need media) | — | 63,206 |
| Instagram | `feed_photo`, `feed_video`, `reel`, `story`, `carousel` | Required (type-specific) | — | 2,200 |
| X / Twitter | `tweet` | Optional (max 20 images or 1 video) | — | 280 (25,000 with a paid X subscription: `metadata.xSubscription`; several X accounts use the smallest limit) |
| YouTube | `video`, `short` | **Video required** | **`platformSpecific.youtube.title`** | 5,000 |
| TikTok | `video`, `photo_slideshow` | **Video or images required** | — | 2,200 |
| LinkedIn | `post`, `multi_image`, `pdf_carousel`, `article`, `document`, `poll`, `reshare` | Varies by type | `url` for article, `poll` for poll, `reshareId` for reshare | 3,000 |
| Pinterest | `pin`, `video_pin`, `carousel` | **Required** | **`platformSpecific.pinterest.title`** | 500 |
| Threads | `text`, `image`, `video`, `carousel` | Optional | — | 500 |
| Bluesky | `post` | Optional (max 4 images or 1 video) | — | 300 |
| GMB | `standard`, `event`, `offer` | Optional (image only) | dates for event | 1,500 |
| Mastodon | `post` | Optional (max 4 images or 1 video) | — | 500, or the account's own server limit |
| Tumblr | `post` | Optional (up to 30 images, or 1 video) | — | 32,768 |
| Snapchat | `story`, `saved_story`, `spotlight` | **Exactly 1 image or video** (Spotlight: video only) | — | 160 |
| Shopify Blog | `article` | Optional (images only, first one used) | — (`title` defaults to the first line) | 100,000 |
| Webflow CMS | `article` | Optional (images only) | — (`title` defaults to the first line) | 100,000 |
| Dribbble | `shot` | **Image required**, exactly 400×300, 800×600 or 1600×1200 (max 8 MB, first one used) | — (`title` defaults to the first line) | 5,000 |
| WordPress | `article` | Optional (up to 20 images and videos, at most 5 videos) | — (`title` defaults to the first line) | 100,000 |
| WordPress.com | `article` | Optional (up to 20 images) | — (`title` defaults to the first line) | 100,000 |
| Ghost | `article` | Optional (up to 20 images) | — (`title` defaults to the first line) | 100,000 |
| DEV | `article` | Optional (up to 20 images) | — (`title` defaults to the first line) | 100,000 |
| Blogger | `article` | Optional (up to 20 images) | — (`blogId` when the account has several blogs and no default; `title` defaults to the first line) | 100,000 |
| Lemmy | `post` | Optional (first image only) | — (`title` defaults to the first line) | 10,000 |
| Website | `article` | Optional (up to 20 images) | None (`title` defaults to the first line when there is more than one) | 100,000 |
| Discord | `post` | Optional (up to 10 files) | **`platformSpecific.discord.channelId`** | 2,000 |
| Telegram | `post` | Optional (up to 10 files) | — | 4,096 |

**Important:**
- YouTube and TikTok **only accept video** — do not include them for image-only posts
- Instagram defaults to `feed_photo` — set `postTypeOverrides` for video content
- Instagram music on a Reel: find a track with `bp.channels.options(channelId, { q })` and pass its `id` as `platformSpecific.instagram.audio.audioId`. Only accounts connected through Facebook get music; on any other Instagram account the Reel publishes without it
- Use `platformContent` for shorter text on low-limit platforms (Bluesky 300, Pinterest 500)
- Use `platformMediaFileIds` to send different attached files to different platforms, e.g. `{ instagram: [12, 14], x: [12], linkedin: [] }`. A platform that is not listed gets all of `mediaFiles`; an empty list posts it without media; every id must also be in `mediaFiles`

## Resources

- [Full API Reference](https://app.bulkpublish.com/docs)
- [Guides & Examples](https://github.com/azeemkafridi/bulkpublish-api)
- [AI Agent Examples](https://github.com/azeemkafridi/bulkpublish-api/tree/main/examples/ai-agents) — Claude, GPT, LangChain
- [MCP Server](https://github.com/azeemkafridi/bulkpublish-api/tree/main/mcp-server) — For Claude Desktop, Claude Code, Cursor
- [Get an API Key](https://app.bulkpublish.com/developer)

## License

MIT
