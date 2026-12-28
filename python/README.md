# BulkPublish Python SDK

Official Python SDK for the [BulkPublish](https://bulkpublish.com) social media API. Automate publishing to 15 social platforms, plus articles to Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV and Blogger, design shots to Dribbble and posts to Lemmy communities (all opening in stages), and to a block on your own website — built for developers, scripts, AI agents, LLMs, and agentic workflows.

## Installation

```bash
pip install bulkpublish
```

Requires Python 3.8+. Only dependency: `httpx`.

## Quick Start

```python
from bulkpublish import BulkPublish

bp = BulkPublish("bp_your_key_here")

# List connected social media channels
channels = bp.channels.list()

# Upload media
media = bp.media.upload("./photo.jpg")

# Schedule a post to multiple platforms
post = bp.posts.create(
    content="Hello from the BulkPublish API!",
    channels=[
        {"channelId": 1, "platform": "instagram"},
        {"channelId": 2, "platform": "x"},
    ],
    media_files=[media["file"]["id"]],
    scheduled_at="2026-04-10T09:00:00Z",
    timezone="America/New_York",
    status="scheduled",
)
```

### Post Type Overrides

```python
# Post a reel to Instagram
post = bp.posts.create(
    content="Check this out!",
    channels=[{"channelId": 1, "platform": "instagram"}],
    media_files=[media_id],
    post_type_overrides={"instagram": "reel"},
)
```

## Built for Automation

BulkPublish is designed for programmatic social media management — no browser sessions, no UI, no OAuth flows at runtime. Connect your accounts once in the dashboard, then automate everything:

- **AI agents** — Use with Claude (MCP server), GPT (function calling), LangChain, or any LLM that supports tool use
- **Cron jobs & scripts** — Schedule content pipelines, RSS-to-social, blog-to-social workflows
- **Bulk operations** — Upload a CSV, iterate, and schedule hundreds of posts programmatically
- **Analytics extraction** — Pull engagement data into your own dashboards or AI analysis pipelines (check `supportedMetrics` before treating a `0` as a measurement — platforms report different subsets)

## Async Support

```python
import asyncio
from bulkpublish import AsyncBulkPublish

async def main():
    bp = AsyncBulkPublish("bp_your_key_here")
    channels = await bp.channels.list()
    post = await bp.posts.create(
        content="Async post!",
        channels=[{"channelId": 1, "platform": "x"}],
        status="draft",
    )

asyncio.run(main())
```

## Available Resources

| Resource | Methods |
|----------|---------|
| `bp.posts` | `create`, `list`, `get`, `update`, `patch` (assignee and repeat-schedule link), `delete`, `publish`, `retry`, `approve`, `reject`, `bulk`, `queue_slot`, `metrics`, `publish_as_story`, `share`, `unshare`, `engagement`, `reply_to_comment`, `moderate_comment` |
| `bp.channels` | `list`, `list_platforms`, `get`, `update`, `disconnect`, `health`, `options`, `mentions` |
| `bp.media` | `upload`, `list`, `get`, `update` (alt text), `delete`, `get_labels`, `set_labels`, `create_multipart`, `complete_multipart`, `abort_multipart` |
| `bp.analytics` | `summary`, `engagement`, `refresh`, `account`, `post_history`, `links` |
| `bp.platforms` | `list` — which platforms can be connected right now |
| `bp.labels` | `list`, `create`, `update`, `delete` |
| `bp.hashtag_groups` | `list`, `get`, `create`, `update`, `delete` |
| `bp.templates` | `list`, `get`, `create`, `update`, `delete` |
| `bp.review_links` | `list`, `create`, `delete` — a read-only link covering a batch of posts at once, for client review |
| `bp.client_connect_links` | `list`, `create`, `delete` — a one-time link for a client to connect their own platform account, no BulkPublish account needed |
| `bp.calendar_notes` | `list`, `create`, `update`, `delete` |
| `bp.schedules` | `list`, `get`, `create`, `update`, `delete` |
| `bp.channel_sets` | `list`, `create`, `update`, `delete` — saved channel groups for one-click targeting |
| `bp.rss_feeds` | `list`, `create`, `update`, `delete` — RSS/Atom autopost feeds (new items become posts; optional `field_mapping` controls caption template, media, truncation, per-channel overrides) |
| `bp.organizations` | `list`, `create` — the organizations this key's user belongs to, and the role held in each. API key only: not reachable with an OAuth token |
| `bp.notifications` | `list`, `mark_read`, `delete`, `preferences`, `update_preferences` — publish failures, expiring connections. API key only |
| `bp.inbox` | `list_conversations`, `update_conversation`, `list_messages`, `send_message`, `add_note`, `set_labels`, `list_saved_replies`, `create_saved_reply`, `update_saved_reply`, `delete_saved_reply` — direct messages, reviews, comment threads and mentions, with team notes, labels and saved replies (Pro, Business and Agency plans). See the [Inbox guide](../guides/inbox.md) |
| `bp.partner` | `get`, `update`; `workspaces.list`, `workspaces.create`, `workspaces.get`, `workspaces.update`, `workspaces.delete`; `app_credentials.list`, `app_credentials.put`, `app_credentials.delete` — partners only. See the [Partners guide](../guides/partners.md) |
| `bp.webhooks` | `list`, `create`, `get`, `update`, `delete`, `deliveries`, `test`, `redeliver` — signed calls to your URL when a post finishes or an account connects or loses access (partner and customer workspaces) |

Every method has docstrings with usage examples — works great with IDE autocomplete and LLM code generation.

## Partners

**Not open yet.** The partner program has not launched: joining, the `/api/partner` and `/api/webhook-endpoints` routes, `returnUrl` and the `BulkPublish-Workspace` header do not work today. This describes how they will work, so you can plan for them.

A partner's key acts in one of its customer workspaces when the client is scoped to it. The `BulkPublish-Workspace` header is sent on every call except `bp.partner.*`, which always acts on your partner workspace.

```python
with bp.for_workspace("ext:salon-42") as salon:   # or a workspace id: bp.for_workspace(456)
    channels = salon.channels.list()

# or: BulkPublish("bp_...", workspace="ext:salon-42")
```

Check webhook deliveries against the raw body:

```python
from bulkpublish import verify_webhook_signature

ok = verify_webhook_signature(raw_body, headers.get("BulkPublish-Signature"), secret)  # 5-minute tolerance by default
```

See the [Partners guide](../guides/partners.md) for the whole flow.

## Supported Platforms

Facebook, Instagram, X (Twitter), TikTok, YouTube, Threads, Bluesky, Pinterest, Google Business Profile, LinkedIn, Mastodon

## Resources

- [Full API Reference](https://app.bulkpublish.com/docs)
- [Guides & Examples](https://github.com/azeemkafridi/bulkpublish-api)
- [AI Agent Examples](https://github.com/azeemkafridi/bulkpublish-api/tree/main/examples/ai-agents) — Claude, GPT, LangChain
- [MCP Server](https://github.com/azeemkafridi/bulkpublish-api/tree/main/mcp-server) — For Claude Desktop, Claude Code, Cursor
- [Get an API Key](https://app.bulkpublish.com/developer)

## License

MIT
