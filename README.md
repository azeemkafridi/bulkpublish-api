<div align="center">
  <img alt="BulkPublish Logo" src="logo.svg" width="220"/>

  <h1>BulkPublish API</h1>

  <p><strong>The free social media API built for automation, AI agents, and LLMs.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License">
    <img src="https://img.shields.io/badge/Platforms-15-orange.svg" alt="15 Platforms">
    <img src="https://img.shields.io/badge/MCP-Server-purple.svg" alt="MCP Server">
    <a href="https://pypi.org/project/bulkpublish/"><img src="https://img.shields.io/pypi/v/bulkpublish.svg" alt="PyPI"></a>
    <a href="https://www.npmjs.com/package/bulkpublish"><img src="https://img.shields.io/npm/v/bulkpublish.svg" alt="npm"></a>
  </p>

  <p>
    <img alt="Facebook" src=".github/assets/platforms/badges/facebook.svg" width="36">
    <img alt="Instagram" src=".github/assets/platforms/badges/instagram.svg" width="36">
    <img alt="X / Twitter" src=".github/assets/platforms/badges/x.svg" width="36">
    <img alt="TikTok" src=".github/assets/platforms/badges/tiktok.svg" width="36">
    <img alt="YouTube" src=".github/assets/platforms/badges/youtube.svg" width="36">
    <img alt="Threads" src=".github/assets/platforms/badges/threads.svg" width="36">
    <img alt="Bluesky" src=".github/assets/platforms/badges/bluesky.svg" width="36">
    <img alt="Pinterest" src=".github/assets/platforms/badges/pinterest.svg" width="36">
    <img alt="Google Business" src=".github/assets/platforms/badges/gmb.svg" width="36">
    <img alt="LinkedIn" src=".github/assets/platforms/badges/linkedin.svg" width="36">
    <img alt="Mastodon" src=".github/assets/platforms/badges/mastodon.svg" width="36">
    <img alt="Discord" src=".github/assets/platforms/badges/discord.svg" width="36">
    <img alt="Telegram" src=".github/assets/platforms/badges/telegram.svg" width="36">
    <img alt="Tumblr" src=".github/assets/platforms/badges/tumblr.svg" width="36">
    <img alt="Snapchat" src=".github/assets/platforms/badges/snapchat.svg" width="36">
    <img alt="Shopify Blog" src=".github/assets/platforms/badges/shopify.svg" width="36">
    <img alt="Webflow CMS" src=".github/assets/platforms/badges/webflow.svg" width="36">
    <img alt="Dribbble" src=".github/assets/platforms/badges/dribbble.svg" width="36">
    <img alt="WordPress" src=".github/assets/platforms/badges/wordpress.svg" width="36">
    <img alt="WordPress.com" src=".github/assets/platforms/badges/wpcom.svg" width="36">
    <img alt="Ghost" src=".github/assets/platforms/badges/ghost.svg" width="36">
    <img alt="DEV" src=".github/assets/platforms/badges/devto.svg" width="36">
    <img alt="Blogger" src=".github/assets/platforms/badges/blogger.svg" width="36">
    <img alt="Lemmy" src=".github/assets/platforms/badges/lemmy.svg" width="36">
    <img alt="Website" src=".github/assets/platforms/badges/website.svg" width="36">
  </p>

  <p>
    <a href="https://app.bulkpublish.com/register"><strong>Get Started »</strong></a> ·
    <a href="https://app.bulkpublish.com/docs">API Docs</a> ·
    <a href="https://www.bulkpublish.com">Website</a> ·
    <a href="mcp-server/README.md">MCP Server</a>
  </p>

  <br/>

  <img alt="BulkPublish Multi-Platform Composer" src=".github/assets/multi-platform-composer.webp" width="720"/>

  <br/>
  <br/>
</div>

Programmatically publish to 15 social platforms, plus articles to Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV and Blogger, design shots to Dribbble and posts to Lemmy communities (all opening in stages), and to a block on your own website, from a single API call. Built for developers, AI agents, LLMs, and agentic workflows that need reliable social media automation without browser sessions or manual interaction.

```python
from bulkpublish import BulkPublish

bp = BulkPublish("bp_your_key_here")
bp.posts.create(
    content="Launching our new product today!",
    channels=[{"channelId": 1, "platform": "x"}, {"channelId": 2, "platform": "linkedin"}],
    status="scheduled",
    scheduled_at="2026-04-10T09:00:00Z",
)
```

## Why BulkPublish?

Most social media tools are built for humans clicking buttons. BulkPublish is built for **code** — whether that code is written by a developer, an AI agent, an LLM with tool use, or an autonomous workflow.

- **Headless by design** — No browser, no UI, no OAuth pop-ups at runtime. Connect accounts once in the dashboard, then automate everything via API.
- **AI-native** — MCP server for Claude, tool definitions for GPT and LangChain, structured JSON responses that LLMs parse reliably.
- **Agentic-ready** — Deterministic API with clear error codes. AI agents can create posts, check status, retry failures, and read analytics autonomously.
- **15 platforms, one endpoint** — Facebook, Instagram, X/Twitter, TikTok, YouTube, Threads, Bluesky, Pinterest, Google Business Profile, LinkedIn, Mastodon, Discord, Telegram, Tumblr, Snapchat, plus articles to Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV and Blogger, design shots to Dribbble and posts to Lemmy communities (all opening in stages), and to a block on your own website.

## Use Cases

- **AI social media managers** — Let Claude, GPT, or custom agents schedule and publish posts autonomously
- **Content pipelines** — RSS-to-social, blog-to-social, newsletter-to-social automation
- **Bulk scheduling** — Upload a CSV or feed a content calendar and schedule weeks of posts programmatically
- **Cross-platform syndication** — Publish once to all platforms with per-platform content optimization
- **Analytics dashboards** — Pull engagement data into your own tools, spreadsheets, or AI analysis
- **Zapier/n8n/Make alternatives** — Direct API access without middleware, lower latency, more control
- **LLM-powered content creation** — Generate content with AI, publish it with BulkPublish, track performance, iterate

## Quick Start

### 1. Sign up

Create a free account at [app.bulkpublish.com](https://app.bulkpublish.com/register).

### 2. Get your API key

Open the **API** page ([app.bulkpublish.com/developer](https://app.bulkpublish.com/developer)) in the dashboard and create an API key. Keys start with `bp_` and are shown only once — save it securely.

### 3. Connect platforms

Connect your social accounts in the dashboard under **Channels**. The API uses your connected channels to publish.

### 4. Install an SDK

**Python**

```bash
pip install bulkpublish
```

**Node.js**

```bash
npm install bulkpublish
```

**Homebrew (macOS/Linux)**

```bash
brew tap azeemkafridi/bulkpublish && brew install bulkpublish
```

Or call the REST API directly with `curl`, `fetch`, `requests`, or any HTTP client.

### 5. Make your first API call

```bash
curl -X POST https://app.bulkpublish.com/api/posts \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Hello from the BulkPublish API!",
    "channels": [{"channelId": 1, "platform": "linkedin"}],
    "status": "draft"
  }'
```

## AI Agent Integration

### MCP Server (Claude, Cursor, Windsurf, Claude Code)

BulkPublish ships an MCP server so AI assistants can manage your social media directly:

```json
{
  "mcpServers": {
    "bulkpublish": {
      "command": "npx",
      "args": ["-y", "@bulkpublish/mcp-server"],
      "env": {
        "BULKPUBLISH_API_KEY": "bp_your_key_here"
      }
    }
  }
}
```

91 tools in the local (stdio) server: `create_post`, `list_channels`, `upload_media`, `get_analytics`, `get_engagement_analytics`, `get_best_times`, the interactive `compose_post` composer (MCP Apps), and more. The hosted server at `https://mcp.bulkpublish.com/mcp` (OAuth 2.1) serves the 55-tool `inbox` profile: channels, posts, media, analytics (including best times to post, post metric history and link clicks), labels, approvals, repeat posts, the interactive panels, and the Inbox (direct messages, reviews, comments and mentions, with team notes, labels and saved replies). `https://mcp.bulkpublish.com/mcp/full` serves every tool, and `https://mcp.bulkpublish.com/mcp/<network>` (for example `/mcp/instagram`) serves the same tools limited to one network. See [mcp-server/README.md](mcp-server/README.md#tool-profiles).

### Social Media Content Skills

BulkPublish includes a skill library for AI agents to plan, adapt, review, schedule, publish and fix social media content: [Social Media Content Skills](skills/social-media-content-skills/README.md) for the full tool set, and [core-profile skills](skills/core-profile-skills/README.md) for the hosted connector. Both are generated from [`skills/src`](skills/src/README.md).


### LLM Tool Use / Function Calling

Ready-made tool definitions for autonomous AI agents:

- **[Claude tool_use example](examples/ai-agents/claude_tool_use.py)** — Anthropic SDK with tool definitions for scheduling posts
- **[OpenAI function calling example](examples/ai-agents/openai_function.py)** — GPT-4 with functions for post management
- **[LangChain tool example](examples/ai-agents/langchain_tool.py)** — LangChain agent with BulkPublish tools

All examples are complete, runnable scripts with error handling.

## Code Examples

### Create a Post

<table>
<tr><th>Python</th><th>Node.js</th></tr>
<tr>
<td>

```python
from bulkpublish import BulkPublish

bp = BulkPublish("bp_your_key_here")

post = bp.posts.create(
    content="Check out our latest update!",
    channels=[
        {"channelId": 1, "platform": "facebook"},
        {"channelId": 2, "platform": "x"},
        {"channelId": 3, "platform": "linkedin"},
    ],
    status="draft",
)
```

</td>
<td>

```typescript
import { BulkPublish } from 'bulkpublish';

const bp = new BulkPublish({ apiKey: 'bp_your_key_here' });

const post = await bp.posts.create({
  content: 'Check out our latest update!',
  channels: [
    { channelId: 1, platform: 'facebook' },
    { channelId: 2, platform: 'x' },
    { channelId: 3, platform: 'linkedin' },
  ],
  status: 'draft',
});
```

</td>
</tr>
</table>

### Schedule a Post

```python
post = bp.posts.create(
    content="This will go out tomorrow morning.",
    channels=[{"channelId": 1, "platform": "instagram"}],
    status="scheduled",
    scheduled_at="2026-04-10T09:00:00Z",
    timezone="America/New_York",
)
```

### Upload Media and Publish

```python
media = bp.media.upload("./product-photo.jpg")

post = bp.posts.create(
    content="Our newest product is here.",
    channels=[{"channelId": 1, "platform": "instagram"}],
    media_files=[media["file"]["id"]],
    status="scheduled",
    scheduled_at="2026-04-10T12:00:00Z",
)
```

### Automation Example: Bulk Schedule from CSV

```python
import csv
from bulkpublish import BulkPublish

bp = BulkPublish("bp_your_key_here")
channels = bp.channels.list()["channels"]

with open("content-calendar.csv") as f:
    for row in csv.DictReader(f):
        bp.posts.create(
            content=row["content"],
            channels=[{"channelId": ch["id"], "platform": ch["platform"]} for ch in channels],
            status="scheduled",
            scheduled_at=row["scheduled_at"],
            timezone="America/New_York",
        )
```

More examples in [`examples/`](examples/) — including [Python automation scripts](examples/python/), [Node.js examples](examples/node/), [curl reference](examples/curl/), and [AI agent integrations](examples/ai-agents/).

## Features

- **15 platforms** — Facebook, Instagram, X/Twitter, TikTok, YouTube, Threads, Bluesky, Pinterest, Google Business Profile, LinkedIn, Mastodon, Discord, Telegram, Tumblr, Snapchat, plus articles to Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV and Blogger, design shots to Dribbble and posts to Lemmy communities (all opening in stages), and to a block on your own website
- **Scheduling** — Schedule posts for any future time with timezone support, or let queue slots pick optimal times
- **Media uploads** — Images (JPEG, PNG, WebP, GIF) up to 100 MB, and videos (MP4, MOV, WebM) up to 1 GB through resumable multipart uploads
- **Recurring schedules** — Repeat posts daily, weekly, biweekly, or monthly at a set time of day
- **Analytics** — Track impressions, likes, comments, shares, and engagement. Each platform reports a different subset of metrics, and the response says which (`supportedMetrics` / `supportedTotals`) so a `0` is never mistaken for a measurement — see [Metrics by Platform](guides/platforms.md#metrics-by-platform)
- **Link tracking** — Opt in per organization, or per post via `linkTrackingOverride`, to rewrite links through `bulkpubli.sh` and count the clicks. Reported as `linkClicks` / `totalLinkClicks` and measured by BulkPublish rather than the platform, so it works even where the platform reports nothing — see [Character Limits](guides/platforms.md#character-limits)
- **Labels** — Organize posts and media with color-coded labels
- **Hashtag groups** — Save sets of hashtags and drop them into a post in one call
- **Templates** — Save post text, and optionally a post setup (channels, format, post types, media, per-platform media and text), and start new posts from it
- **Per-platform media** — Attach several files and choose which ones each platform publishes with `platformMediaFileIds` — see [Per-Platform Media](guides/platforms.md#per-platform-media)
- **Review links** — Share a read-only page of a post with someone who has no account
- **Calendar notes** — Pin campaigns, holidays and reminders to calendar days
- **Inbox and comments** — Read and answer direct messages, reviews, comment threads and mentions, with team notes, labels and saved replies (Pro, Business and Agency plans) — see the [Inbox guide](guides/inbox.md)
- **Approvals** — Hold a post for review before it publishes; a pending or rejected post never goes out
- **Best times** — The weekdays and hours that get your account the most engagement, from your own posts
- **Client connect links** — A one-time link a client opens to connect their own account, no BulkPublish account needed
- **Partner API** (not open yet) — Products that publish for their own customers create one workspace per customer, act in it with the `BulkPublish-Workspace` header, and can use their own Meta and Google apps — see the [Partners guide](guides/partners.md)
- **Webhooks** (not open yet) — Signed calls to your own URL when a post finishes or an account connects or loses access (partner and customer workspaces) — see [Webhooks](guides/partners.md#5-webhooks)
- **Read-only API keys** — Keys for reports, dashboards and agents that should only look — see [Authentication](guides/authentication.md#access-levels)
- **OAuth 2.1** — Sign-in for apps and MCP clients, so a user authorizes access without pasting a key into every tool
- **Bulk operations** — Delete or retry multiple posts in a single request
- **Threads** — Multi-part thread posts for X, Threads, Bluesky, and Mastodon
- **Auto first comment** — Automatically add a comment after publishing, on Facebook, Instagram, X, YouTube, Threads, Bluesky, LinkedIn, Mastodon, Telegram, TikTok and Discord
- **All post types** — Reels, Stories, Carousels, Threads, Shorts, Video — set per-platform via `postTypeOverrides`
- **Per-platform content** — Customize text and options per platform in a single post
- **Platform-specific options** — Instagram collaborators, TikTok privacy, YouTube categories, Pinterest boards, and more

## API Reference

Full interactive API documentation: **[app.bulkpublish.com/docs](https://app.bulkpublish.com/docs)**

### Base URL

```
https://app.bulkpublish.com
```

### Authentication

```
Authorization: Bearer bp_your_key_here
```

### Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/posts` | Create a post (draft, scheduled, or immediate) |
| `GET` | `/api/posts` | List posts (paginated, filterable by status/date/channel/label) |
| `GET` | `/api/posts/:id` | Get a post with platform statuses and metrics |
| `PUT` | `/api/posts/:id` | Update a draft, scheduled, failed or partial post |
| `DELETE` | `/api/posts/:id` | Delete a post from BulkPublish (anything already published stays live on its network) |
| `POST` | `/api/posts/:id/publish` | Publish a draft immediately |
| `POST` | `/api/posts/:id/retry` | Retry failed platforms |
| `POST` | `/api/posts/:id/approve` | Approve a post awaiting team approval (roles with post:approve) |
| `POST` | `/api/posts/:id/reject` | Reject a pending post back to draft, with an optional reason |
| `POST` | `/api/posts/bulk` | Bulk delete, retry or reschedule (up to 100 posts per request) |
| `GET` | `/api/channels` | List connected social media channels |
| `GET` | `/api/channels/:id/health` | Check channel token health |
| `GET` | `/api/channels/:id/options` | Get platform options (Pinterest boards, YouTube playlists, Tumblr and Blogger blogs, Discord channels, Threads `?q=` place search, WordPress and WordPress.com post types, terms and parent pages with `?type=`, Instagram music for Reels: trending or `?q=` search) |
| `GET` | `/api/channels/:id/mentions` | Search accounts for @mention (X, Bluesky, Mastodon, LinkedIn Pages, Facebook Pages, Instagram business and creator accounts — LinkedIn and Facebook results are `@[Name](urn:li:organization:ID)` / `@[Name](facebook:page:ID)` tokens plus the `vanityName` they matched on) |
| `GET`/`POST` | `/api/templates` | Saved post templates (get/update/delete via `/api/templates/:id`) |
| `GET`/`POST` | `/api/calendar-notes` | Notes pinned to calendar days, `?from&to` range (update/delete via `/api/calendar-notes/:id`) |
| `POST`/`DELETE` | `/api/posts/:id/share` | Create or revoke the post's read-only review link (`/p/<token>`) |
| `GET`/`POST` | `/api/hashtag-groups` | Saved hashtag groups, 1-30 hashtags each (get/update/delete via `/api/hashtag-groups/:id`) |
| `GET`/`POST` | `/api/channel-sets` | Saved channel groups for one-click targeting (update/delete via `/api/channel-sets/:id`) |
| `GET`/`POST` | `/api/rss-feeds` | RSS/Atom autopost feeds — new items become posts (update/delete via `/api/rss-feeds/:id`) |
| `POST` | `/api/media` | Upload a media file (multipart form, up to 100MB) |
| `POST` | `/api/media/multipart/create` | Start a chunked upload for large media (videos up to 1GB, 10MB parts) |
| `POST` | `/api/media/multipart/complete` | Assemble uploaded parts and record the media file |
| `GET` | `/api/media` | List uploaded media |
| `GET` | `/api/analytics/summary` | Analytics summary for a date range |
| `GET` | `/api/analytics/engagement` | Engagement totals, per-day / per-platform / per-channel breakdowns, ranked and full post lists — filterable by channels, platforms, labels, format, media type and post type; `compare=1` adds the previous period, `bestTimes=1` the best weekdays and hours, `vsMedian=1` each post against its account's usual |
| `GET` | `/api/analytics/post-history` | Every stored metrics snapshot for one post, per platform (trend since publish) |
| `GET` | `/api/analytics/links` | Tracked bulkpubli.sh links with click counts |
| `POST` | `/api/schedules` | Create a recurring schedule |
| `GET` | `/api/quotas/usage` | Check current plan limits and usage |
| `GET` | `/api/inbox/conversations` | Inbox: direct messages, reviews, comment threads and mentions, with filters (including Inbox labels) and cursor paging (Pro, Business and Agency) |
| `GET`/`POST` | `/api/inbox/conversations/:id/messages` | Read a conversation, or send a reply to the person on the platform |
| `PATCH` | `/api/inbox/conversations/:id` | Mark read, archive, snooze or assign a conversation |
| `POST` | `/api/inbox/conversations/:id/notes` | Leave an internal note for the team (never sent) |
| `PUT` | `/api/inbox/conversations/:id/labels` | Set a conversation's Inbox labels |
| `GET`/`POST` | `/api/inbox/saved-replies` | List or create saved replies |
| `PUT`/`DELETE` | `/api/inbox/saved-replies/:id` | Update or delete a saved reply |
| `GET` | `/api/posts/:id/engagement` | Comments and reactions on a published post, per channel |
| `POST` | `/api/posts/:id/comments/reply` | Reply to a comment on a published post |
| `POST` | `/api/posts/:id/comments/moderate` | Like, unlike, hide, unhide or delete a comment |
| `GET`/`PATCH` | `/api/partner` | Not open yet. Partners: your partnership and the return origins for client connect links |
| `GET`/`POST` | `/api/partner/workspaces` | Not open yet. Partners: list or create customer workspaces (get/update/delete via `/api/partner/workspaces/:id`) |
| `GET`/`PUT`/`DELETE` | `/api/partner/app-credentials[/:provider]` | Not open yet. Partners: your own Meta and Google apps |
| `GET`/`POST` | `/api/webhook-endpoints` | Not open yet. Webhook endpoints (get/update/delete via `/api/webhook-endpoints/:id`; `/deliveries`, `/test`, `/deliveries/:deliveryId/redeliver`) |

See the [OpenAPI spec](openapi.json) for the complete endpoint list.

## Supported Platforms

| Platform | Post Types | Media |
|----------|-----------|-------|
| **Facebook** | Post, Reel, Story | Images, Videos |
| **Instagram** | Feed, Reel, Story, Carousel | Images (JPEG), Videos (MP4, MOV) |
| **X / Twitter** | Tweet, Thread | Images, Videos, GIFs |
| **TikTok** | Video, Photo Slideshow | Videos (MP4, MOV), Images |
| **YouTube** | Video, Short | Videos (MP4, MOV, WebM, AVI, WMV, FLV) |
| **Threads** | Post, Thread, Quote Post | Images, Videos |
| **Bluesky** | Post, Thread | Images |
| **Pinterest** | Pin, Video Pin, Carousel | Images, Videos |
| **Google Business Profile** | Post, Event, Offer | Images |
| **LinkedIn** | Post, Multi-image, PDF Carousel, Article, Document, Poll, Reshare | Images (JPEG, PNG, GIF), Videos (MP4), Documents (PDF, Word, PowerPoint) |
| **Mastodon** | Post, Thread | Images, Videos |
| **Tumblr** | Post | Images, Videos |
| **Discord** | Post | Images, Videos |
| **Telegram** | Post | Images, Videos |
| **Snapchat** | Story, Saved Story, Spotlight | Exactly 1 image (JPG, PNG) or video (MP4, MOV, vertical, max 1GB; story video 5–60s, Spotlight 6–60s) |
| **Shopify Blog** | Article | Images (JPG, PNG, WebP, GIF; only the first is used) |
| **Webflow CMS** | Article | Images (JPG, PNG, WebP, GIF; a cover over 4MB is reduced to fit) |
| **Dribbble** | Shot | One image, required (JPG, PNG, GIF, max 8MB), exactly 400×300, 800×600 or 1600×1200 |
| **WordPress** | Article | Up to 20 files: images (JPG, PNG, WebP, GIF, max 20MB) and up to 5 videos (MP4, MOV, WebM, max 200MB) |
| **WordPress.com** | Article | Images (JPG, PNG, WebP, GIF, max 20MB, up to 20) |
| **Ghost** | Article | Images (JPG, PNG, WebP, GIF, max 20MB, up to 20) |
| **DEV** | Article | Images (JPG, PNG, WebP, GIF, max 20MB, up to 20) |
| **Blogger** | Article | Images (JPG, PNG, WebP, GIF, max 20MB, up to 20) |
| **Lemmy** | Post | One image (JPG, PNG, WebP, GIF, max 10MB; only the first is used) |
| **Website** | Article | Images (JPG, PNG, WebP, GIF, max 20MB, up to 20) |

## SDKs

### Python

```bash
pip install bulkpublish
```

Supports sync and async. Rich docstrings on every method for IDE and LLM consumption.

### Node.js / TypeScript

```bash
npm install bulkpublish
```

Full TypeScript types, zero dependencies, native `fetch` (Node 18+).

### Homebrew (macOS/Linux)

```bash
brew tap azeemkafridi/bulkpublish && brew install bulkpublish
```

Installs the Node SDK via Homebrew.

### REST API

No SDK needed — any HTTP client works:

```bash
curl https://app.bulkpublish.com/api/channels \
  -H "Authorization: Bearer bp_your_key_here"
```

## Rate Limits

| Limit | Free | Pro | Business | Agency |
|-------|------|-----|----------|--------|
| Writes/min | 60 | 60 | 60 | 60 |
| Reads/min | 300 | 300 | 300 | 300 |
| Daily API requests | 10 | 5,000 | 50,000 | 125,000 |
| API keys | 1 | 5 | 10 | 25 |
| Recurring schedules | — | 10 | Unlimited | Unlimited |

The Lifetime plan allows 1,000 API requests a day, 2 API keys and 3 recurring schedules.

See the [rate limits guide](guides/rate-limits.md) for headers, backoff strategies, and best practices.

## Guides

- [Authentication](guides/authentication.md) — API keys, authorization, key management
- [Scheduling](guides/scheduling.md) — Scheduled posts, queue slots, recurring schedules, timezones
- [Media Uploads](guides/media-uploads.md) — File uploads, supported formats, using media in posts
- [Platform Options](guides/platforms.md) — Per-platform configuration and quirks
- [Rate Limits](guides/rate-limits.md) — Burst limits, daily quotas, best practices
- [Inbox and Comments](guides/inbox.md) — Read and answer direct messages, reviews and comments
- [Partners](guides/partners.md) (not open yet) — Customer workspaces, client connect links with `returnUrl`, the `BulkPublish-Workspace` header, signed webhooks, your own Meta and Google apps

## Integrations

| Platform | Package | Install |
|----------|---------|---------|
| **Zapier** | [BulkPublish on Zapier](https://zapier.com/apps/bulkpublish/integrations) | Search "BulkPublish" in Zapier |
| **n8n** | [n8n-nodes-bulkpublish](https://github.com/azeemkafridi/n8n-nodes-bulkpublish) | Settings > Community Nodes > `n8n-nodes-bulkpublish` |
| **Homebrew** | [homebrew-bulkpublish](https://github.com/azeemkafridi/homebrew-bulkpublish) | `brew tap azeemkafridi/bulkpublish && brew install bulkpublish` |

### Build Zaps from ChatGPT or Claude

You can build Zaps with BulkPublish from supported AI tools such as ChatGPT and Claude through Zapier. Describe the workflow you want, including what should trigger it and what should happen next, for example:

> When a new row is added to my "Content" Google Sheet, schedule it as a post on LinkedIn and X with BulkPublish at the date in the row.

Your assistant can build a Zap that keeps running on Zapier after the chat ends, triggered by an event or a schedule. Zapier handles authentication with each connected app (BulkPublish connects with an API key from its [API page](https://app.bulkpublish.com/developer)). See [Zapier's Help Center](https://help.zapier.com/) for current availability, plan requirements, and setup instructions.

## Links

| Resource | URL |
|----------|-----|
| Dashboard | [app.bulkpublish.com](https://app.bulkpublish.com) |
| API Docs | [app.bulkpublish.com/docs](https://app.bulkpublish.com/docs) |
| Website | [bulkpublish.com](https://www.bulkpublish.com) |
| Email | support@bulkpublish.com |

## License

MIT
