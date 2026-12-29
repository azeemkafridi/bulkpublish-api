---
name: platform-reference
description: Complete reference for the 15 BulkPublish social platforms, the seven article destinations (Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV, Blogger), Dribbble, Lemmy and Website (a block on the user's own site) — post types, media requirements, required fields, character limits, and platformSpecific options. ALWAYS consult before creating posts.
---
<!-- Generated from skills/src in the bulkpublish-api repository. Edit the source there, not this copy. -->

# BulkPublish — Platform Reference

## Quick Rules

- **YouTube** requires a video. **TikTok** requires a video, or 1-35 images with `postTypeOverrides.tiktok: "photo_slideshow"` — never put either on a text-only post
- **Pinterest** requires a title — set `platformSpecific.pinterest.title`
- **YouTube** requires a title — set `platformSpecific.youtube.title`
- **Dribbble** requires an image of exactly 400×300, 800×600 or 1600×1200 pixels
- **Blogger** needs `platformSpecific.blogger.blogId` when the account has several blogs and no default blog
- **Instagram** defaults to `feed_photo` — set `postTypeOverrides.instagram` for video content
- Use `platformContent` for shorter text on platforms with low char limits (Bluesky 300, Pinterest/Threads 500, Mastodon 500 or its server's own limit)

## Post types at a glance

Every value `postTypeOverrides` accepts; the first is the default.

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

---

## Facebook

| Field | Value |
|---|---|
| Platform key | `facebook` |
| Char limit | 63,206 |
| Title required | No |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `post` (default) | 0-10 images OR 0-1 video | Text-only OK. No mixing images+video |
| `reel` | 1 video required | Vertical short-form video |
| `story` | 1 image OR 1 video required | Disappears after 24h |

**Media specs:** Image max 10MB (jpg/png/gif/webp). Video max 2GB (mp4/mov). Reel video 3–90s, Story video 3–60s; a plain video post has no length limit.

**platformSpecific options:**
- `linkPreview.url`
- `textFormatPresetId` — digits only (a Facebook background ID): shows a short text post on a coloured background. Used only on a Page feed post with no photo, video or link card and at most 130 characters; otherwise left out, and dropped (published as plain text) if Facebook refuses it
- `shareToStory` — boolean, also post it as a story
- `thumbnailUrl` — string, cover image URL for a video or Reel. Facebook only
  accepts a cover once the video exists, so it is applied after the video
  publishes and lands a moment after the post; a cover that cannot be fetched or
  that Facebook rejects leaves the video published with Facebook's own chosen
  frame rather than failing the post. Omit to let Facebook choose
- `isAiGenerated` — boolean, `true` shows Facebook's "AI info" label (text, link and photo posts, Reels and video Stories; Facebook offers none on regular video posts or photo Stories, where it is ignored). On text, link and photo posts it is added a moment after publishing, and a refused label leaves the post published without it. Set it only when the user says the content was made with AI
- `disablePreview` — boolean, `true` stops BulkPublish attaching the link card a post with no media shows for its first link (default false). Facebook may still build a card from a link in the text by itself, so do not promise the user a post without one. LinkedIn and Bluesky take it too, each set on its own, and there the link is published as text only

**Mentions:** write `@[Acme Corp](facebook:page:PAGE_ID)` in `content` to mention a Page; it publishes as a real mention in the post text and in a first comment, and links only if that Page allows tagging. `search_mentions` on a Facebook channel takes the Page's username, numeric ID or URL (exact match) and returns the token to paste; check its `vanityName`. Other channels on the same post get plain `@Acme Corp`.

---

## Instagram

| Field | Value |
|---|---|
| Platform key | `instagram` |
| Char limit | 2,200 |
| Title required | No |
| Account type | Business or Creator (personal rejected) |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `feed_photo` (default) | 1 image required | Single photo post |
| `feed_video` | 1 video required | Single video post, published as a Reel (same as `reel`) |
| `reel` | 1 video required | Short-form video, 9:16 recommended |
| `story` | 1 image OR 1 video required | Disappears after 24h |
| `carousel` | 2-20 images/videos required | Mixed media OK |

**Media specs:** Image max 8MB (jpg/jpeg only). Video max 1GB (mp4/mov). Reel and feed video 3s–15min, Story video 3–60s; carousel videos are not length-checked. A single feed photo must be between 9:16 (tall) and 1.91:1 (wide), and a carousel's first photo no taller than 9:16, or the post is refused; Stories are not checked for shape.

**platformSpecific options:**
- `collaborators` — string (comma-separated) or array of usernames, without a leading `@`. Tagged as co-authors. Post types `feed_photo`, `feed_video`, `reel` and `carousel`; ignored on `story`
- `trialReel` — boolean, trial reel shown to non-followers first. Takes effect with `postTypeOverrides.instagram` of `reel` or `feed_video` (both publish as a Reel)
- `graduationStrategy` — `"manual"` (default) or `"auto"`; ignored unless `trialReel` is true
- `shareToStory` — boolean, also post it as a story
- `thumbnailTimestamp` — number (seconds into the video) for the cover frame. Applies to `reel` AND `feed_video`. Ignored when `coverUrl` is also set
- `userTags` — array of `{ username, x?, y?, mediaIndex? }`, up to 20 per photo or video. On a photo (and each carousel photo) a tag needs `x` and `y` (0 to 1 from the top left, given together) or it is left out; on a Reel or video people are tagged by username only. `mediaIndex` counts from 0 in attachment order
- `shareToFeed` — boolean, Reels only: `false` shows the Reel only in the Reels tab, `true` also in the main feed
- `locationId` — digits only: the numeric ID of a Facebook Page that has a location (not for Stories)
- `coverUrl` — string, cover image URL for a video or Reel. Instagram accepts a cover image or a cover moment, never both, so this wins over `thumbnailTimestamp`
- `isAiGenerated` — boolean, `true` shows Instagram's "AI info" label (feed photos, videos, Reels and carousels, not Stories; on a carousel it goes on the carousel itself). Set it only when the user says the content was made with AI
- `isPaidPartnership` — boolean, `true` shows Instagram's "Paid partnership" label without naming a brand (feed photos, videos, Reels, Stories and carousels). **Only accounts connected through Facebook** (`metadata.connectionMethod: "facebook"`); on any other account it is ignored. Set it only when the user says the post is a paid partnership
- `audio` — licensed music for a Reel: `{ audioId, audioVolume?, videoVolume? }`. `audioId` is the digits-only `id` of a track from `get_channel_options` on the Instagram channel (no `q` lists trending tracks, `q` searches); `audioVolume` is 1 to 100 and `videoVolume` 0 to 100 (default 100; an `audioVolume` of 0 is refused, so leave `audio` out to mute the music). Takes effect with `reel` or `feed_video`. **Only accounts connected through Facebook** (`metadata.connectionMethod: "facebook"` in `list_channels`) get music: on any other Instagram account the field is dropped and the Reel publishes without music, and the search answers `unavailable: "facebook_required"`. Tell the user to reconnect with Facebook rather than promising music. A silent video gets a silent sound track added to a copy so the music can apply

**Mentions:** a plain `@username` in `content` is a mention; no token needed. `search_mentions` on an Instagram channel confirms a business or creator account by exact username, only on an account connected through Facebook.

**IMPORTANT:** If you have video and don't set `postTypeOverrides.instagram`, it defaults to `feed_photo` and FAILS. Always set to `reel` or `feed_video` for video.

---

## X / Twitter

| Field | Value |
|---|---|
| Platform key | `x` |
| Char limit | 280, or 25,000 when the account has a paid X subscription (`metadata.xSubscription` on `list_channels` is `Basic`, `Premium` or `PremiumPlus`). A link counts as 23. A post to several X accounts gets the smallest limit; after subscribing, reconnect the channel |
| Title required | No |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `tweet` (default) | 0-20 images OR 0-1 video | Text-only OK. No mixing images+video. Up to 4 images show as a grid; 5 or more scroll sideways |
| `video` | 1 video required | Video post |
| `thread` | Per-part media | Use `postFormat: "thread"` + `threadParts` |
| `repost` | None | Reposts (retweets) an existing post; `platformSpecific.x.repostId` = status URL or ID; own text/media ignored |

**platformSpecific options:**
- `replySettings` — who can reply (single post and first post of a thread)
- `poll` — `{ options: 2-4 strings of 1-25 chars, durationMinutes: 5-10080 }`; not with media or `quoteId`
- `quoteId` — post to quote (numeric ID or x.com status URL); not with `poll`. X now refuses most quote posts sent through its API: a post by the same account goes through, one that mentions it may, and any other fails
- `communityId` — post into an X Community (numeric ID or `https://x.com/i/communities/<id>`; the account must be a member); `shareWithFollowers` — boolean, also show it to followers
- `isAiGenerated` — boolean, `true` discloses to X that the post contains AI-generated media (single post, first post of a thread, and every later part that carries media; not on a repost). Set it only when the user says the content was made with AI

**Media specs:** Image max 5MB (jpg/png/webp), max 20, or one animated GIF on its own (max 15MB). Video max 512MB (mp4/mov), max 1, up to 140s (up to 4 hours with X Premium; X checks this, BulkPublish does not).

---

## YouTube

| Field | Value |
|---|---|
| Platform key | `youtube` |
| Char limit | 5,000 (description) |
| Title required | **YES** — `platformSpecific.youtube.title` (1-100 chars) |
| Video required | **YES** — always |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `video` (default) | 1 video required | Standard upload |
| `short` | 1 video required | Vertical, under 3 minutes |

**Media specs:** Video max 128GB (mp4/mov/avi/wmv/flv/webm), max 1.

**platformSpecific options:**
- `title` — **REQUIRED**, 1-100 chars (falls back to first line of content)
- `privacyStatus` — `public` (default), `private`, `unlisted`
- `categoryId` — YouTube category ID (default 22)
- `madeForKids` — boolean (default false)
- `tags` — string array
- `playlistId` — add to playlist after upload
- `thumbnailUrl` — custom thumbnail URL
- `containsSyntheticMedia` — boolean, discloses realistic altered or synthetic content
- `notifySubscribers` — only `false` changes anything (publish without notifying subscribers)
- `license` — `youtube` (default) or `creativeCommon`; `embeddable`, `publicStatsViewable` — booleans, `false` restricts
- `defaultLanguage`, `defaultAudioLanguage` — language codes such as `en`, `pt-BR`; `recordingDate` — `YYYY-MM-DD` or ISO 8601

**IMPORTANT:** YouTube ONLY accepts video. Never include YouTube channel for image-only posts.

---

## TikTok

| Field | Value |
|---|---|
| Platform key | `tiktok` |
| Char limit | 2,200 |
| Title required | No (uses content) |
| Video required | A video, or 1-35 images as a `photo_slideshow` |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `video` (default) | 1 video required | Standard video upload |
| `photo_slideshow` | 1-35 images, no video | Must be set explicitly: with no type, TikTok images are refused. PNG is converted to JPEG when it publishes. No music unless `autoAddMusic` is true |

**Media specs:** Video max 4GB (mp4/mov), max 1, 23 to 60 frames per second or the post is refused. Image max 20MB (jpg/jpeg/webp), max 35 for slideshow.

**platformSpecific options:**
- `privacyLevel` — `PUBLIC_TO_EVERYONE` (default when omitted), `MUTUAL_FOLLOW_FRIENDS`, `FOLLOWER_OF_CREATOR`, `SELF_ONLY`; any other value is rejected with 400, and TikTok accepts only the levels the connected account offers
- `disableDuet` — boolean
- `disableStitch` — boolean
- `disableComment` — boolean
- `isAigc` — boolean (AI-generated content disclosure)
- `thumbnailTimestamp` — number (seconds into the video) for the cover frame
- `sendToDrafts` — boolean (default false): send a video or photo slideshow to the creator's TikTok drafts instead of publishing; `privacyLevel` is then not required and the direct-post settings are ignored. A video draft carries no caption (TikTok may show its own default description on it); the destination ends up `published` with no `platformUrl`
- `photoCoverIndex` — slideshow cover image, whole number 0-34 counting from 0 in attachment order (default 0; an index past the last image falls back to the first)
- `autoAddMusic` — boolean (default false), slideshows published directly only: lets TikTok add a recommended track

**IMPORTANT:** TikTok takes a video, or images only with `postTypeOverrides.tiktok: "photo_slideshow"`. Omitted privacy publishes as `PUBLIC_TO_EVERYONE` — ask the user and set `privacyLevel` explicitly.

**First comment:** `_firstComment` works only on accounts with comments and insights turned on (otherwise skipped), goes out once the video is public (never on drafts or `SELF_ONLY`), max 1,200 characters.

---

## LinkedIn

| Field | Value |
|---|---|
| Platform key | `linkedin` |
| Char limit | 3,000 |
| Title required | No (optional for articles/videos) |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `post` (default) | 0-1 image OR 0-1 video | Text-only OK |
| `multi_image` | 2-20 images required | Image gallery |
| `pdf_carousel` | 2-20 images required | Converted to PDF carousel |
| `article` | 0-1 image (thumbnail) | Link share, requires `platformSpecific.url` |
| `document` | exactly 1 document (PDF, Word or PowerPoint, up to 100MB) | Feed document; title from `documentTitle`. Documents publish to LinkedIn only |
| `poll` | None | Question with 2-4 answers from `platformSpecific.linkedin.poll`; needs post text |
| `reshare` | None | Shares an existing LinkedIn post from `platformSpecific.linkedin.reshareId`; post text optional |

**Media specs:** Image max 10MB (jpg/png/gif), max 20. Video max 500MB (mp4 only), max 1, 3s-30min.

**Account types:** `personal` (member profile) or `organization` (company page). Both are connected in the dashboard and then used like any other channel — `list_channels` reports which via `accountType`.

The two run on separate LinkedIn apps (company pages use the Community Management API, which LinkedIn requires to be the only product on its application), so they are **gated separately**. `list_platforms` reports company pages under `variants.organization`; the platform-level state covers personal profiles. Pages can be paused — no new page connections — while personal-profile posting is fully live. When a variant is what blocks a write, the 403 `PLATFORM_DISABLED` error carries an `accountType` field naming it.

**platformSpecific options:**
- `title` — article/video title
- `description` — article description
- `url` — **REQUIRED for article type**, link URL
- `carouselTitle` — PDF carousel title
- `documentTitle` — `document` posts: title above the document (defaults to the file name)
- `poll` — `{ question (up to 140 chars), options (2-4, up to 30 chars each), duration: ONE_DAY | THREE_DAYS (default) | SEVEN_DAYS | FOURTEEN_DAYS }`
- `reshareId` — LinkedIn post link or `urn:li:share:` / `urn:li:ugcPost:` ID (activity links are rejected)
- `thumbnailUrl` — public image URL (up to 10MB), cover for a video post
- `visibility` — `PUBLIC` (default), `CONNECTIONS` (a Page publishes it as `PUBLIC`), `LOGGED_IN`; `disableReshare` — boolean; `disablePreview` — boolean, `true` leaves off the link card on a post with no media

**Mentions:** write `@[Acme Corp](urn:li:organization:1337)` (Page) or `@[Jane Doe](urn:li:person:ID)` in `content`. `search_mentions` on a LinkedIn channel takes the Page's URL slug (exact match) and returns the token to paste. Other channels on the same post get plain `@Acme Corp`.

---

## Pinterest

| Field | Value |
|---|---|
| Platform key | `pinterest` |
| Char limit | 500 |
| Title required | **YES** — `platformSpecific.pinterest.title` (1-100 chars) |
| Board required | **YES** — `platformSpecific.pinterest.boardId` (auto-creates "BulkPublish" board if missing) |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `pin` (default) | 1 image required | Standard pin, 2:3 ratio recommended |
| `video_pin` | 1 video required | Video pin |
| `carousel` | 2-5 images required | Multi-image pin |

**Media specs:** Image max 20MB (jpg/png/webp), max 5. 1000x1500 recommended. Video mp4/mov, max 1, 4s to 5 min; Pinterest publishes no file size for ordinary video pins (2GB is its video-ads figure).

**platformSpecific options:**
- `title` — **REQUIRED**, 1-100 chars (falls back to first 100 chars of content)
- `description` — pin description, max 500 chars
- `link` — destination URL
- `boardId` — target board ID (get from `get_channel_options`)
- `dominantColor` — hex color
- `coverImageUrl` — video pin cover image. Optional: when omitted the server uses an attached image, then the video's auto-extracted poster frame
- `boardSectionId` — numeric section of the chosen board (list with `get_channel_options` and `boardId`); ignored when no board was chosen
- `coverKeyFrameTime` — `video_pin` only: whole seconds into the video to use as the cover (`coverImageUrl` wins when both are set)
- `isAiGenerated` — boolean, `true` shows Pinterest's "AI modified" label (`pin`, `video_pin` and `carousel`); Pinterest may still label a pin on its own. Set it only when the user says the content was made with AI

---

## Threads

| Field | Value |
|---|---|
| Platform key | `threads` |
| Char limit | 500 |
| Title required | No |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `text` (default) | None | Text-only post |
| `image` | 1 image required | Photo post |
| `video` | 1 video required | Video post |
| `carousel` | 2-20 images/videos | Mixed media OK |
| `repost` | None | Reposts an existing post; `platformSpecific.threads.repostId` = numeric post ID; own text/media ignored |

A chain of posts is not a post type here: send `postFormat: "thread"` with `threadParts`.

**Media specs:** Image max 8MB (jpg/png), max 20. Video max 500MB (mp4/mov), max 20, each up to 5 min.

**platformSpecific options:** `quotePostId` — quote another Threads post; `topicTag` — one topic, up to 50 characters, no leading `#`, no periods/ampersands; on a video it is left out when the caption's first hashtag names a different topic (one topic per post); `locationId` — numeric place ID from `get_channel_options` with `q` (only once the channel has granted location tagging); `replyControl` — `everyone` (default), `accounts_you_follow`, `mentioned_only`, `parent_post_author_only`, `followers_only`; `pollOptions` — 2-4 strings of 1-25 chars (text-only posts); `linkAttachment` — public http(s) URL for the preview card on a text post (Threads allows at most 5 links in total); `isAiGenerated` — `true` shows Threads' "AI info" label on every part of the post, set only when the user says the content was made with AI

---

## Bluesky

| Field | Value |
|---|---|
| Platform key | `bluesky` |
| Char limit | 300 |
| Title required | No |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `post` (default) | 0-4 images OR 0-1 video | Text-only OK. No mixing. |
| `video` | 1 video required | Video post |
| `thread` | Per-part | Use `postFormat: "thread"` + `threadParts` |
| `repost` | None | Reposts an existing post; `platformSpecific.bluesky.repostId` = bsky.app post URL or `at://` URI; own text/media ignored |

**platformSpecific options:** `replyAllow` — omitted or `[]` = everyone, else `["nobody"]` or any mix of `mention`, `following`, `follower`; `allowQuotes` — boolean (default true); `quoteId` — bsky.app post link or `at://` URI to quote; `langs` — up to 3 language codes; `contentLabel` — `sexual`, `nudity`, `porn` or `graphic-media`; `disablePreview` — boolean, `true` leaves off the link card on a post with no media

**Media specs:** Image max 10MB auto-resized to <976KB (jpg/png/webp), max 4. Video mp4 only, max 1; no size limit is published for this upload path (~19MB is proven).

---

## Google Business Profile

| Field | Value |
|---|---|
| Platform key | `gmb` |
| Char limit | 1,500 |
| Title required | Only for events (`eventTitle`) |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `standard` (default) | 0-1 image | Business update |
| `event` | 0-1 image | Requires dates/times |
| `offer` | 0-1 image | Promotional offer |

**Media specs:** Image max 5MB (jpg/png), max 1. No video support.

**platformSpecific options:**
- `ctaType` — `BOOK`, `ORDER`, `SHOP`, `LEARN_MORE`, `SIGN_UP`, `CALL`
- `ctaUrl` — CTA destination URL (not needed for CALL)
- `eventTitle` — event title (required for event type)
- `startDate` / `endDate` — `YYYY-MM-DD` format
- `startTime` / `endTime` — `HH:MM` format; optional, both or neither. Both dates are required
- `couponCode` — offer coupon code
- `redeemOnlineUrl` — offer redemption URL
- `termsConditions` — offer terms text

---

## Mastodon

| Field | Value |
|---|---|
| Platform key | `mastodon` |
| Char limit | 500, or the limit of the account's own server when it states one (`metadata.mastodonMaxChars` in `list_channels`; several Mastodon accounts use the smallest) |
| Title required | No |

**Post types:**

| Type | Media | Notes |
|---|---|---|
| `post` (default) | 0-4 images OR 0-1 video | Text-only OK. No mixing. |
| `thread` | Per-part | Use `postFormat: "thread"` + `threadParts` |
| `repost` | None | Boosts an existing post; `platformSpecific.mastodon.repostId` = status URL or ID; own text/media ignored |

**Media specs:** Image max 16MB (jpg/png/webp/avif/gif), max 4. Video max 99MB (mp4 only), max 1 (Mastodon sets no length limit).

**platformSpecific options:**
- `visibility` — `public` (default), `unlisted`, `private`, `direct`
- `spoilerText` — content warning text
- `language` — ISO 639-1 language code
- `poll` — `{ options (2-4, up to 50 chars each), expiresIn (seconds, 300-2629746), multiple?, hideTotals? }`; not with media
- `sensitive` — boolean, hides attached media behind a click
- `quoteId` — post to quote (URL, or status ID on your own server); needs a server running Mastodon 4.5 or later

---

## Discord

| Field | Value |
|---|---|
| Platform key | `discord` |
| Char limit | 2,000 |
| Title required | No |
| Target channel required | **YES** — `channelId` |

**Post types:** message with optional attachments (images/video), sent to a text channel of the connected server.

**Media specs:** up to **10 attachments**, 25MB each (Discord's limit for a non-boosted server). Images and video may be mixed.

**platformSpecific** — keyed by **channel ID**. A connected Discord "channel" in BulkPublish is an entire **server** (guild), so the message still needs a destination channel inside it:

```json
{"platformSpecific": {"discord": {"12": {"channelId": "1090123456789012345"}}}}
```

| Option | Notes |
|---|---|
| `channelId` | **REQUIRED.** The target Discord *text channel* snowflake — **not** the BulkPublish channel id used as the outer key. List postable channels with `get_channel_options`. |
| `silent`, `pin`, `startThread`, `threadName`, `buttons`, `embed`, `poll`, `tags` | Optional: notification suppression, pinning, a thread from the message, up to 5 link buttons, a rich embed, a native poll (2-10 answers), up to 5 forum tag IDs. Pins and polls need the bot's Pin Messages and Send Polls permissions. |

**Gotchas:** publishing uses a **global bot token**, not the per-user OAuth token. A failure is therefore never a re-authentication problem — reconnecting will not fix it and the channel is never flagged `needs_reconnect`. The real causes are permissions: the bot lacks access to the channel, cannot send messages there, or the channel was deleted. `_firstComment` is posted as a message in the post's thread, or as a reply to the post when it has none (max 2,000 characters).

---

## Telegram

| Field | Value |
|---|---|
| Platform key | `telegram` |
| Char limit | 4,096 (text) / 1,024 (media caption) |
| Title required | No |

**Post types:** text message, photo, video, or media group (up to 10 items), sent to the chat fixed when the channel was connected.

**platformSpecific** — keyed by **channel ID** (a flat object applies to every Telegram channel). The destination chat is fixed when the channel is connected; to publish to a second channel or group, connect it as a separate BulkPublish channel. Options: `silent`, `protectContent`, `pin`, `spoiler`, `disablePreview` (booleans); `threadId` (forum topic, digits); `buttons` (up to 3 `{ label, url }`); `poll` (`{ question, options: 2-12, anonymous?, multipleAnswers?, quiz?, correctOption? }` — `correctOption` is the 0-based answer and required for a quiz; `multipleAnswers` cannot be combined with `quiz`).

**Media specs:** images up to **10MB** (jpg/png/webp/gif) and video up to **50MB** (mp4), the most Telegram accepts from a bot. A larger file fails before anything is sent, with its size and the limit in the error.

**Gotchas:** Markdown in the content **is rendered**, the same syntax Discord reads (`**bold**`, `*italic*`/`_italic_`, `__underline__`, `~~strike~~`, `||spoiler||`, `` `code` ``, code blocks, `[anchor text](https://…)`); `&`, `<` and `>` are still safe, a backslash keeps a mark literal, and both limits count the visible text, not the marks or link addresses. When a post has media and text longer than 1,024 characters, the media is sent captionless and the full text follows as a **second message** — nothing is truncated, but it arrives as two messages.

---

## Tumblr

| Field | Value |
|---|---|
| Platform key | `tumblr` |
| Char limit | 32,768 |
| Title required | No |

**Post types:** `post` — text, photo, or video post to a Tumblr blog.

**Media specs:** up to 30 images (jpg/png/gif/webp, 20MB each), OR exactly one video (mp4/mov, 500MB). A video CANNOT be combined with images in the same post.

**platformSpecific** — keyed by **channel ID**, because one Tumblr account can own several blogs:

```json
{"platformSpecific": {"tumblr": {"12": {"blogName": "myblog", "title": "Heading", "tags": ["art"], "link": "https://example.com"}}}}
```

| Option | Notes |
|---|---|
| `blogName` | Target blog. Defaults to the blog the channel was connected as. List options via `GET /api/channels/{id}/options`. |
| `title` | Rendered as a heading above the body. |
| `tags` | Array of strings, no leading `#`. Tags drive discovery on Tumblr more than on other networks. |
| `link` | Appended as a link block. |
| `sourceUrl` | Attribution URL stored as the post's source. |
| `state` | `published` (default), `queue`, `draft` or `private`. `draft` and `private` override scheduling: the post is never made public by BulkPublish. |
| `slug` | Up to 200 characters, hyphenated into the permalink. |
| `reblogInteraction` | `everyone` or `noone`: who can reblog. |
| `reblogUrl` | A Tumblr post link: publishes a reblog of that post with your text as the comment. Not with an uploaded video. |

---

## Snapchat

| Field | Value |
|---|---|
| Platform key | `snapchat` |
| Char limit | 160 (Spotlight description / Saved Story title fallback only) |
| Title required | No |

**Post types** (set via `postTypeOverrides.snapchat`):

| Type | Media | Notes |
|---|---|---|
| `story` (default) | exactly 1 image or video | The caption is NOT sent to Snapchat — plain stories carry no text. |
| `saved_story` | exactly 1 image or video | Title max 45 chars; defaults to the first line of the caption, truncated. |
| `spotlight` | 1 video only, 6–60s | Caption becomes the description (max 160 chars, truncated); hashtags are clickable. |

**Media specs:** exactly ONE file per post. Images jpg/png; videos mp4/mov, vertical, max 1GB. Story video 5–60s, Spotlight 6–60s; Saved Story video is not length-checked.

**platformSpecific** — keyed by **channel ID** (a flat object applies to every Snapchat channel):

```json
{"platformSpecific": {"snapchat": {"12": {"link": "https://example.com/drop", "linkStickerText": "Shop now", "overlayText": "Spring drop is live", "storyDurationDays": 3}}}}
```

| Option | Notes |
|---|---|
| `title` | Saved Story title, max 45 chars. Defaults to the caption's first line, truncated. |
| `locale` | Spotlight locale. Default `en_US`. |
| `link` | Story and Spotlight. Full http(s) URL, opened from a link sticker on the snap. |
| `linkStickerText` | Up to 40 characters, one line, no emoji. Ignored without `link`. |
| `linkStickerPosition` | `top`, `middle` or `bottom`. Ignored without `link`. Centred when omitted. |
| `overlayText` | Story and Spotlight. On-screen text, one line of up to 250 characters, no emoji. Not the caption. |
| `overlayPosition` | `top`, `middle` or `bottom`. |
| `storyDurationDays` | Story only. `1` (24 hours, default), `2`, `3` or `7`. |

A video with `link` or `overlayText` must be vertical (9:16); photos of any shape work. `saveToProfile` is still accepted but does nothing: Snapchat no longer lets an app choose it.

**Gotchas:** `_firstComment` is NOT supported. Engagement (individual comments/reactions) is not readable. Metrics ARE reported: impressions, reach, likes, comments, shares, clicks, video views.

---

## Shopify Blog

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `shopify` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes an article on the blog of a Shopify store linked to the organization. Connect it on the Channels page; it cannot be connected through the API.

```json
{"platformSpecific": {"shopify": {"12": {"title": "How to care for linen", "excerpt": "Washing, drying and storing it.", "tags": ["guides", "linen"]}}}}
```

Keyed by **channel ID** (a flat object applies to every Shopify Blog channel).

| Option | Notes |
|---|---|
| `title` | Up to 255 characters. When omitted, the first line of the text becomes the title and is left out of the body. |
| `excerpt` | Summary shown on the blog page, up to 1,000 characters. |
| `tags` | Array of up to 50 strings, up to 100 characters each. |
| `draft` | Default `false`. `true` saves the article hidden in Shopify. |
| `authorName` | Up to 100 characters. Defaults to the store's name. |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only up to 20 (jpg, png, webp, gif, max 20MB each). The first becomes the article image and the others follow the text.

**Gotchas:** options sent outside `platformSpecific.shopify` are ignored, `draft` included, so the article is published. A hidden article still reports `published`, with no `platformUrl`. `_firstComment` is NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Webflow CMS

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `webflow` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes an item in a CMS collection, usually the blog, on a Webflow site linked to the organization. The collection is chosen when the channel is connected on the Channels page.

```json
{"platformSpecific": {"webflow": {"12": {"title": "Inside our spring rebrand", "excerpt": "What changed, and why.", "slug": "spring-rebrand"}}}}
```

Keyed by **channel ID** (a flat object applies to every Webflow CMS channel).

| Option | Notes |
|---|---|
| `title` | Up to 256 characters. When omitted, the first line of the text becomes the title and is left out of the body. |
| `excerpt` | Up to 1,000 characters. Fills the collection's summary field, if it has one. |
| `slug` | Up to 200 lowercase letters, numbers and hyphens. Made from the title when omitted; a taken one gets a short suffix. |
| `draft` | Default `false`. `true` saves the item as a draft in Webflow. |

**Text:** plain text, up to 100,000 characters. **Media:** optional, images only (jpg, png, webp, gif). The first fills the collection's image field, which takes up to 4MB: a larger one is reduced to fit, except a GIF, which fails the item. The rest follow the text.

**Gotchas:** tags are not supported. A collection that is new to the site refuses live items until the site has been published once in Webflow. Options sent outside `platformSpecific.webflow` are ignored, `draft` included. A draft still reports `published`, with no `platformUrl`. `_firstComment` is NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Dribbble

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `dribbble` |
| Char limit | 5,000 |
| Title required | No (defaults to the first line) |

**Post types:** `shot` (the only type; `post` is not accepted).

The post becomes a shot on the connected Dribbble account. Connect the account on the Channels page; it cannot be connected through the API.

```json
{"platformSpecific": {"dribbble": {"12": {"title": "Banking app onboarding", "tags": ["ui", "mobile", "fintech"]}}}}
```

Keyed by **channel ID** (a flat object applies to every Dribbble channel).

| Option | Notes |
|---|---|
| `title` | Up to 120 characters. When omitted, the first line of the text becomes the title and is left out of the description. A shot with neither fails. |
| `tags` | Array of up to 50 strings, up to 100 characters each. Dribbble takes 12, so the first 12 are used. |

**Text:** plain text, up to 5,000 characters. It becomes the description, one paragraph per line. **Media:** an image is **required** (jpg, png, gif, max 8MB), at exactly 400×300, 800×600 or 1600×1200 pixels. Another size is rejected with `400 VALIDATION_ERROR` when the post is scheduled or published (a draft can still be saved with it); if the size is not known then, that destination fails with the reason instead. Only the first image is used. No video.

**Gotchas:** Dribbble shows a shot to other people only when the account is a **Designer Account**. From any other account only its owner can see it, and the destination still reports `published`. Options sent outside `platformSpecific.dribbble` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read, no metrics and no channel options to list.

---

## WordPress

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `wordpress` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes an entry on a self-hosted WordPress site. Connect the site on the Channels page. A blog on WordPress.com is its own platform, `wpcom` (below).

```json
{"platformSpecific": {"wordpress": {"12": {"title": "How we roast our beans", "excerpt": "From green bean to bag in four days.", "categoryIds": [4], "tags": ["coffee", "roasting"]}}}}
```

Keyed by **channel ID** (a flat object applies to every WordPress channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. An article with neither fails. |
| `status` | `publish` (default), `draft` (saved unpublished), `pending` (left for an editor to review) or `private` (only people signed in to the site with the right to read private posts see it). The destination reports `published` in every case. |
| `excerpt` | Summary shown on the site's listing pages, up to 1,000 characters. |
| `slug` | Up to 200 lowercase letters, numbers and hyphens. Made from the title when omitted. |
| `postType` | `post` (default), `page`, or the slug of another type the site publishes, from `get_channel_options` with `type: "types"`. A type the site does not offer fails the destination. |
| `categoryIds` | Array of up to 50 category ids, from `type: "terms"` with `taxonomy: "category"`. |
| `tagIds` | Array of up to 50 ids of tags the site already has, from `type: "terms"` with `taxonomy: "post_tag"`. |
| `terms` | Terms of any other taxonomy, by its slug: `{"genre": [4, 9]}`. Up to 20 taxonomies, up to 50 ids each. |
| `tags` | Array of up to 50 tag names, up to 100 characters each. One the site does not have yet is created. Used where the type takes tags, so not on a page. |
| `sticky` | `true` keeps a post at the top of the blog. Ignored for other types. |
| `comments` | `open` or `closed`: whether visitors can comment. The site's own setting applies when omitted. |
| `parentId` | The entry this one sits under, for types that nest, such as a page. From `type: "parents"` (with `postType`, default `page`). |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, up to 20 files in all: images (jpg, png, webp, gif, max 20MB each) and up to 5 videos (mp4, mov, webm, max 200MB each), mixed if you like. The first image becomes the featured image; the other files follow the text.

**Gotchas:** in `terms`, a taxonomy the chosen type does not have is left out. Options sent outside `platformSpecific.wordpress` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## WordPress.com

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `wpcom` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes an entry on a WordPress.com blog. Connect the blog on the Channels page.

```json
{"platformSpecific": {"wpcom": {"12": {"title": "Three days in Lisbon", "excerpt": "Where we ate, walked and got lost.", "tags": ["travel", "portugal"]}}}}
```

Keyed by **channel ID** (a flat object applies to every WordPress.com channel).

The options are those in the WordPress table above: `title`, `status`, `excerpt`, `slug`, `postType`, `categoryIds`, `tagIds`, `terms`, `tags`, `sticky`, `comments` and `parentId`, with the same limits.

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image becomes the featured image and the others follow the text. No video.

**Gotchas:** WordPress.com does not share the post to social accounts connected there. Options sent outside `platformSpecific.wpcom` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Ghost

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `ghost` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes a post on a Ghost site. Connect the site on the Channels page.

```json
{"platformSpecific": {"ghost": {"12": {"title": "Notes on a quiet launch", "excerpt": "What we did instead of a big day.", "tags": ["launches"]}}}}
```

Keyed by **channel ID** (a flat object applies to every Ghost channel).

| Option | Notes |
|---|---|
| `title` | Up to 255 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A post with neither fails. |
| `status` | `published` (default) or `draft`, which saves the post in Ghost without publishing it. The destination still reports `published`. |
| `excerpt` | Summary shown on the site, up to 300 characters. |
| `slug` | Up to 200 lowercase letters, numbers and hyphens. Made from the title when omitted. |
| `tags` | Array of up to 50 tag names, up to 100 characters each. |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image becomes the feature image and the others follow the text. No video.

**Gotchas:** the post is not sent to members by email. Options sent outside `platformSpecific.ghost` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## DEV

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `devto` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes an article on DEV. Connect the account on the Channels page.

```json
{"platformSpecific": {"devto": {"12": {"title": "Paging a large list without offsets", "description": "Why offset paging gets slow, and what to use.", "tags": ["webdev", "database"], "canonicalUrl": "https://example.com/paging"}}}}
```

Keyed by **channel ID** (a flat object applies to every DEV channel).

| Option | Notes |
|---|---|
| `title` | Up to 128 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. An article with neither fails. |
| `description` | Summary shown in feeds and link previews, up to 300 characters. |
| `tags` | Array of up to 50 strings, up to 100 characters each. DEV takes 4, made of letters and digits: other characters are removed, they are lowercased, and the first 4 are used. |
| `canonicalUrl` | `https` address where the article was first published, up to 2,000 characters. DEV refuses one that another article already uses. |
| `series` | Name of the series the article belongs to, up to 200 characters. |
| `draft` | Default `false`. `true` saves the article unpublished on DEV. The destination still reports `published`. |

**Text:** Markdown, up to 100,000 characters. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image becomes the cover and the others follow the text. No video.

**Gotchas:** DEV shows the images from BulkPublish, so deleting a file from the media library removes it from the article. Options sent outside `platformSpecific.devto` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Blogger

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `blogger` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line) |

**Post types:** `article` (the only type).

The post becomes a post on a blog of the connected Google account. Connect the account on the Channels page.

```json
{"platformSpecific": {"blogger": {"12": {"title": "Spring term dates", "blogId": "BLOG_ID", "labels": ["school", "dates"]}}}}
```

Keyed by **channel ID** (a flat object applies to every Blogger channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A post with neither fails. |
| `blogId` | Which blog, as a string, from `get_channel_options`. When omitted: the account's default blog, else its only one. With several blogs and no default the destination fails. Set the default with `update_channel` with `defaultBlogId`. |
| `labels` | Array of up to 20 labels, up to 100 characters each. `tags` is accepted as another name; `labels` wins when both are set. |
| `draft` | Default `false`. `true` saves the post as a draft on Blogger. The destination still reports `published`, with no `platformUrl`. |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image goes above the text, where Blogger takes its thumbnail from, and the others follow it. No video.

**Gotchas:** Blogger shows the images from BulkPublish, so deleting a file from the media library removes it from the post. Options sent outside `platformSpecific.blogger` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Lemmy

**Opening in stages.** Not every organization can connect it yet. If `list_channels` shows no such channel, the user adds one on the Channels page, when it is offered there.

| Field | Value |
|---|---|
| Platform key | `lemmy` |
| Char limit | 10,000 |
| Title required | No (defaults to the first line) |

**Post types:** `post` (the only type).

The post goes to one Lemmy community, with a title, text and either a link or one image. The community is chosen when the account is connected on the Channels page; a post can name another.

```json
{"platformSpecific": {"lemmy": {"12": {"title": "We open-sourced our backup tool", "community": "selfhosted@lemmy.world", "url": "https://example.com/backup-tool"}}}}
```

Keyed by **channel ID** (a flat object applies to every Lemmy channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A post with neither fails. |
| `community` | The community: its name, or `name@server` for one on another server. The one chosen when connecting is used when omitted. |
| `url` | `https` address the post links to, up to 2,000 characters. When omitted, the post's first image is used; with a link, the image is not sent. |
| `nsfw` | `true` marks the post as NSFW. |

**Text:** Markdown, up to 10,000 characters. **Media:** optional, one image (jpg, png, webp, gif, max 10MB). Extra images are ignored, not refused. No video.

**Gotchas:** Options sent outside `platformSpecific.lemmy` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Website

| Field | Value |
|---|---|
| Platform key | `website` |
| Char limit | 100,000 |
| Title required | No (defaults to the first line when there is more than one) |

**Post types:** `article` (the only type).

For a site with no other way to add a post from outside. The post is added to a block on the customer's own site, which shows the channel's newest 20 posts, newest first. The user names the site on the Channels page and pastes the code they get into it once.

`accountType` says which site builder the channel was set up for: `google_sites`, `weebly`, `jimdo` (Jimdo Creator), `strikingly`, or `website` for any other site that takes HTML. Posting is the same on all of them. Strikingly is not open for new connections yet.

```json
{"platformSpecific": {"website": {"12": {"title": "Open day on Saturday"}}}}
```

Keyed by **channel ID** (a flat object applies to every Website channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. The heading above the post. When omitted, the first line of a post with more than one line becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A one-line post has no title. |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image goes above the text and the others follow it. No video. A post needs text or an image.

**Gotchas:** the block shows the images from BulkPublish, so deleting a file from the media library removes it from the site. `platformUrl` is the post's place in the block, not the address of the page the block is on. Options sent outside `platformSpecific.website` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.
