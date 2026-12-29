# Platform-Specific Options

## Platform Availability

Not every platform is publishable at every moment. Each one carries a
server-controlled availability state, which you can read from
`GET /api/platforms`:

| State | New connections | Existing channels | Meaning |
|-------|-----------------|-------------------|---------|
| `on` | ✅ | ✅ publish normally | Fully available. |
| `connect_off` | ❌ | ✅ publish normally | New connections are paused — typically while a platform app review is pending. Customers already connected are unaffected. |
| `off` | ❌ | ⏸ posts **held** | Kill switch. Posts are held, **not failed**, and publish automatically once the platform is re-enabled. |

Platforms that are switched off are **included** in the response with
`enabled: false` and a `reason`, so you can distinguish "switched off right now"
from "not supported". A platform that has not been released to your account yet
is not listed at all.

```json
{
  "platforms": [
    {
      "platform": "tumblr",
      "displayName": "Tumblr",
      "enabled": true,
      "state": "on",
      "reason": "enabled",
      "canConnect": true,
      "canPublish": true,
      "message": null
    }
  ]
}
```

Creating or publishing a post that targets an `off` platform returns **403** with
`code: "PLATFORM_DISABLED"`:

```json
{
  "error": {
    "message": "LinkedIn is temporarily unavailable. Scheduled posts are on hold and will publish once it's back.",
    "code": "PLATFORM_DISABLED",
    "platform": "linkedin",
    "state": "off",
    "reason": "flag_off"
  }
}
```

This is distinct from `FEATURE_DISABLED`, which means the platform is not
included in the organization's plan. `PLATFORM_DISABLED` is temporary and
resolves without any action from you; `FEATURE_DISABLED` requires an upgrade.

Posts already scheduled when a platform goes `off` need no intervention — do not
delete and recreate them. They remain scheduled and publish on their own once
the platform returns.

### Variants (sub-platforms gated on their own)

Some platforms are two integrations under one name, approved separately by the
vendor. Those report a `variants` object keyed by the channel `accountType` it
covers, with the same fields as the platform itself:

```json
{
  "platform": "linkedin",
  "state": "on",
  "canConnect": true,
  "canPublish": true,
  "variants": {
    "organization": {
      "label": "LinkedIn Company Pages",
      "enabled": false,
      "state": "connect_off",
      "reason": "flag_connect_off",
      "canConnect": false,
      "canPublish": true,
      "message": "New LinkedIn Company Pages connections are paused. Pages you've already connected keep working."
    }
  }
}
```

`linkedin.organization` covers company pages, which run on a
separate LinkedIn app (Community Management API) with its own review, so pages
can be paused while personal-profile posting is fully live. The platform-level
state describes personal profiles; check the variant before offering a
company-page connect.

`website` has one variant per site builder: `google_sites`, `weebly`, `jimdo`
(Jimdo Creator) and `strikingly`. Any other site follows the platform-level
state. Strikingly is not open for new connections yet.

A variant is never more permissive than its parent: a platform in state `off`
means every variant is off too. When a variant is what blocks a write, the 403
`PLATFORM_DISABLED` error carries an extra `accountType` field naming it:

```json
{
  "error": {
    "message": "LinkedIn Company Pages are temporarily unavailable. Scheduled posts are on hold and will publish once they're back.",
    "code": "PLATFORM_DISABLED",
    "platform": "linkedin",
    "accountType": "organization",
    "state": "off",
    "reason": "flag_off"
  }
}
```


## Post Types by Platform

Use the `postTypeOverrides` field to set a specific post type per platform:

```json
{
  "postTypeOverrides": {
    "instagram": "reel",
    "facebook": "story",
    "youtube": "short"
  }
}
```

| Platform | Available Post Types |
|----------|---------------------|
| Instagram | `feed_photo`, `feed_video`, `reel`, `story`, `carousel` |
| Facebook | `post`, `reel`, `story` |
| TikTok | `video`, `photo_slideshow` |
| YouTube | `video`, `short` |
| LinkedIn | `post`, `multi_image`, `pdf_carousel`, `article`, `document`, `poll`, `reshare` |
| Pinterest | `pin`, `video_pin`, `carousel` |
| Threads | `text`, `image`, `video`, `carousel`, `repost`, `thread` (this platform's own thread from `platformThreadParts`) |
| X (Twitter) | `tweet` (use `postFormat: "thread"` for threads), `repost` |
| Bluesky | `post` (use `postFormat: "thread"` for threads), `repost` |
| Mastodon | `post` (use `postFormat: "thread"` for threads), `repost` |
| Google Business | `standard`, `event`, `offer` |
| Tumblr | `post` |
| Snapchat | `story` (default), `saved_story`, `spotlight` |
| Shopify Blog | `article` |
| Webflow CMS | `article` |
| Dribbble | `shot` |
| WordPress | `article` |
| WordPress.com | `article` |
| Ghost | `article` |
| DEV | `article` |
| Blogger | `article` |
| Lemmy | `post` |
| Website | `article` |
| Discord | `post` |
| Telegram | `post` |

If not specified, the platform's default post type is used based on the attached media.

### Video length

A video outside its post type's range is rejected with `400 VALIDATION_ERROR`
when the post is scheduled or published. A draft can still be saved with it.

| Platform | Post type | Video length |
|----------|-----------|--------------|
| Instagram | `reel`, `feed_video` | 3 seconds to 15 minutes |
| Instagram | `story` | 3 to 60 seconds |
| Facebook | `reel` | 3 to 90 seconds |
| Facebook | `story` | 3 to 60 seconds |
| Threads | `video`, `carousel` | up to 5 minutes |
| LinkedIn | `post` | 3 seconds to 30 minutes |
| Pinterest | `video_pin` | at least 4 seconds |
| Snapchat | `story` | 5 to 60 seconds |
| Snapchat | `spotlight` | 6 to 60 seconds |

Other post types and platforms are not length-checked. Some platforms still
apply their own limit when the post is published: TikTok's depends on the
account (3 minutes for everyone, 5 or 10 for some), and X allows 140 seconds,
or up to 4 hours on X Premium.

---

Each platform has unique features and requirements. BulkPublish lets you configure per-platform options through the `platformSpecific` field when creating or updating a post.

## Using platformSpecific

The `platformSpecific` object is keyed by platform name. Include only the platforms you want to customize:

```json
{
  "content": "New product launch!",
  "channels": [
    {"channelId": 1, "platform": "instagram"},
    {"channelId": 2, "platform": "youtube"},
    {"channelId": 3, "platform": "x"}
  ],
  "platformSpecific": {
    "instagram": {
      "collaborators": "partner1, partner2"
    },
    "youtube": {
      "title": "New Product Launch - Full Demo",
      "privacyStatus": "public",
      "categoryId": "28"
    },
    "x": {
      "replySettings": "following"
    }
  },
  "status": "scheduled",
  "scheduledAt": "2026-04-10T12:00:00Z"
}
```

## Per-Platform Content

If you need different text for different platforms, use `platformContent` instead of (or alongside) `platformSpecific`:

```json
{
  "content": "Default text for all platforms.",
  "platformContent": {
    "x": "Short version for X (280 chars max)",
    "linkedin": "Longer, more professional version for LinkedIn..."
  },
  "channels": [
    {"channelId": 1, "platform": "x"},
    {"channelId": 2, "platform": "linkedin"},
    {"channelId": 3, "platform": "facebook"}
  ],
  "status": "draft"
}
```

Platforms listed in `platformContent` use that text. All others fall back to the `content` field.

## Per-Platform Media

To send different attached files to different platforms, attach every file in `mediaFiles` and say which ones each platform gets in `platformMediaFileIds`:

```json
{
  "content": "New collection is live.",
  "mediaFiles": [12, 14, 15],
  "platformMediaFileIds": {
    "instagram": [12, 14, 15],
    "x": [14],
    "linkedin": []
  },
  "channels": [
    {"channelId": 1, "platform": "instagram"},
    {"channelId": 2, "platform": "x"},
    {"channelId": 3, "platform": "linkedin"},
    {"channelId": 4, "platform": "facebook"}
  ],
  "status": "draft"
}
```

- A platform that is not listed (Facebook above) publishes all of `mediaFiles`, in order.
- A listed platform publishes exactly the files in its list, in that order. An empty list (LinkedIn above) publishes it without media.
- Every id must also be in `mediaFiles`, or the request is refused with `400 VALIDATION_ERROR`. Each platform's media limits (how many files, which types) are checked against its own list.
- On `PUT /api/posts/{id}`, sending `platformMediaFileIds` replaces the stored choice. If you leave it out but change `mediaFiles`, files no longer attached drop out of each list, and a platform left with none of the files it named goes back to all of the post's media.
- Thread posts ignore it: each thread part carries its own media.
- Instagram's `userTags` `mediaIndex` keeps counting `mediaFiles`, not the Instagram list. TikTok's `photoCoverIndex` counts the images in TikTok's own list.
- Repeat schedules take the same field (`POST /api/schedules`, `PUT /api/schedules/{id}`), measured against the schedule's `mediaFileIds`, and every run's post carries the choice. A post created with `repeatSchedule` copies its choice onto the schedule.

## Reposts

Post type `repost` (via `postTypeOverrides`) on **X, Threads, Bluesky and Mastodon**
reposts an existing post at the scheduled time. The post's own text and media
are ignored; the target goes in `platformSpecific.<platform>.repostId`:

| Platform | Accepts |
|---|---|
| `x` | status URL or ID |
| `mastodon` | status URL or ID |
| `bluesky` | `https://bsky.app/profile/<handle>/post/<rkey>` or an `at://` URI |
| `threads` | the numeric post ID (Threads links carry a short code the API cannot resolve) |

```json
{ "content": "", "channels": [{ "channelId": 12, "platform": "x" }],
  "postTypeOverrides": { "x": "repost" },
  "platformSpecific": { "x": { "repostId": "https://x.com/jack/status/20" } } }
```

A missing or unparsable target is rejected with `400 VALIDATION_ERROR`.

## Auto First Comment

Most platforms support `_firstComment` in `platformSpecific`. After the post is published, BulkPublish automatically posts a comment on the published content:

```json
{
  "content": "Check out our new feature!",
  "channels": [{"channelId": 1, "platform": "instagram"}],
  "platformSpecific": {
    "_firstComment": "Link in bio for more details! #newfeature #launch"
  },
  "status": "scheduled",
  "scheduledAt": "2026-04-10T12:00:00Z"
}
```

This is commonly used on Instagram to keep the caption clean while adding hashtags or CTAs in the first comment.

**Not every platform can post one.** Supported on X, Instagram, Facebook,
LinkedIn, YouTube, Threads, Bluesky, Mastodon, Telegram, TikTok and Discord.
**Not supported on Pinterest, Google Business, Tumblr, Snapchat, Shopify Blog, Webflow CMS, Dribbble,
WordPress, WordPress.com, Ghost, DEV, Blogger, Lemmy or Website**, which
offer no way to comment.

Sending `_firstComment` to an unsupported platform does **not** fail the post.
The main post publishes normally and no comment is posted there, so a missing
first comment on those platforms is expected behaviour, not an incident.

Two supported networks have conditions of their own:

- **TikTok** posts the comment only on accounts with comments and insights
  turned on (the account's menu on the Channels page); on other accounts it is
  skipped, not failed. It goes out once TikTok makes the video public, which can
  be a few minutes after the post publishes, never on a draft
  (`sendToDrafts`) or a `SELF_ONLY` video, and it may be at most 1,200 characters.
- **Discord** has no comments, so the first comment is a message in the post's
  thread (a forum post, or a message with `startThread`), or otherwise a reply
  to the post in the same channel. At most 2,000 characters.

### A different first comment per network

`_firstComment` at the **top level** of `platformSpecific` applies to every
network on the post. To give one network its own, put `_firstComment` inside
that platform's key. The network's own text wins over the top-level one:

```json
{
  "platformSpecific": {
    "_firstComment": "Link in bio for more details!",
    "linkedin": { "_firstComment": "Read the full article: https://example.com/a" },
    "x": { "_firstComment": "" }
  }
}
```

Here LinkedIn gets the article link, X gets no first comment (an empty or blank
string turns it off for that network), and every other network gets the top-level
text. `null`, or no `_firstComment` in a platform's key, falls back to the
top-level text. It is set per platform: a `_firstComment` inside a channel-id
key, or a network-level one that is not a string or `null`, is refused with
`400 VALIDATION_ERROR`.

---

## Instagram

### Post Types

| Value | Description |
|-------|-------------|
| `feed_photo` | Single photo post |
| `feed_video` | Single video post. Published as a Reel, exactly like `reel` |
| `reel` | Short-form vertical video |
| `story` | Photo or video story (disappears after 24h) |
| `carousel` | 2 to 20 photos/videos in a swipeable post |

A `feed_photo` must be between 9:16 (tall) and 1.91:1 (wide), and the first photo of a `carousel` no taller than 9:16. See [Media Checks](#media-checks).

### Options

```json
{
  "instagram": {
    "collaborators": "username1, username2",
    "shareToStory": true,
    "trialReel": true,
    "graduationStrategy": "auto",
    "thumbnailTimestamp": 3.5,
    "coverUrl": "https://example.com/cover.jpg"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `collaborators` | string | Comma-separated usernames, **without a leading `@`** (the value is passed through as written). Tagged as co-authors. Post types `feed_photo`, `feed_video`, `reel` and `carousel` -- on a carousel the co-authors are set on the carousel itself, not on its individual items. Ignored on `story`, which has no co-author concept |
| `shareToStory` | boolean | Also share the post to your story |
| `trialReel` | boolean | Post as a trial reel, shown to non-followers first. Post types `reel` and `feed_video` -- Instagram publishes every video post as a Reel, so they are the same |
| `graduationStrategy` | string | `"manual"` or `"auto"` -- how a trial reel graduates to the full audience. Ignored unless `trialReel` is true |
| `thumbnailTimestamp` | number | Seconds into the video to use as the cover frame. Post types `feed_video` and `reel`. Ignored when `coverUrl` is set |
| `coverUrl` | string | Cover image for a video or Reel, as a public image URL. Post types `feed_video` and `reel` |
| `userTags` | array | People tagged in the post: `[{ "username": "name", "x": 0.4, "y": 0.6, "mediaIndex": 0 }]`. See below |
| `shareToFeed` | boolean | **Reels only** (`reel` and `feed_video`). `false` shows the Reel only in the Reels tab; `true` also shows it in the main feed. Omit for Instagram's own default (feed and Reels tab). Ignored on other post types |
| `locationId` | string | Digits only: the numeric ID of a Facebook Page that has a location (shown in the Page's About section). Photos, videos, Reels and carousels; not Stories. Instagram refuses the post if it does not recognise the ID as a place |
| `isAiGenerated` | boolean | `true` shows Instagram's "AI info" label, disclosing that the post contains AI-generated content. Every post type; on a carousel it is set on the carousel itself, not on its items. Only `true` is sent: `false` or omitting it adds no label, and Instagram may still label a post on its own. A non-boolean is rejected with `400 VALIDATION_ERROR` |
| `isPaidPartnership` | boolean | `true` shows Instagram's "Paid partnership" label, the disclosure for a post made in exchange for payment or something of value, without naming a brand. Feed photos, videos, Reels, Stories and carousels; on a carousel it is set on the carousel itself, not on its items. **Only for accounts connected through Facebook** (`metadata.connectionMethod: "facebook"`): for an account connected with Instagram sign-in it is accepted but ignored, and the post publishes without the label. Only `true` is sent: `false` or omitting it adds no label. A non-boolean is rejected with `400 VALIDATION_ERROR` |
| `audio` | object or null | Licensed music for a Reel: `{ "audioId": "1234567890", "audioVolume": 60, "videoVolume": 100 }`. Post types `reel` and `feed_video`; ignored on others. **Only for accounts connected through Facebook.** See below |

**`userTags`.** `username` is a public Instagram account (letters, numbers,
periods, underscores, up to 30 characters; a leading `@` is optional). `x` and
`y` are the person's position on the photo, from 0 to 1 measured from the top
left, and must be given together or not at all. `mediaIndex` is the item of the
post's media the tag belongs to, counting from 0 in the order the media is
attached (default 0). Up to 20 people per photo or video. On a single photo and
on each photo of a carousel a tag needs `x` and `y`; a tag without a position is
left out. On a Reel or video post people are tagged by username only: any
position is ignored and `mediaIndex` does not matter. Carousel videos and
Stories carry no tags. Tags follow position, so re-check them if you reorder the
media. An invalid username, `x` or `y` outside 0 to 1 (or only one of them), a
negative or fractional `mediaIndex`, more than 20 on one item, or a value that is
not an array is rejected with `400 VALIDATION_ERROR`; a non-boolean `shareToFeed`
or a `locationId` that is not digits is too.

**Music (`audio`).** Find a track with `GET /api/channels/{id}/options` on the
Instagram channel. It answers `{ "type": "audio", "items": [{ "id", "title",
"artist", "coverUrl", "durationMs", "previewUrl" }] }`, where everything but
`id` and `title` may be missing. With no `q` it lists trending tracks, `?q=<words>`
searches, and `?audioType=original_sound` searches original sounds instead of
music. `?probe=1` only reports whether the account can add music, without
searching. Pass the track's `id` as `audioId`.

| Field | Type | Description |
|-------|------|-------------|
| `audioId` | string | **Required.** Digits only, the track's `id` from the search. A number is accepted and read as its digits |
| `audioVolume` | integer | How loud the music is, 1 to 100. Instagram's default is 100. `0` is rejected with `400 VALIDATION_ERROR`, because Instagram refuses a Reel whose music volume is 0; to mute the music, remove it. A post or repeat schedule saved with `0` before this minimum publishes at 1 |
| `videoVolume` | integer | How loud the video's own sound is, 0 to 100. Instagram's default is 100 |
| `title`, `artist` | string | Display only, up to 200 characters each: kept so the post can show the chosen track again. Not sent to Instagram |
| `coverUrl` | string | Display only: the track's artwork. Only an `https` link is kept; anything else is dropped without an error. Not sent to Instagram |

Absent, `null` or `{}` means no music. A non-numeric `audioId`, an `audioVolume`
outside 1 to 100, a `videoVolume` outside 0 to 100, a volume that is not a whole
number, or a non-empty object without `audioId` is
rejected with `400 VALIDATION_ERROR`.

Only an Instagram account connected through Facebook can add music: its channel
has `metadata.connectionMethod: "facebook"`. On an account connected with
Instagram sign-in the field is accepted but dropped, and the Reel publishes
without music; the music search answers `{ "type": "audio", "unavailable":
"facebook_required", "items": [] }` there. Reconnect the account with Facebook
to use it. `"unavailable": "disabled"` means music is not available for this
workspace right now.

Instagram does not add music to a video with no sound, so a silent sound track
is added to a copy of a silent video before it is sent (the picture is
unchanged). If that is not possible the post fails with a message saying to use
a video with sound or remove the music.

### Notes

- Instagram requires JPEG images. BulkPublish auto-converts PNG/WebP to JPEG before publishing.
- Carousels support 2 to 20 items (images, videos or a mix).
- Reels must be vertical video.
- **A video cover, two ways.** `thumbnailTimestamp` names a moment in the video;
  `coverUrl` supplies a separate image. Instagram accepts one or the other and
  rejects a request carrying both, so when both are set only `coverUrl` is sent.
  Both apply to `feed_video` as well as `reel` — they are the same container.

### Mentions

Instagram needs no token: a plain `@username` in `content` becomes a mention by
itself when the post publishes.

- `GET /api/channels/{id}/mentions?q=<username>` on an Instagram channel looks up a business or creator account by its exact username and returns its `handle` as `@username`. A personal account cannot be looked up, but typing its username still mentions it.
- The lookup needs the account connected through Facebook (`metadata.connectionMethod: "facebook"` in the channel list). An account connected with Instagram sign-in answers `{ "users": [], "notice": "..." }`.
- When nothing matches, the response carries a `notice` saying what to type instead.

---

## TikTok

### Post Types

| Value | Description |
|-------|-------------|
| `video` | Standard video upload |
| `photo_slideshow` | Photo slideshow (up to 35 images) |

### Options

```json
{
  "tiktok": {
    "privacyLevel": "PUBLIC_TO_EVERYONE",
    "disableDuet": false,
    "disableStitch": false,
    "disableComment": false,
    "isAigc": false,
    "brandContentToggle": false,
    "brandOrganicToggle": false,
    "thumbnailTimestamp": 2.0
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `privacyLevel` | string | Who can see the post (see table below) |
| `disableDuet` | boolean | Prevent others from creating duets |
| `disableStitch` | boolean | Prevent others from stitching |
| `disableComment` | boolean | Turn off comments |
| `isAigc` | boolean | Mark as AI-generated content |
| `brandContentToggle` | boolean | Mark as paid partnership |
| `brandOrganicToggle` | boolean | Mark as organic brand content |
| `thumbnailTimestamp` | number | Seconds into the video for the cover image |
| `sendToDrafts` | boolean | Send a `video` or `photo_slideshow` post to the creator's TikTok drafts instead of publishing it (default `false`). See below |
| `photoCoverIndex` | integer | `photo_slideshow` only: which image is the cover, a whole number 0 to 34 counting from 0 in attachment order (default 0). An index past the last attached image falls back to the first. Ignored on video posts |
| `autoAddMusic` | boolean | Photo posts published directly: lets TikTok add a recommended track (default `false`). Ignored with `sendToDrafts` |

**Video quality.** There is no HD or quality option, because TikTok's posting
API does not offer one (the "Upload HD" switch exists only in TikTok's app). The
video file is passed to TikTok exactly as uploaded, without re-encoding, so
quality depends on the source file and on TikTok's own processing. TikTok
recommends MP4 with H.264, and accepts 23 to 60 fps and 360 to 4096 pixels on
each side.

**Frame rate.** A video outside 23 to 60 frames per second is refused with
`400 VALIDATION_ERROR` when the post is created, updated or published. See
[Media Checks](#media-checks).

**`sendToDrafts`.** TikTok notifies the creator in the app, where they add a
sound, choose who can view the post and publish it themselves. With
`sendToDrafts: true`, `privacyLevel` is not required, and `privacyLevel`,
`disableDuet`, `disableStitch`, `disableComment`, `isAigc`, `brandContentToggle`,
`brandOrganicToggle`, `autoAddMusic` and `thumbnailTimestamp` are ignored:
they are direct-post settings, chosen in the TikTok app for a draft. A video
draft carries **no caption** (the creator writes it in the app); a photo draft
sends the caption and honours `photoCoverIndex`. Once TikTok has the draft, the
post's TikTok destination becomes `published` with **no `platformUrl`**, because
there is no public post until the creator posts it. For about a week after that
we check whether the creator has posted it; once they have, `platformPostId`
becomes the TikTok video id, `platformUrl` is filled in, and analytics are
collected from then on. A non-boolean value is
rejected with `400 VALIDATION_ERROR`, as is a `photoCoverIndex` that is not a
whole number from 0 to 34.

### Privacy Levels

| Value | Description |
|-------|-------------|
| `PUBLIC_TO_EVERYONE` | Visible to everyone |
| `MUTUAL_FOLLOW_FRIENDS` | Visible to mutual followers |
| `FOLLOWER_OF_CREATOR` | Visible to your followers |
| `SELF_ONLY` | Visible only to you |

### Notes

- Photo slideshows require images at most 1080px on the longest side.
- Videos must be MP4 or MOV format.
- `_firstComment` needs comments and insights turned on for the account, and is
  posted once the video is public (not on drafts or `SELF_ONLY` videos), up to
  1,200 characters. See [Auto First Comment](#auto-first-comment).

---

## YouTube

### Post Types

| Value | Description |
|-------|-------------|
| `video` | Standard YouTube video |
| `short` | YouTube Short (vertical, 3 minutes or less) |

### Options

```json
{
  "youtube": {
    "title": "My Video Title",
    "privacyStatus": "public",
    "categoryId": "28",
    "madeForKids": false,
    "playlistId": "PLxxxxxxxx",
    "thumbnailUrl": "https://example.com/thumb.jpg"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `title` | string | **Required.** Video title |
| `privacyStatus` | string | `"public"`, `"unlisted"`, or `"private"` (default: `"public"`) |
| `categoryId` | string | YouTube category ID (default: `"22"` People & Blogs) |
| `madeForKids` | boolean | Whether the video is made for kids (COPPA compliance) |
| `playlistId` | string | Add the video to this playlist after upload |
| `thumbnailUrl` | string | URL of a custom thumbnail image |
| `containsSyntheticMedia` | boolean | `true` tells YouTube the video contains realistic altered or synthetic content (a real person appearing to say or do something they did not, altered footage of real events or places, or a realistic scene that did not happen). Default: not disclosed |
| `notifySubscribers` | boolean | Only an explicit `false` changes anything: it publishes without notifying the channel's subscribers |
| `license` | string | `"youtube"` (default) or `"creativeCommon"` (Creative Commons Attribution) |
| `embeddable` | boolean | `false` stops other websites embedding the video |
| `publicStatsViewable` | boolean | `false` hides the extended statistics on the watch page |
| `defaultLanguage` | string | Language of the title and description: a language code such as `en`, `pt-BR` or `zh-Hans` |
| `defaultAudioLanguage` | string | Language spoken in the video, as a language code |
| `recordingDate` | string | When the video was recorded: `YYYY-MM-DD` or an ISO 8601 date-time (a plain date is stored as midnight UTC) |

The last eight apply to post types `video` and `short` and are sent to YouTube only
when set, so YouTube's own defaults (and the channel's upload defaults) apply
otherwise. A non-boolean, an unknown `license`, a bad language code or a bad date
is rejected with `400 VALIDATION_ERROR`.

### Category IDs

| ID | Category |
|----|----------|
| `1` | Film & Animation |
| `2` | Autos & Vehicles |
| `10` | Music |
| `15` | Pets & Animals |
| `17` | Sports |
| `19` | Travel & Events |
| `20` | Gaming |
| `22` | People & Blogs |
| `23` | Comedy |
| `24` | Entertainment |
| `25` | News & Politics |
| `26` | Howto & Style |
| `27` | Education |
| `28` | Science & Technology |
| `29` | Nonprofits & Activism |

### Notes

- YouTube only accepts video uploads. Text-only posts are not supported.
- The `title` field is required for all YouTube posts.
- The post's `content` field becomes the video description on YouTube.

---

## Pinterest

### Options

```json
{
  "pinterest": {
    "1": {"boardId": "board_123"},
    "title": "Pin Title",
    "description": "Pin description text",
    "link": "https://example.com/page"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `{channelId}` | object | Board selection per channel: `{"boardId": "board_id"}` |
| `title` | string | **Required.** Pin title |
| `description` | string | Pin description (overrides the post's `content` if set) |
| `link` | string | Destination URL when the pin is clicked |
| `dominantColor` | string | Hex color for the pin, e.g. `#FF5733` |
| `coverImageUrl` | string | Cover image for `video_pin` posts. Optional — when omitted, an image attached alongside the video is used, otherwise the video's auto-extracted poster frame |
| `coverKeyFrameTime` | integer | `video_pin` only: use the frame at this many seconds into the video (whole number, 0 or more) as the cover. A time past the end uses the last frame. `coverImageUrl` wins when both are sent |
| `boardSectionId` | string | Numeric ID of a section of the chosen board, sent beside its board (`{"<channelId>": {"boardId": "...", "boardSectionId": "..."}}`, or the flat pair). `pin`, `video_pin` and `carousel`. Non-numeric values are rejected with `400 VALIDATION_ERROR`. A flat `boardSectionId` is ignored for a channel that has its own `boardId`, and any section is ignored when no board was chosen and the pin goes to the default board |
| `isAiGenerated` | boolean | `true` shows Pinterest's "AI modified" label on the pin (`pin`, `video_pin` and `carousel`). Only `true` is sent: `false` or omitting it adds no label, and Pinterest may still label a pin on its own. A non-boolean is rejected with `400 VALIDATION_ERROR` |

List a board's sections with `GET /api/channels/{id}/options?boardId=<boardId>` on a
Pinterest channel: it answers `{ "type": "sections", "items": [{ "id", "name" }] }`
instead of the boards. A non-numeric `boardId` returns 400 `Invalid board ID`.

### Board Selection

Pinterest requires a board for each pin. Set the board per channel ID:

```json
{
  "pinterest": {
    "5": {"boardId": "board_abc123"}
  }
}
```

You can fetch available boards for a channel:

```bash
curl "https://app.bulkpublish.com/api/channels/5/options" \
  -H "Authorization: Bearer bp_your_key_here"
```

If the platform refuses the channel's access (for example it was revoked), `GET /api/channels/{id}/options` answers `409` with `"code": "CHANNEL_NEEDS_RECONNECT"`, and the channel is usually flagged `needsReconnect` in the channel list as well. Reconnect it from the Channels page in the app, then ask again.

### Notes

- A `title` is required for Pinterest pins.
- Each pin can link to one external URL.
- Video pins need a cover image. You rarely have to supply one: the server resolves `coverImageUrl` → an attached image → the video's auto-extracted poster frame, and only fails when all three are missing (e.g. a video uploaded before poster generation existed).

---

## Google Business Profile

### Post Types

| Value | Description |
|-------|-------------|
| `post` | Standard update |
| `event` | Event with dates |
| `offer` | Offer with coupon code |

### Options

```json
{
  "gmb": {
    "ctaType": "LEARN_MORE",
    "ctaUrl": "https://example.com",
    "eventTitle": "Grand Opening",
    "startDate": "2026-04-10",
    "startTime": "09:00",
    "endDate": "2026-04-10",
    "endTime": "17:00",
    "couponCode": "SAVE20",
    "redeemOnlineUrl": "https://example.com/redeem",
    "termsConditions": "Valid until April 30, 2026"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `ctaType` | string | Call-to-action button type (see table below) |
| `ctaUrl` | string | URL for the CTA button (required unless `ctaType` is `CALL`) |
| `eventTitle` | string | **Required for event/offer posts.** Title of the event or offer |
| `startDate` | string | Start date (`YYYY-MM-DD`). Required for events and offers |
| `startTime` | string | Start time (`HH:MM`). Optional; send it with `endTime` |
| `endDate` | string | End date (`YYYY-MM-DD`). Required for events and offers |
| `endTime` | string | End time (`HH:MM`). Optional; send it with `startTime` |
| `couponCode` | string | Coupon code (offers only) |
| `redeemOnlineUrl` | string | URL to redeem the coupon online |
| `termsConditions` | string | Terms and conditions text |

### CTA Types

| Value | Label |
|-------|-------|
| `LEARN_MORE` | Learn More |
| `BOOK` | Book |
| `ORDER` | Order |
| `SHOP` | Shop |
| `SIGN_UP` | Sign Up |
| `CALL` | Call (uses listing phone number) |

---

## X / Twitter

### Options

```json
{
  "x": {
    "replySettings": "everyone"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `replySettings` | string | Who can reply to the tweet. Applies to a single post and to the first post of a thread |
| `poll` | object | `{ "options": [...], "durationMinutes": 1440 }`: 2 to 4 choices of 1 to 25 characters each (spaces trimmed) and a duration of 5 to 10080 minutes (7 days) |
| `quoteId` | string | The post to quote: its numeric ID or its `x.com` / `twitter.com` status URL. Cannot be combined with `poll`. X now refuses most quote posts sent through its API: a post by the same account is accepted, one that mentions it may be, and any other quote fails when the post publishes |
| `communityId` | string | Posts into an X Community: its numeric ID or its `https://x.com/i/communities/<id>` URL. The account must be a member |
| `shareWithFollowers` | boolean | With `communityId`, also shows the post to your followers (default `false`). Ignored without `communityId` |
| `isAiGenerated` | boolean | `true` discloses to X that the post contains AI-generated media. Sent on a single post and on the first post of a thread, and on every later part of a thread that carries media; not sent on a repost. Only `true` is sent; a non-boolean is rejected with `400 VALIDATION_ERROR` |

A poll cannot be combined with media or with `quoteId`; either combination is
rejected with `400 VALIDATION_ERROR` (a poll with media is checked when the post is
scheduled or published, so a draft may hold both). On a thread, `poll`, `quoteId`
and `communityId` apply to the first post only. None of these applies to a `repost`.

### Reply Settings

| Value | Description |
|-------|-------------|
| `everyone` | Anyone can reply (default) |
| `following` | Only people you follow can reply |
| `mentionedUsers` | Only mentioned users can reply |

### Notes

- X has a 280-character limit, or 25,000 for an account with a paid X subscription
  (Basic, Premium or Premium+). The subscription is read when the account is connected
  and shows as `metadata.xSubscription` on `GET /api/channels` (`Basic`, `Premium`,
  `PremiumPlus` or `None`); after subscribing, reconnect the channel once. A post going
  to several X accounts is held to the smallest of their limits, and a channel connected
  before this was read counts as 280 until it is reconnected.
- Thread posts (multi-part) are supported via `postFormat: "thread"` with `threadParts`.
  Every part is checked against the limit of every platform the post targets, so a long
  part 3 is rejected up front (400 `VALIDATION_ERROR`, naming the part) rather than
  failing mid-thread with the earlier parts already public. `platformThreadParts` lets one
  platform carry its own parts, and those are the ones checked for it.
- **One post, X as a thread.** In a post that is not a thread, set
  `postTypeOverrides.x` to `"thread"` and give X at least two parts in
  `platformThreadParts.x`: X publishes those parts as a thread while every other
  platform publishes the post as usual (an Instagram Reel, a LinkedIn post). The same
  works for Threads, Bluesky and Mastodon.
- **A poll on any part.** A thread part takes `poll: { options, durationMinutes }`
  (2 to 4 choices of 1 to 25 characters; 5 to 10080 minutes, default 1440). X and
  Threads post it on that part, replies included; Mastodon only on the first part;
  Bluesky has no polls. A part with a poll cannot carry media.
- X can be connected on every plan. Pro, Business and Agency include a monthly X
  allowance; Free and Lifetime include none, so posting to X there uses prepaid X
  credits. A paid plan that has used its allowance draws on credits the same way.

---

## Threads

### Options

```json
{
  "threads": {
    "quotePostId": "12345678901234567",
    "topicTag": "photography",
    "locationId": "987654321"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `quotePostId` | string | ID of a Threads post to quote. On a thread it applies to the first post |
| `topicTag` | string | One topic per post, up to 50 characters, without a leading `#`. A longer value, or one containing a period or an ampersand, is rejected with `400 VALIDATION_ERROR`. On a video, if the caption's first hashtag names a different topic, the caption is published as written and `topicTag` is left out: Threads allows one topic per post, and the caption's first hashtag is then the post's topic. |
| `locationId` | string | Numeric place ID from `GET /api/channels/{id}/options?q=<place>` on the Threads channel. Location search answers `{ "unavailable": true }` until the connected account has granted location tagging; reconnect the channel after it is enabled. |

Both apply to the root post of a thread, never to its replies.

| Field | Type | Description |
|-------|------|-------------|
| `replyControl` | string | Who can reply: `everyone` (default, not sent), `accounts_you_follow`, `mentioned_only`, `parent_post_author_only` (only you) or `followers_only`. Applies to the post itself (text, image, video, carousel and the first part of a thread), never to later replies in a thread; ignored on a repost. Another value is rejected with `400 VALIDATION_ERROR`, with a "did you mean" hint for upper-case spellings |
| `pollOptions` | string[] | 2 to 4 poll choices of 1 to 25 characters each (empty strings are ignored; an array with none filled means no poll). Threads only allows polls on text-only posts, so on an image, video or carousel post the poll is left out; in a thread it goes on the first part when that part has no media |
| `linkAttachment` | string | An `http(s)` URL on a public host that Threads shows as the preview card on a text post; left out on other post types. When omitted, Threads shows a card for the first link in the text. Threads refuses a post with more than 5 links in total, and a link here that differs from every link in the text counts as one more |
| `isAiGenerated` | boolean | `true` shows Threads' "AI info" label on a text, image, video or carousel post, and on every part of a thread (on a carousel it is set on the carousel itself). Only `true` is sent: `false` or omitting it adds no label, and Threads may still label a post on its own. A non-boolean is rejected with `400 VALIDATION_ERROR` |

### Notes

- Thread posts (multi-part) are supported.
- Supports images and videos.

---

## Facebook

### Options

```json
{
  "facebook": {
    "shareToStory": true,
    "thumbnailUrl": "https://example.com/cover.jpg"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `shareToStory` | boolean | Also share the post to your Facebook story |
| `thumbnailUrl` | string | Cover image for a video or Reel, as a public image URL. Omit to let Facebook choose a frame |
| `textFormatPresetId` | string | Digits only (a Facebook background ID). Shows a short text post on a coloured background. See below |
| `isAiGenerated` | boolean | `true` shows Facebook's "AI info" label, disclosing that the post contains AI-generated content. See below |
| `disablePreview` | boolean | `true` stops BulkPublish attaching a link card on a post with no media (default `false`). See below |

**`disablePreview`.** A post with no photo, video or document shows a link card
for the first link in its text (title, description and image read from the
linked page). `true` stops BulkPublish attaching that card. Facebook may still
build a card from a link in the text by itself, so the field cannot promise a
post without one; on LinkedIn and Bluesky the link is then published as text
only. It has no effect on a post with media, which never gets a card. Only
`true` turns the card off; a non-boolean is rejected with `400 VALIDATION_ERROR`.
LinkedIn and Bluesky take the same field, each set on its own, and Telegram has
its own. X, Threads, Mastodon and Discord build a card from the link themselves
and offer no way to turn it off.

**`isAiGenerated`.** Applies to text, link and photo posts, Reels and video
Stories (including a video shared to Story). Facebook offers no label on regular
video posts or photo Stories, where it is ignored. On text, link and photo posts
Facebook takes the label only as an edit of the published post, so it is added a
moment after publishing; if Facebook refuses it, the post stays published without
the label rather than failing. On a Reel or video Story it is sent with the post,
and if Facebook refuses the label the post is published without it. Only `true`
is sent: `false` or omitting it adds no label, and Facebook may still label a post
on its own. A non-boolean is rejected with `400 VALIDATION_ERROR`.

**`textFormatPresetId`.** Used only on a Page feed post with no photo, video or
link card and at most 130 characters; anywhere else it is left out and the post
publishes as plain text. Facebook retires backgrounds over time, so if Facebook
refuses the background the post is published once more without it rather than
failing. Anything but digits is rejected with `400 VALIDATION_ERROR`.

### Notes

- **The cover lands a moment after the post.** Facebook only accepts a cover
  once the video exists, so it is applied after the video publishes rather than
  as part of it. The post is reported successful as soon as the video is live.
- **A cover never fails a post.** If the image cannot be fetched, or Facebook
  rejects it, the video stays published with the frame Facebook chose.

### Mentions

Mention a Facebook Page by writing a token into `content`:

```
Thanks to @[Acme Corp](facebook:page:1234567890) for hosting us
```

- `GET /api/channels/{id}/mentions?q=<page-username>` on a Facebook channel returns ready-made tokens in `handle`. The lookup is an exact match, not a name search: the query is the username in the Page's address (`facebook.com/<username>`), its numeric Page ID, or a pasted Page URL. `vanityName` is the username (or ID) it matched, so confirm it is the Page you meant. People's profiles are never returned.
- The token publishes as a real mention in the post text and in a first comment. It links only when the mentioned Page allows others to tag it.
- On every other channel of the same post the token publishes as plain `@Acme Corp`, and it counts as `@Acme Corp` toward character limits everywhere.
- When nothing matches, the response carries a `notice` saying what to type instead.

---

## LinkedIn

### Post types

Override via `postTypeOverrides.linkedin`:

| Type | Description | Media |
|------|-------------|-------|
| `post` (default) | Text post, optionally with a single image or video | 0–1 image OR 0–1 video |
| `multi_image` | Image gallery | 2–20 images |
| `pdf_carousel` | Images converted to a swipeable PDF carousel | 2–20 images |
| `article` | Link share with preview (requires `platformSpecific.linkedin.url`) | 0–1 image (thumbnail) |
| `document` | One PDF, Word or PowerPoint file (up to 100 MB and 300 pages), shown in the feed as a document people page through. Title from `documentTitle` | exactly 1 document, no images or videos |
| `poll` | A question with 2 to 4 answers, from `platformSpecific.linkedin.poll`. Needs post text | none |
| `reshare` | Shares an existing LinkedIn post, from `platformSpecific.linkedin.reshareId`. Post text is optional and is published alongside the shared post | none |

### Platform-specific options (`platformSpecific.linkedin`)

| Field | Type | Notes |
|-------|------|-------|
| `url` | string | **Required** for `article`; the link to share |
| `title` | string | Article or video title |
| `description` | string | Article description |
| `carouselTitle` | string | Title shown on a `pdf_carousel` |
| `documentTitle` | string | `document` posts only: the title shown above the document in the feed. Defaults to the file's name |
| `poll` | object | **Required** for `poll` posts: `{ "question": "...", "options": [...], "duration": "THREE_DAYS" }`. `question` up to 140 characters; `options` 2 to 4 strings of up to 30 characters (blank entries ignored); `duration` one of `ONE_DAY`, `THREE_DAYS` (default), `SEVEN_DAYS`, `FOURTEEN_DAYS`. Votes are visible to the author, as on LinkedIn |
| `reshareId` | string | **Required** for `reshare` posts: the post's LinkedIn link (the post's menu, "Copy link to post") or its `urn:li:share:<id>` / `urn:li:ugcPost:<id>` ID. Activity links (`urn:li:activity:<id>`) cannot be reshared and are rejected when the post is scheduled or published |
| `thumbnailUrl` | string | Cover for a `post` that carries a video: a public `http(s)` link to an image of up to 10 MB. A cover that cannot be fetched, is not an image or is too large is skipped and the video publishes with the frame LinkedIn picks |
| `visibility` | string | `PUBLIC` (default), `CONNECTIONS` (your first-degree connections; personal profiles only, on a Page it is published as `PUBLIC`) or `LOGGED_IN` (signed-in LinkedIn members). Every post type |
| `disableReshare` | boolean | `true` stops other members resharing the post (default `false`). Every post type |
| `disablePreview` | boolean | `true` leaves off the link card on a post with no media, so the link is published as text only (default `false`). See [Facebook](#facebook) |

Each field is optional on its own; what a post type needs is checked when the post
is scheduled or published, so a draft may be incomplete. Off-spec values are
rejected with `400 VALIDATION_ERROR`.

**Documents.** The media library accepts PDF, Word (`.doc`, `.docx`) and
PowerPoint (`.ppt`, `.pptx`) files up to 100 MB, and
`GET /api/media?type=document` lists them. A document can only be published to
LinkedIn, as a `document` post: a post that carries one and targets any other
platform, or a LinkedIn post type other than `document`, is rejected with
`400 VALIDATION_ERROR` when it is scheduled or published (a draft may hold one).

### Mentions

Write a mention straight into `content` in LinkedIn's own form:

```
Big news with @[Acme Corp](urn:li:organization:1337) and @[Jane Doe](urn:li:person:AbC-dEf)
```

- `GET /api/channels/{id}/mentions?q=<vanity-name>` on a LinkedIn channel returns ready-made Page tokens in `handle`. The lookup is an exact match on the Page's URL slug (`linkedin.com/company/<vanity-name>`), not a name search; a pasted company URL works too. A personal-profile channel borrows a connected Page's access for the lookup, and answers with a `notice` when the workspace has no Page connected.
- People have no search API; a person token needs the member's URN from elsewhere.
- On every other channel of the same post the token publishes as plain `@Acme Corp`, and it counts as `@Acme Corp` toward character limits everywhere.
- Reserved LinkedIn formatting characters in the rest of the text (`( ) [ ] { } < > | ~ _ * @ \`) are escaped at publish time, so they appear literally. `#hashtags` still work.

### Media rules

- **Images:** JPEG, PNG, GIF — up to 10 MB each, max 20 per post.
- **Video:** MP4, up to 500 MB, 3 seconds to 30 minutes long, max 1 per post.
- **Character limit:** 3,000.

### Account types

A connected LinkedIn channel is one of two `accountType` values, returned by `GET /api/channels`:

- `personal` — a member's personal LinkedIn profile.
- `organization` — a LinkedIn company page.

### Notes

- Connect personal profiles and company pages in the dashboard (each is a one-time
  LinkedIn authorization). Once connected they behave identically — list them with
  `GET /api/channels` and post to them by `channelId` like any other channel.
- The two run on **separate LinkedIn apps** (LinkedIn requires the Community
  Management API used by company pages to be the only product on its
  application), so they are gated separately: `GET /api/platforms` reports
  company pages under `variants.organization` while the platform-level state
  covers personal profiles. See [Variants](#variants-sub-platforms-gated-on-their-own).

---

## Bluesky

Standard post creation with text and images. Optional `platformSpecific.bluesky` settings:

| Field | Type | Description |
|-------|------|-------------|
| `replyAllow` | string[] | Who can reply. Omitted or `[]` means everyone; otherwise `["nobody"]`, or any mix of `mention` (accounts mentioned in the post), `following` (accounts you follow) and `follower` (your followers). `"nobody"` cannot be combined with other values. Set right after the post publishes; if Bluesky refuses it, the post stays published without it |
| `allowQuotes` | boolean | `false` stops other accounts quoting the post (default `true`). Set right after publishing, like `replyAllow` |
| `quoteId` | string | The post to quote: a `https://bsky.app/profile/<handle>/post/<id>` link or an `at://` URI (a bare ID is read as one of your own posts). A quote replaces a link card; with images or a video attached both appear together. If the post cannot be found, publishing fails before anything is posted |
| `langs` | string[] | Up to 3 language codes, such as `en` or `pt-BR` |
| `contentLabel` | string | A content warning: `sexual`, `nudity`, `porn` or `graphic-media` |
| `disablePreview` | boolean | `true` leaves off the link card on a post with no media, so the link is published as text only (default `false`). See [Facebook](#facebook) |

On a thread, `replyAllow`, `allowQuotes` and `quoteId` apply to the first post;
`langs` and `contentLabel` apply to every part. None applies to a `repost`. Bad
values are rejected with `400 VALIDATION_ERROR`.

### Notes

- Thread posts (multi-part) are supported.
- Up to 4 images per post.

---

## Mastodon

Standard post creation with text, images, and videos. Optional `platformSpecific.mastodon` settings:

| Field | Type | Description |
|-------|------|-------------|
| `poll` | object | `{ "options": [...], "expiresIn": 86400, "multiple": false, "hideTotals": false }`: 2 to 4 choices of 1 to 50 characters, `expiresIn` in seconds from 300 to 2629746, `multiple` lets voters pick more than one choice, `hideTotals` hides counts until the poll ends. Cannot be combined with media. A server configured with tighter limits refuses the post at publish time with its own message |
| `sensitive` | boolean | Hides the attached media behind a click (default `false`). No effect on a post without media |
| `quoteId` | string | The post to quote: its URL, or its status ID on your own server (a URL from another server is looked up from your account first). Needs a server running Mastodon 4.5 or later; on an older server publishing fails with "Your Mastodon server does not support quote posts yet" and nothing is posted. If the quoted author does not allow quotes, Mastodon refuses the post |

On a thread, `poll` and `quoteId` apply to the first post; `sensitive` applies to
every part. None applies to a `repost`. A poll with media is rejected with
`400 VALIDATION_ERROR` when the post is scheduled or published (a draft may hold both).

### Notes

- Thread posts (multi-part) are supported.
- Up to 4 media attachments per post.
- Character limit: 500, or the limit of the account's own server when it states
  one. The limit is read when the account is connected and returned as
  `metadata.mastodonMaxChars` on `GET /api/channels`. An account connected
  before the limit was read keeps 500 until it is reconnected. A post to several
  Mastodon accounts is held to the smallest of their limits.

---

## Tumblr

```json
{
  "platformSpecific": {
    "tumblr": {
      "12": {
        "blogName": "myblog",
        "title": "An optional heading",
        "tags": ["art", "design"],
        "link": "https://example.com",
        "sourceUrl": "https://example.com/original"
      }
    }
  }
}
```

### Options

| Field | Type | Description |
|-------|------|-------------|
| `blogName` | string | Which blog to publish to. Defaults to the blog the channel was connected as. |
| `title` | string | Rendered as a heading above the post body. |
| `tags` | string[] | Tumblr tags, without the leading `#`. |
| `link` | string | Appended to the post as a link block. |
| `sourceUrl` | string | Attribution URL stored as the post's source. |
| `state` | string | `published` (default), `queue`, `draft` or `private`. A scheduled post with `published` still goes out at its scheduled time; `draft` and `private` override that and the post is never made public by BulkPublish. |
| `slug` | string | Up to 200 characters; lowercased and hyphenated into the permalink. |
| `reblogInteraction` | string | Who can reblog the post: `everyone` or `noone`. |
| `reblogUrl` | string | A Tumblr post link (`tumblr.com/<blog>/<id>` or `<blog>.tumblr.com/post/<id>`): publishes a reblog of that post with your text as the comment. Anything else is rejected with `400 VALIDATION_ERROR`, and so is a reblog with an uploaded video, which Tumblr does not take. |

Note that `platformSpecific.tumblr` is keyed by **channel ID**, because a single
Tumblr account can own several blogs and each connected channel may target a
different one.

### Notes

- A Tumblr account usually owns multiple blogs. The channel connects as the
  account's **primary** blog; use `blogName` to publish to a different one.
  Call `GET /api/channels/{id}/options` to list the available blogs.
- Up to **30 images** per post, **or exactly one video** — a video cannot be
  mixed with images in the same post.
- Tags matter more on Tumblr than on most networks: they drive discovery.
- Posts are built with Tumblr's Neue Post Format. Content longer than 4,096
  characters is automatically split across multiple text blocks.

---

## Snapchat

```json
{
  "platformSpecific": {
    "snapchat": {
      "12": {
        "title": "Behind the scenes",
        "locale": "en_US",
        "saveToProfile": true
      }
    }
  }
}
```

### Post types

Set via `postTypeOverrides.snapchat` — one of `story`, `saved_story`, `spotlight`:

| Type | Media | Text behaviour |
|------|-------|----------------|
| `story` (default) | exactly 1 image or video | The caption is **not** sent to Snapchat — stories carry no text. |
| `saved_story` | exactly 1 image or video | Published as a Saved Story with a `title` (max 45 chars; defaults to the first line of the caption, truncated). |
| `spotlight` | video only, 6–60s | The caption becomes the Spotlight description (max 160 chars, truncated); hashtags in it are clickable. |

### Options

| Field | Type | Description |
|-------|------|-------------|
| `title` | string | Saved Story title, max 45 chars. Defaults to the first line of the caption, truncated. |
| `locale` | string | Spotlight locale, e.g. `en_US` (the default). |
| `saveToProfile` | boolean | Spotlight only. Default `true`; `false` sends `skip_save_to_profile` to Snap. |

Like Discord and Tumblr, `platformSpecific.snapchat` is keyed by
**channel ID** (a flat object is also accepted and applies to every Snapchat
channel on the post).

### Notes

- Every Snapchat post requires **exactly one** media file — images as jpg/png,
  videos as mp4/mov, vertical, max 1GB. Story video is 5–60 seconds and
  Spotlight 6–60s; Snap documents no length for a Saved Story, so none is checked.
  A video outside its range is rejected with `400 VALIDATION_ERROR` when the
  post is scheduled or published; a draft can still be saved with it.
- First comments (`_firstComment`) are **not** supported on Snapchat.
- Engagement (individual comments/reactions) is not readable; per-post metrics
  are (see [Metrics by Platform](#metrics-by-platform)).

---

## Shopify Blog

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only up to 20 (jpg, png, webp, gif, max 20MB each). The first becomes the article image and the others follow the text, shown from the media library: deleting one removes it from the article.

**Gotchas:** options sent outside `platformSpecific.shopify` are ignored, `draft` included, so the article is published. A hidden article still reports `published`, with no `platformUrl`. `_firstComment` is NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Webflow CMS

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

**Gotchas:** Dribbble shows a shot to other people only when the account is a **Designer Account**. From any other account only its owner can see it, and the destination still reports `published`. The post type is `shot`; `post` is not accepted. Options sent outside `platformSpecific.dribbble` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read, no metrics and no channel options to list.

---

## WordPress

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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
| `postType` | `post` (default), `page`, or the slug of another type the site publishes, from `GET /api/channels/{id}/options?type=types`. A type the site does not offer fails the destination. |
| `categoryIds` | Array of up to 50 category ids, from `?type=terms&taxonomy=category`. |
| `tagIds` | Array of up to 50 ids of tags the site already has, from `?type=terms&taxonomy=post_tag`. |
| `terms` | Terms of any other taxonomy, by its slug: `{"genre": [4, 9]}`. Up to 20 taxonomies, up to 50 ids each. |
| `tags` | Array of up to 50 tag names, up to 100 characters each. One the site does not have yet is created. Used where the type takes tags, so not on a page. |
| `sticky` | `true` keeps a post at the top of the blog. Ignored for other types. |
| `comments` | `open` or `closed`: whether visitors can comment. The site's own setting applies when omitted. |
| `parentId` | The entry this one sits under, for types that nest, such as a page. From `?type=parents` (with `postType`, default `page`). |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, up to 20 files in all: images (jpg, png, webp, gif, max 20MB each) and up to 5 videos (mp4, mov, webm, max 200MB each), mixed if you like. The first image becomes the featured image; the other files follow the text.

**Gotchas:** in `terms`, a taxonomy the chosen type does not have is left out. Options sent outside `platformSpecific.wordpress` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## WordPress.com

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

The post becomes an entry on a WordPress.com blog. Connect the blog on the Channels page. The options are the same as WordPress's, under `platformSpecific.wpcom`.

```json
{"platformSpecific": {"wpcom": {"12": {"title": "Three days in Lisbon", "excerpt": "Where we ate, walked and got lost.", "tags": ["travel", "portugal"]}}}}
```

Keyed by **channel ID** (a flat object applies to every WordPress.com channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. An article with neither fails. |
| `status` | `publish` (default), `draft` (saved unpublished), `pending` (left for an editor to review) or `private` (only people signed in to the site with the right to read private posts see it). The destination reports `published` in every case. |
| `excerpt` | Summary shown on the site's listing pages, up to 1,000 characters. |
| `slug` | Up to 200 lowercase letters, numbers and hyphens. Made from the title when omitted. |
| `postType` | `post` (default), `page`, or the slug of another type the site publishes, from `GET /api/channels/{id}/options?type=types`. A type the site does not offer fails the destination. |
| `categoryIds` | Array of up to 50 category ids, from `?type=terms&taxonomy=category`. |
| `tagIds` | Array of up to 50 ids of tags the site already has, from `?type=terms&taxonomy=post_tag`. |
| `terms` | Terms of any other taxonomy, by its slug: `{"genre": [4, 9]}`. Up to 20 taxonomies, up to 50 ids each. |
| `tags` | Array of up to 50 tag names, up to 100 characters each. One the site does not have yet is created. Used where the type takes tags, so not on a page. |
| `sticky` | `true` keeps a post at the top of the blog. Ignored for other types. |
| `comments` | `open` or `closed`: whether visitors can comment. The site's own setting applies when omitted. |
| `parentId` | The entry this one sits under, for types that nest, such as a page. From `?type=parents` (with `postType`, default `page`). |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image becomes the featured image and the others follow the text. No video.

**Gotchas:** WordPress.com does not share the post to social accounts connected there. Options sent outside `platformSpecific.wpcom` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Ghost

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

The post becomes a post on a blog of the connected Google account. Connect the account on the Channels page.

```json
{"platformSpecific": {"blogger": {"12": {"title": "Spring term dates", "blogId": "BLOG_ID", "labels": ["school", "dates"]}}}}
```

Keyed by **channel ID** (a flat object applies to every Blogger channel).

| Option | Notes |
|---|---|
| `title` | Up to 200 characters. When omitted, the first line of the text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A post with neither fails. |
| `blogId` | Which blog, as a string, from `GET /api/channels/{id}/options`. When omitted: the account's default blog, else its only one. With several blogs and no default the destination fails. Set the default with `PATCH /api/channels/{id}` with `defaultBlogId`. |
| `labels` | Array of up to 20 labels, up to 100 characters each. `tags` is accepted as another name; `labels` wins when both are set. |
| `draft` | Default `false`. `true` saves the post as a draft on Blogger. The destination still reports `published`, with no `platformUrl`. |

**Text:** plain text, up to 100,000 characters. Blank lines become paragraphs and web addresses become links. **Media:** optional, images only, up to 20 (jpg, png, webp, gif, max 20MB each). The first image goes above the text, where Blogger takes its thumbnail from, and the others follow it. No video.

**Gotchas:** Blogger shows the images from BulkPublish, so deleting a file from the media library removes it from the post. Options sent outside `platformSpecific.blogger` are ignored. `_firstComment` and threads are NOT supported. There are no comments to read and no metrics beyond link clicks.

---

## Lemmy

**Opening in stages.** `GET /api/platforms` lists it once the organization can connect it. If it is not there, it is not available to this account yet.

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

---

## Discord

```json
{
  "platformSpecific": {
    "discord": {
      "12": { "channelId": "1090123456789012345" }
    }
  }
}
```

The **outer** key is the BulkPublish channel ID; the **inner** `channelId` is the
Discord channel (the snowflake ID of the text channel inside the server). They
are different IDs that happen to share a name — a connected Discord "channel" in
BulkPublish is an entire *server* (guild), so the message still needs a
destination channel within it.

A flat `{"channelId": "..."}` is also accepted and applies to every Discord
channel on the post, as is a default stored on the connection.

### Options

| Field | Type | Description |
|-------|------|-------------|
| `channelId` | string | **Required.** The Discord text channel to post in. Call `GET /api/channels/{id}/options` to list the server's postable channels (text, announcement, and forum channels). |
| `silent` | boolean | Suppresses notifications for the message. |
| `buttons` | array | Link buttons, up to 5: `[{ "label": "...", "url": "https://..." }]`, label up to 80 characters. |
| `startThread` | boolean | Starts a thread from the message, named by `threadName` (up to 100 characters). No effect on a forum channel, where each post is already its own thread. |
| `embed` | object | `{ "title": "...", "color": "blue" }`: sends the text as a rich embed with the first image inside. `title` up to 256 characters; `color` one of `orange`, `blue`, `green`, `red`, `purple`, `gray`. |
| `poll` | object | A native poll: `question` (up to 300 characters), `answers` (2 to 10, each up to 55 characters), `durationHours` (whole number 1 to 768, default 24), `multiselect` (boolean). |
| `pin` | boolean | Pins the message. If Discord refuses, the post stays published and a warning is recorded. |
| `tags` | string[] | Up to 5 forum tag IDs (digits) for a forum channel; the channels and tag IDs come from `GET /api/channels/{id}/options`. |

Pinning and polls need the bot to hold the Pin Messages and Send Polls permissions.
Servers where the bot was added earlier must grant them in the server's role
settings, otherwise those options are refused by Discord. Values outside these
limits are rejected with `400 VALIDATION_ERROR` naming the path.

### Notes

- Publishing fails with "No Discord channel selected for this message" if no
  channel ID can be resolved from the post, a flat value, or the connection
  default.
- Posting uses a **global bot token**, not the per-user OAuth token. A publish
  failure is therefore never a re-authentication problem — the channel is never
  flagged `needs_reconnect`, and reconnecting will not fix a failed Discord post.
  The usual causes are permissions: the bot lacks access to the channel, lacks
  permission to send messages there, or the channel was deleted. Those are
  returned as plain-language errors.
- Up to **10 attachments** per message, 25 MB each — Discord's limit for a
  standard (non-boosted) server.
- **`_firstComment` is posted as a message**: in the post's thread when it has
  one (a forum post, or `startThread`), otherwise as a reply to the post in the
  same channel. It does not ping anyone. See [Auto First Comment](#auto-first-comment).
- Character limit: 2,000 — tighter than every platform except X (280 on a standard account),
  Bluesky (300), Threads / Pinterest / Mastodon (500) and Google Business
  (1,500). Use `platformContent` to supply a shorter variant rather than letting
  the post fail validation.

---

## Telegram

The destination chat is fixed when the channel is connected, so a post needs
only `content` and any media. Optional `platformSpecific.telegram` settings,
nested under the BulkPublish channel id (or flat, to apply to every Telegram
channel on the post):

| Field | Type | Description |
|-------|------|-------------|
| `silent` | boolean | Send without a notification sound. |
| `protectContent` | boolean | Recipients cannot forward or save the message. |
| `pin` | boolean | Pin the message after sending. The bot needs the right to pin messages (in a channel, to edit messages); without it the post still publishes, unpinned. |
| `threadId` | string or number | Forum topic to post into: digits only, up to 12. |
| `buttons` | array | Link buttons under the message, up to 3: `[{ "label": "...", "url": "https://..." }]`, label up to 64 characters. Telegram takes no buttons on an album of two or more photos or videos, so they are left off one. |
| `spoiler` | boolean | Hides the attached photos, videos and GIFs behind a spoiler. |
| `disablePreview` | boolean | Turns off the link preview on a post with no media. |
| `poll` | object | Sent as a poll after the message: `question` (1 to 300 characters, required), `options` (2 to 12 answers, each up to 100 characters), `anonymous` (default `true`), `multipleAnswers` (default `false`), `quiz` (default `false`), `correctOption` (0-based index of the right answer, required when `quiz` is `true`). `multipleAnswers` cannot be combined with `quiz`. |

A blank button or poll answer row is dropped; anything else outside these limits is
rejected with `400 VALIDATION_ERROR` naming the path. Attached GIFs, audio and
other files are sent as an animation, an audio file or a document according to
their type.

Each Telegram connection stores its own bot token (from @BotFather) together
with one target chat, which is why there is nothing to select per post. To
publish to a second channel or group, connect it as a separate BulkPublish
channel.

### Notes

- **Markdown is rendered**, the same syntax Discord reads: `**bold**`,
  `*italic*` or `_italic_`, `__underline__`, `~~strikethrough~~`,
  `||spoiler||`, `` `code` ``, fenced code blocks and
  `[anchor text](https://example.com)`. Everything else is sent as written, so
  characters like `&`, `<` and `>` are safe and never cause a formatting error,
  and Telegram still auto-links bare URLs. A mark must touch the word it wraps
  (`** x **` stays literal) and does not count inside a word (`snake_case`)
  or a bare address; a run longer than any mark (`________`, `**********`)
  stays as typed. Put a backslash before a mark to keep it literal (`\*`).
- The 1,024 and 4,096 character limits count the text a reader sees, after the
  Markdown is read, not the marks or a link's address.
- Telegram caps a media **caption** at 1,024 characters while a standalone
  message allows 4,096. When a post has media and text longer than 1,024
  characters, the media is sent without a caption and the full text follows as a
  **second message** — nothing is truncated, but the post arrives as two
  messages. Keep text at or under 1,024 to get a single captioned message.
- Photos up to **10 MB** and videos, GIFs and other files up to **50 MB**, the
  most Telegram accepts from a bot. A larger file fails the post before
  anything is sent, with its size and the limit in the error.
- Up to **10** media items per post. A scheduled post, or one published now,
  with more is refused with `400 VALIDATION_ERROR`; a draft may hold more until
  then.
- The returned post URL is a `t.me` link for public chats and a `t.me/c/` link
  for private supergroups and channels. Basic groups have no public permalink,
  so the URL is empty for them.
- Character limit: 4,096.

---

## Post Type Overrides

When publishing to multiple platforms, you may want different post types per platform. Use `postTypeOverrides`:

```json
{
  "content": "New content!",
  "channels": [
    {"channelId": 1, "platform": "instagram"},
    {"channelId": 2, "platform": "tiktok"}
  ],
  "mediaFiles": [42],
  "postTypeOverrides": {
    "instagram": "reel",
    "tiktok": "video"
  },
  "status": "scheduled",
  "scheduledAt": "2026-04-10T12:00:00Z"
}
```

If no override is set for a platform, BulkPublish selects the default post type based on the attached media.

## Metrics by Platform

Every platform reports a **different subset** of the metric columns, and the
columns that a platform has no API for are stored as `0`. That makes "not
reported" and "measured zero" identical on the wire unless you read the support
fields — so **never present a `0` as a measurement without checking them first.**

`GET /api/posts/{id}/metrics` returns, per platform entry:

- `metricsSupported` — `false` when the platform has no readable per-post statistics API (Tumblr reports only a combined note count that cannot be split).
- `supportedMetrics` — the metric keys that platform can populate. Anything absent is a stored `0`.

`GET /api/analytics/engagement` returns the same information for a date range:

| Field | Meaning |
|---|---|
| `metricSupport` | platform → the metric keys it can report |
| `supportedTotals` | union across the window; a `total*` field whose key is missing here should render as "not available", never `0` |
| `partialTotals` | supported key → platforms in the window that do **not** report it, so the total covers fewer posts than it appears to |
| `conditionalMetrics` | supported but permission-gated (see the Facebook note below) |
| `unmeasuredPlatforms` | platforms present that report nothing at all |
| `metricsDisabledChannels` | channels whose metrics sync is switched off (see X below) |

### Support matrix

| Platform | Reports | Never reports |
|---|---|---|
| X | impressions, likes, comments, shares, saves (bookmarks) | reach, clicks, video views |
| YouTube | impressions, video views, likes, comments | reach, shares, saves, clicks |
| Instagram | impressions, reach, likes, comments, shares, saves | clicks, video views |
| Facebook | likes, comments, shares + impressions, reach, clicks¹ | saves, video views |
| LinkedIn (company pages) | impressions, reach, likes, comments, shares, clicks | saves, video views |
| TikTok | impressions, video views, likes, comments, shares | reach, saves, clicks |
| Threads | impressions, likes, comments, shares | reach, saves, clicks, video views |
| Pinterest | impressions, clicks, saves, likes, comments, video views | reach |
| Bluesky | likes, comments, shares, saves (bookmarks) | impressions, reach, clicks, video views |
| Mastodon | likes, comments, shares | everything else |
| Discord | likes (reaction counts), comments (thread replies) | everything else |
| Snapchat | impressions, reach, likes, comments, shares, clicks, video views | saves |
| Google Business, Telegram, Tumblr, Shopify Blog, Webflow CMS, Dribbble, WordPress, WordPress.com, Ghost, DEV, Blogger, Lemmy, Website | *nothing* | — |
| LinkedIn personal profiles | *nothing* | — |

¹ Facebook's `impressions`, `reach` and `clicks` come from the Page Insights
edge and require the `read_insights` permission. Without it they stay `0` even
though the metric is listed as supported — that is "may not be readable", a
third state distinct from both a dash and a trustworthy figure. These are the
keys reported in `conditionalMetrics`.

`engagementRate` is derived as engagements ÷ impressions, so it exists exactly
where `impressions` does — it is permanently `0` for Bluesky and Mastodon.

**LinkedIn is account-type-gated.** Share statistics are exposed only for
**organization** pages. A personal/profile channel reports nothing, which is why
LinkedIn can appear in both the matrix above and in `unmeasuredPlatforms`
depending on the channel.

### Two other reasons a figure is legitimately 0

- **The snapshot has not run.** All figures come from a stored snapshot — never a
  live read. A post is read every hour in its first day, then every 6 hours to
  day 3, every 12 hours to day 7 and daily to day 30 (or on demand via
  `POST /api/analytics/refresh`). LinkedIn Pages follow the same schedule within
  LinkedIn's daily limit: new posts are read first. A just-published post appears immediately with zeros.
- **Metrics sync is switched off for the channel.** X bills every read, so its
  per-post sync is **opt-in per channel**, and each post is then read 1, 3, 7
  and 14 days after it is published.
  Until it is enabled, every X figure stays `0` and `POST /api/analytics/refresh`
  cannot change that. Affected channels are listed in `metricsDisabledChannels`.

## Character Limits

Each platform enforces its own character limit on the `content` field:

| Platform | Character Limit |
|----------|----------------|
| X / Twitter | 280 (25,000 for an account with a paid X subscription, see [X / Twitter](#x--twitter)) |
| Instagram | 2,200 |
| TikTok | 2,200 |
| YouTube | 5,000 (description) |
| Threads | 500 |
| Bluesky | 300 |
| Facebook | 63,206 |
| LinkedIn | 3,000 |
| Pinterest | 500 |
| Google Business | 1,500 |
| Mastodon | 500, or the limit of the account's own server when it states one (`metadata.mastodonMaxChars` on the channel) |
| Tumblr | 32,768 |
| Discord | 2,000 |
| Telegram | 4,096 (1,024 when the text rides as a media caption) |
| Snapchat | 160 (used only as the Spotlight description / Saved Story title fallback — plain stories send no text) |
| Shopify Blog, Webflow CMS, WordPress, WordPress.com, Ghost, DEV, Blogger, Website | 100,000 |
| Dribbble | 5,000 |
| Lemmy | 10,000 |

BulkPublish validates content length per platform before creating the post and returns an error if any platform's limit is exceeded.

The error message names the network and the limit, for example `X: content exceeds 280 character limit (300)`. The wording of these sentences can change, so branch on the `VALIDATION_ERROR` code and show the message to the person, without matching on its text.

## Media Checks

A post is refused with `400 VALIDATION_ERROR`, and a sentence saying what to change, when an attached file's measurements break a rule the network enforces. The checks run when a post is created, updated or published:

| Network | Rule |
|---|---|
| Instagram `feed_photo` | The photo must be between 9:16 (tall) and 1.91:1 (wide) |
| Instagram `carousel` | The first photo must be no taller than 9:16 |
| TikTok video | 23 to 60 frames per second |
| Video length | Checked per post type where the network states one, for example a Facebook Reel 3 to 90 seconds and a LinkedIn video 3 seconds to 30 minutes |

Instagram Stories are not checked for shape. A file that has not been measured yet passes, and the same rules are checked again when the post is due. An example message: `LinkedIn: the video must be 3 seconds to 30 minutes long (this one is 2 seconds)`.

### Link tracking and the limit

When link tracking is on — the organization setting, or `linkTrackingOverride` on the post — links are rewritten to `bulkpubli.sh` short URLs **at publish time**, per channel. Two accounts on the same platform get distinct codes, so their clicks are counted separately.

A short URL is 28 characters, which can be **longer** than the link it replaces. Because validation runs on the rewritten text, shortening is skipped for any channel where the rewrite would push the post past that platform's limit: a post composed at 295/300 for Bluesky publishes with its original links rather than failing at 308. The post still goes out — only the tracking is dropped for that channel, and no short link is minted for it, so `linkClicks` stays 0 there.

The tight limits above are where this bites: X (280 on a standard account), Bluesky (300), Threads / Pinterest / Mastodon (500), and to a lesser degree Google Business (1,500) and Discord (2,000). It never applies on Facebook, LinkedIn, Tumblr or Telegram.

### Links in post options

Some links live in `platformSpecific` rather than the caption, and link tracking covers them too:

| Field | With link tracking on |
|---|---|
| Snapchat `link` (Story and Spotlight) | Sent as a short link, so swipes on the sticker are counted. If Snapchat refuses the short link, the post is published with the link as written. |
| Tumblr `link` | Never shortened, because Tumblr builds the link card from this address. |
| Pinterest `link` | Never shortened, because Pinterest may block links that redirect. |
| Google Business `ctaUrl`, `redeemOnlineUrl` | Never shortened. |

All of them get the workspace's automatic UTM tags when those are on, exactly like caption links. The value you stored is never changed, so a retry or an edit always starts from the link you wrote.
