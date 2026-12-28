# Core-profile skills

<!-- Generated from skills/src in the bulkpublish-api repository. Edit the source there, not this copy. -->

Skills that use only the `core` tool profile, so they work on every connector, including the hosted one at `mcp.bulkpublish.com/mcp` (which serves the larger `inbox` profile). The ChatGPT plugin package is built from this folder.

Every file here is generated from `../src`. Edit the source and run `cd mcp-server && npm run build:skills`; `npm run check:skills` fails on a copy that differs, on a tool the profile does not serve, and on a post type or parameter the server does not accept.

| Skill | What it is for |
|---|---|
| [`brand-voice-editor`](brand-voice-editor/SKILL.md) | Edit social media content into a consistent brand voice while preserving facts and preparing it for BulkPublish platforms. |
| [`campaign-performance-report`](campaign-performance-report/SKILL.md) | Produce campaign performance reports from BulkPublish analytics with platform-aware metrics, caveats, and recommendations. |
| [`content-repurposing`](content-repurposing/SKILL.md) | Repurpose a source article, newsletter, transcript, or announcement into a coordinated BulkPublish social content package. |
| [`fix-failed-posts`](fix-failed-posts/SKILL.md) | Find BulkPublish posts that failed or only partly published, explain why, and retry the right ones without posting anything twice. Use when the user asks why a post did not go out, about failed or partial posts, or wants to retry. |
| [`get-analytics`](get-analytics/SKILL.md) | Pull analytics, engagement metrics, and performance data from BulkPublish. Use when the user asks about post performance or engagement. |
| [`hashtag-keyword-research`](hashtag-keyword-research/SKILL.md) | Research social media keywords and hashtag sets for campaign content, then prepare BulkPublish-ready platform variants. |
| [`influencer-campaign-planner`](influencer-campaign-planner/SKILL.md) | Plan influencer and creator social campaigns with deliverables, usage guidance, disclosure needs, and BulkPublish execution steps. |
| [`link-tracking-review`](link-tracking-review/SKILL.md) | Review social links, BulkPublish link-tracking settings, and tracked-click results without confusing them with platform click metrics. |
| [`manage-channels`](manage-channels/SKILL.md) | List connected social media channels, check what the caller may do with them, and look up platform options such as boards and playlists in BulkPublish. Use when the user asks about their connected accounts. |
| [`manage-scheduled-posts`](manage-scheduled-posts/SKILL.md) | Edit, reschedule, unschedule or delete BulkPublish posts, and add or remove the accounts a post goes to, without overwriting a teammate's changes. Use when the user wants to change a post that already exists. |
| [`media-library`](media-library/SKILL.md) | Upload images and video to BulkPublish and browse the media library, so files can be attached to posts. Use when the user wants to add or find media. |
| [`media-preflight`](media-preflight/SKILL.md) | Preflight social media images and videos against BulkPublish platform, post-type, size, format, aspect-ratio, and duration requirements before publishing. |
| [`platform-content-adapter`](platform-content-adapter/SKILL.md) | Adapt social media content for multiple platforms while preserving the message, voice, and call to action. Use when one source idea needs platform-specific versions. |
| [`platform-reference`](platform-reference/SKILL.md) | Complete reference for the 15 BulkPublish social platforms, the seven article destinations (Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV, Blogger), Dribbble, Lemmy and Website (a block on the user's own site) — post types, media requirements, required fields, character limits, and platformSpecific options. ALWAYS consult before creating posts. |
| [`post-approvals`](post-approvals/SKILL.md) | Submit BulkPublish posts for team approval, work through the approval queue as an approver, and fix and resubmit rejected posts. Use when the user mentions approval, review by a teammate, the approval queue, or a rejected post. |
| [`recurring-posts`](recurring-posts/SKILL.md) | Set up and manage BulkPublish posts that repeat on a schedule, daily, weekly, every two weeks or monthly, and pause, change or stop them. Use when the user wants evergreen content, a weekly series or any post that repeats. |
| [`schedule-post`](schedule-post/SKILL.md) | Create, schedule, or publish social media posts via BulkPublish MCP. Use when the user wants to post to social media. |
| [`social-campaign-builder`](social-campaign-builder/SKILL.md) | Build a coordinated social media campaign with post ideas, platform variants, CTAs, media requirements, and an execution-ready BulkPublish plan. |
| [`social-content-audit`](social-content-audit/SKILL.md) | Audit a social media library, calendar, or BulkPublish account for content quality, platform coverage, metadata, and operational risks. |
| [`social-content-strategy`](social-content-strategy/SKILL.md) | Create practical social media content strategies from a business goal, audience, offer, or campaign brief. Use before drafting a sustained cross-platform content plan. |
| [`social-copy-ab-testing`](social-copy-ab-testing/SKILL.md) | Design controlled social copy experiments and publish or schedule test variants through BulkPublish with measurable hypotheses. |
| [`social-localization`](social-localization/SKILL.md) | Localize social media content for language, region, culture, and platform while preparing safe BulkPublish variants. |
| [`social-media-calendar`](social-media-calendar/SKILL.md) | Plan, organize, and schedule a cross-platform social media calendar through BulkPublish. Use when the user wants a posting schedule, queue, or recurring cadence. |
| [`social-post-review`](social-post-review/SKILL.md) | Review social media drafts for clarity, tone, platform fit, compliance risks, character limits, metadata, and publishing readiness before BulkPublish execution. |
| [`social-trend-research`](social-trend-research/SKILL.md) | Research timely social media themes and translate them into safe, relevant BulkPublish content opportunities. |
| [`ugc-content-planner`](ugc-content-planner/SKILL.md) | Plan user-generated-content campaigns and convert approved UGC into compliant, platform-ready BulkPublish posts. |
| [`video-publishing`](video-publishing/SKILL.md) | Publish videos, Reels, Shorts, Spotlight and stories through BulkPublish with the right post type, length and settings for each network. Use when the user wants to post a video, a Reel, a Short or a story. |
