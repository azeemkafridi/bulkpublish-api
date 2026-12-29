// ============================================================
// BulkPublish SDK — TypeScript Type Definitions
// ============================================================

// ---------- Enums ----------

/**
 * Supported platforms. `shopify` (Shopify Blog) and `webflow` (Webflow CMS) are article
 * destinations on a site linked to the organization; `platforms.list()` includes each one
 * once the organization can connect it. `dribbble` (design shots) is opening the same way, and
 * so are `wordpress` (a self-hosted WordPress site), `wpcom` (WordPress.com), `ghost`, `devto`
 * (DEV) and `blogger`, article destinations on an account of their own, and `lemmy` (posts to
 * a Lemmy community). `website` is a block of posts on the customer's own site.
 */
export type Platform =
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'tiktok'
  | 'youtube'
  | 'threads'
  | 'bluesky'
  | 'pinterest'
  | 'gmb'
  | 'linkedin'
  | 'mastodon'
  | 'discord'
  | 'telegram'
  | 'tumblr'
  | 'snapchat'
  | 'shopify'
  | 'webflow'
  | 'dribbble'
  | 'wordpress'
  | 'wpcom'
  | 'ghost'
  | 'devto'
  | 'blogger'
  | 'lemmy'
  | 'website';

/**
 * Availability of a platform, controlled server-side.
 *
 * - `on` — fully available.
 * - `connect_off` — new channels cannot be connected, but channels already
 *   connected keep publishing (used while a platform app review is pending).
 * - `off` — kill switch: posts targeting the platform are **held**, not failed,
 *   and publish automatically once it is re-enabled.
 */
export type PlatformState = 'on' | 'connect_off' | 'off';

/** Why a platform is in its current state. */
export type PlatformStateReason =
  | 'enabled'
  | 'flag_connect_off'
  | 'flag_off'
  /** The server has no OAuth app credentials for this platform yet. */
  | 'unconfigured';

/**
 * Availability of one social platform. Disabled platforms are always included in
 * responses with `enabled: false` — never omitted — so clients can distinguish
 * "switched off right now" from "not supported".
 */
export interface PlatformAvailability {
  platform: Platform;
  displayName: string;
  /** Brand colour hex, for UI rendering. */
  color: string | null;
  /** Convenience flag; equivalent to `state === 'on'`. */
  enabled: boolean;
  state: PlatformState;
  reason: PlatformStateReason;
  /** Whether a NEW channel can be connected right now. */
  canConnect: boolean;
  /** Whether already-connected channels can publish right now. */
  canPublish: boolean;
  /** User-facing explanation. `null` when the platform is fully enabled. */
  message: string | null;
  /** Server env var controlling this platform. Only returned to org owners/admins. */
  envVar?: string;
  /**
   * Sub-platforms gated independently of their parent, keyed by the channel
   * `accountType` they cover. Present only for platforms that have one — today
   * `linkedin.organization` (company pages), which run on a separate LinkedIn
   * app reviewed separately from personal profiles, so pages can be paused
   * while personal-profile posting stays live; and `website.google_sites`,
   * `website.weebly`, `website.jimdo` and `website.strikingly`, one per site builder.
   *
   * A variant is never more permissive than its parent: a platform in state
   * `off` means every variant is off too. When a variant blocks a write, the
   * 403 `PLATFORM_DISABLED` error carries an `accountType` naming it.
   */
  variants?: Record<string, PlatformVariantAvailability>;
}

/** Availability of one sub-platform variant (e.g. LinkedIn company pages). */
export interface PlatformVariantAvailability {
  /** User-facing name, e.g. "LinkedIn Company Pages". */
  label: string;
  /** Convenience flag; equivalent to `state === 'on'`. */
  enabled: boolean;
  state: PlatformState;
  reason: PlatformStateReason;
  /** Whether a NEW channel of this account type can be connected right now. */
  canConnect: boolean;
  /** Whether already-connected channels of this account type can publish right now. */
  canPublish: boolean;
  /** User-facing explanation. `null` when the variant is fully enabled. */
  message: string | null;
  /** Server env var controlling this variant. Only returned to org owners/admins. */
  envVar?: string;
}

/** Response from listing platforms. */
export interface ListPlatformsResponse {
  platforms: PlatformAvailability[];
}

/** Supported post formats. */
export type PostFormat = 'post' | 'video' | 'reel' | 'story' | 'carousel' | 'thread';

/** Possible post statuses. */
export type PostStatus =
  | 'draft'
  | 'scheduled'
  | 'publishing'
  | 'published'
  /** All platform entries are published or still processing asynchronously (e.g. TikTok/Instagram video). */
  | 'processing'
  | 'failed'
  | 'partial';

/**
 * Team approval state of a post, orthogonal to {@link PostStatus}.
 * 'pending' and 'rejected' posts do not publish, even when scheduled and
 * overdue; approving releases them. An overdue post publishes
 * immediately on approval if its time passed less than 15 minutes ago;
 * later than that it publishes immediately only when the post has
 * `publishWhenApproved: true` or the approver sends `whenLate: 'publish'`,
 * and is otherwise approved but returned to 'draft' for a new time.
 */
export type PostApprovalStatus = 'none' | 'pending' | 'approved' | 'rejected';

/** Possible per-platform statuses on a post. */
export type PlatformStatus =
  | 'pending'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'processing'
  /**
   * Terminal: the publish request may have reached the platform but its
   * response was lost — the post may already be live. Never auto-retried;
   * check the account, then retry with `republish: true` if the post is not
   * live (this can duplicate the post).
   */
  | 'unconfirmed';

/** Token health status for a channel. */
export type TokenStatus = 'valid' | 'expiring_soon' | 'expired';

/** Recurring schedule frequency. */
export type RecurringFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';

/** Notification types. */
export type NotificationType =
  | 'post_published'
  | 'post_failed'
  | 'post_scheduled_reminder'
  | 'token_expiring'
  | 'token_expired'
  | 'daily_digest'
  | 'system';

/** Label type: for posts, media, or Inbox conversations. */
export type LabelType = 'post' | 'media' | 'inbox';

/** Bulk action types for posts. */
export type BulkAction = 'delete' | 'retry' | 'reschedule';

// ---------- Client Options ----------

/** Configuration for the BulkPublish client. */
export interface BulkPublishOptions {
  /** Your API key (starts with `bp_`). */
  apiKey: string;
  /** Override the base URL (default: `https://app.bulkpublish.com`). */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 30000). */
  timeout?: number;
  /**
   * Partners only: act in one of your customer workspaces instead of your own.
   * Either the workspace id (`456`) or `ext:` followed by your own id for the
   * customer (`'ext:salon-42'`). Sent as the `BulkPublish-Workspace` header on
   * every request except the partner routes (`bp.partner.*`), which always act
   * on your partner workspace. A workspace that is not one of your customers,
   * or a partnership that is not active, answers 403 `WORKSPACE_NOT_ACCESSIBLE`.
   * See also `BulkPublish.forWorkspace()`.
   */
  workspace?: string | number;
}

// ---------- Pagination ----------

/** Standard pagination parameters accepted by list endpoints. */
export interface PaginationParams {
  /** Page number (1-based). Default: 1. */
  page?: number;
  /** Items per page. Default: 20. */
  limit?: number;
}

/** Pagination metadata returned by list endpoints. */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ---------- API Error ----------

/** Structured error returned by the API. */
export interface ApiError {
  message: string;
  code?: string;
  hint?: string;
}

// ---------- Media ----------

/** A media file reference as returned by the API. */
export interface MediaFile {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  isOriginalDeleted?: boolean;
  originalUrl: string;
  /** 160x160 square crop (webp). For videos, from an extracted poster frame. Always null for documents (PDF, Word, PowerPoint). */
  thumbnailUrl: string | null;
  /** 400px-wide derivative (webp) for grids. For videos, from the poster frame. */
  previewUrl?: string | null;
  /**
   * 1200px-wide derivative (webp) for lightboxes and large preview panes. For
   * videos, generated from the poster frame. Null on media uploaded before this
   * derivative existed, until the backfill runs.
   */
  largeUrl?: string | null;
  createdAt: string;
  labels?: MediaLabel[];
}

/** A label attached to a media file. */
export interface MediaLabel {
  id: number;
  name: string;
  color: string;
}

/** Parameters for listing media files. */
export interface ListMediaParams extends PaginationParams {
  /** Search by file name. */
  search?: string;
  /** Comma-separated label IDs to filter by. */
  labelIds?: string;
  /** Filter by media kind: `image`, `video` or `document` (PDF, Word and PowerPoint files). Omit for all files. */
  type?: 'image' | 'video' | 'document';
}

/** Response from listing media files. */
export interface ListMediaResponse {
  files: MediaFile[];
  page: number;
  limit: number;
  /** Files matching the filters across ALL pages (the page itself holds at most `limit`). */
  total: number;
}

/** Response from uploading a media file. */
export interface UploadMediaResponse {
  file: MediaFile;
}

/** Response from getting a single media file. */
export interface GetMediaResponse {
  file: MediaFile;
}

// ---------- Channels ----------

/**
 * A feature a channel cannot use until it is reconnected, as listed in
 * `Channel.metadata.missingPermissions`.
 */
export type MissingPermissionFeature = 'comments' | 'insights' | 'messages' | 'mentions';

/** A connected social media channel/account. */
export interface Channel {
  id: number;
  platform: Platform;
  accountName: string;
  accountId: string;
  /**
   * The kind of account, for example `organization` for a LinkedIn company page. On a `website`
   * channel, the site builder: `google_sites`, `weebly`, `jimdo` (Jimdo Creator), `strikingly`, or
   * `website` for any other site.
   */
  accountType: string | null;
  profileImage: string | null;
  isActive: boolean | null;
  /**
   * `true` once a live request has proved the stored access token dead.
   * Publishing fails until the account is reconnected; clears on reconnect.
   */
  needsReconnect: boolean;
  /**
   * Whether the access token renews on its own. `false` means it has a fixed
   * lifetime and the account must be reconnected when `tokenStatus` reaches
   * `expired`.
   */
  autoRenews: boolean;
  tokenStatus: TokenStatus;
  tokenExpiresAt: string | null;
  /**
   * Platform-specific details. On an X channel, `xSubscription` is the
   * account's X subscription as X reported it when the account was last
   * connected (`Basic`, `Premium`, `PremiumPlus` or `None`; absent on a channel
   * connected before it was read). `Basic`, `Premium` and `PremiumPlus`
   * accounts may post up to 25,000 characters, every other X account 280, and
   * a post to several X accounts is held to the smallest limit.
   * `xSubscriptionCheckedAt` is when it was read; reconnect to read it again.
   * On an Instagram channel, `connectionMethod` is `facebook` when the account
   * was connected through Facebook, which is the only way to add music to a
   * Reel (`platformSpecific.instagram.audio`).
   * On a Mastodon channel, `mastodonMaxChars` is the longest post the
   * account's server takes, read when the account is connected and present
   * when the server states it; without it the limit is 500. Reconnect a
   * channel connected earlier to read it. A post to several Mastodon accounts
   * is held to the smallest of their limits.
   * On any channel, `missingPermissions` (when present) lists the features the
   * account cannot use until it is reconnected, keyed by feature (`comments`,
   * `insights` for analytics, `messages` or `mentions`), each value the ISO
   * 8601 time a request first showed that permission was not granted.
   * Everything else keeps working. Reconnecting and approving every
   * permission clears it; a feature also drops off once a later request for
   * it succeeds.
   */
  metadata:
    | (Record<string, unknown> & {
        xSubscription?: string;
        xSubscriptionCheckedAt?: string;
        connectionMethod?: string;
        mastodonMaxChars?: number;
        missingPermissions?: Partial<Record<MissingPermissionFeature, string>>;
      })
    | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Whether this channel can publish right now. `false` means it is disabled
   * server-side — the channel itself is healthy, but its scheduled posts are
   * being held until it is re-enabled.
   *
   * Resolved for THIS channel: the platform flag narrowed by any variant
   * matching its `accountType`. LinkedIn company pages
   * (`accountType: 'organization'`) are gated separately from personal
   * profiles, so two LinkedIn channels in one response can differ here.
   */
  platformAvailable?: boolean;
  /** Current availability of this channel, variant included (see `platformAvailable`). */
  platformState?: PlatformState;
  /** User-facing explanation when the platform is not fully available. */
  platformMessage?: string | null;
}

/** Response from listing channels. */
export interface ListChannelsResponse {
  channels: Channel[];
  /**
   * What the CALLING member may do in this organization, resolved from their
   * team role. Returned alongside the list so a client does not have to
   * re-derive permissions from a role string.
   */
  capabilities: MemberCapabilities;
}

/** Permissions of the member whose key made the request. */
export interface MemberCapabilities {
  canCreatePosts: boolean;
  canPublishPosts: boolean;
  canApprovePosts: boolean;
}

/** Parameters for listing channels. */
export interface ListChannelsParams {
  /**
   * Set to `false` to include inactive (disconnected) channels as well: every
   * active channel plus at most 100 inactive ones, most recently updated first.
   * Default: true (active only, all of them).
   */
  active?: boolean;
}

/** Response from getting a single channel. */
export interface GetChannelResponse {
  channel: Channel;
}

/** Response from a channel health check. */
export interface ChannelHealthResponse {
  healthy: boolean;
  tokenStatus: TokenStatus | 'error';
  message?: string;
}

/** Response from deleting a channel. */
/** Body for `channels.update()`. Send at least one field; the ones left out are not changed. */
export interface UpdateChannelParams {
  /** X only. Turn on analytics sync and post likers for this channel (X bills per read; synced at most once every 7 days). Does not read replies. */
  metricsSyncEnabled?: boolean;
  /** X only. Turn on direct messages and replies to this channel's posts, together. A value set before 2026-10-06 is not carried over. */
  inboxSyncEnabled?: boolean;
  /**
   * Blogger only: the blog a post goes to when it names none, such as one from an RSS feed. An `id` from
   * `channels.options()`, or `null` to clear it. On any other platform it is rejected with 400.
   */
  defaultBlogId?: string | null;
}

export interface UpdateChannelResponse {
  success: boolean;
}

export interface DeleteChannelResponse {
  success: boolean;
  deletedId: number;
}

/**
 * Query for `channels.options()`. Each field applies to one platform and is
 * ignored by the others.
 */
export interface ChannelOptionsParams {
  /**
   * Search term. Threads: place search for `platformSpecific.threads.locationId`.
   * Instagram: track search for `platformSpecific.instagram.audio` (empty or
   * omitted lists trending tracks).
   */
  q?: string;
  /**
   * Pinterest only: numeric board ID. Returns that board's sections instead of
   * the boards. Anything non-numeric returns 400 `Invalid board ID`.
   */
  boardId?: string;
  /**
   * Instagram only: `music` (default) or `original_sound`. Any other value is
   * read as `music`.
   */
  audioType?: 'music' | 'original_sound';
  /**
   * Instagram only: `1` (or `true`) only reports whether the account can add
   * music, answering `{ type: 'audio', items: [] }` or the `unavailable`
   * answer, without running a search.
   */
  probe?: 1 | '1' | true;
  /**
   * WordPress and WordPress.com only: what to list. `types`: what the site
   * publishes. `terms`: one taxonomy's terms (needs `taxonomy`). `parents`:
   * the entries a nesting type can go under. Omitted: the site's categories.
   */
  type?: 'types' | 'terms' | 'parents';
  /**
   * WordPress and WordPress.com, required with `type: 'terms'`: the taxonomy's
   * slug, for example `category`, `post_tag` or `genre`. An invalid or missing
   * slug returns 400 `Invalid taxonomy`.
   */
  taxonomy?: string;
  /**
   * WordPress and WordPress.com, with `type: 'parents'`: the slug of a type
   * whose entries nest. Default `page`.
   */
  postType?: string;
}

/**
 * One option returned by `channels.options()`. Most platforms send `id` and
 * `name`; Instagram music (`type: 'audio'`) sends `title`, and may send
 * `artist`, `coverUrl`, `durationMs` and `previewUrl` (a short listening
 * link) instead of `name`. Threads places may carry `address`.
 *
 * On WordPress and WordPress.com an `id` is a number. Pass `type` to
 * `channels.options()` to get items typed that way.
 */
export interface ChannelOptionItem {
  id: string;
  name?: string;
  address?: string;
  title?: string;
  artist?: string;
  coverUrl?: string;
  durationMs?: number;
  previewUrl?: string;
  [key: string]: unknown;
}

/** Something a WordPress or WordPress.com site publishes, from `channels.options(id, { type: 'types' })`. */
export interface WordPressTypeOption {
  /** What `postType` takes. */
  slug: string;
  name: string;
  /** Entries can sit under one another (`parentId`). */
  hierarchical: boolean;
  /** The type takes a featured image. */
  thumbnail: boolean;
  /** What entries can be filed under. */
  taxonomies: Array<{ slug: string; name: string; hierarchical: boolean }>;
}

/** A term (category, tag, …) or a possible parent entry on a WordPress or WordPress.com site. */
export interface WordPressEntryOption {
  id: number;
  name: string;
  /** The id of the entry above this one, when there is one. */
  parent?: number;
}

/** Response from `channels.options(id, { type: 'types' })` on a WordPress or WordPress.com channel. */
export interface WordPressTypesResponse {
  type: 'types';
  items: WordPressTypeOption[];
}

/** Response from `channels.options(id, { type: 'terms' | 'parents' })` on a WordPress or WordPress.com channel. */
export interface WordPressEntriesResponse {
  type: 'terms' | 'parents';
  items: WordPressEntryOption[];
}

/** Response from `GET /api/channels/{id}/options`. */
export interface ChannelOptionsResponse {
  /**
   * What `items` holds: `boards` / `sections` (Pinterest), `playlists`
   * (YouTube), `blogs` (Tumblr and Blogger), `channels` (Discord), `locations`
   * (Threads), `creator_info` (TikTok, see `info`), `audio` (Instagram music),
   * `types` / `terms` / `parents` / `categories` (WordPress and WordPress.com),
   * or `null` for a platform without options.
   */
  type:
    | 'boards'
    | 'sections'
    | 'playlists'
    | 'blogs'
    | 'channels'
    | 'locations'
    | 'creator_info'
    | 'audio'
    | 'types'
    | 'terms'
    | 'parents'
    | 'categories'
    | null;
  /** Absent when `type` is `creator_info`. */
  items?: ChannelOptionItem[];
  /** Blogger only: the default blog set for this account, when it still has it. */
  defaultId?: string;
  /** TikTok only (`type: 'creator_info'`): the creator's settings and limits. */
  info?: Record<string, unknown>;
  /**
   * Threads: `true` until the account has granted location tagging.
   * Instagram: `'facebook_required'` when the account is not connected
   * through Facebook (reconnect it with Facebook to add music), or
   * `'disabled'` when music is not available for this workspace right now.
   */
  unavailable?: boolean | 'facebook_required' | 'disabled';
}

/** Parameters for `channels.mentions()`. */
export interface MentionSearchParams {
  /** Search query, up to 100 characters. Under 2 characters returns an empty list without a lookup. */
  q: string;
}

/** One account from `channels.mentions()`. */
export interface MentionUser {
  id: string;
  /**
   * What to insert into the post text: `@username` on X, Bluesky and
   * Instagram; `@username` or `@username@domain` on Mastodon; a ready-made
   * token on LinkedIn (`@[Name](urn:li:organization:ID)`) and Facebook
   * (`@[Name](facebook:page:ID)`).
   */
  handle: string;
  name: string;
  profileImage?: string | null;
  /**
   * LinkedIn and Facebook only: the Page's URL slug or Facebook username (or
   * the Page ID when that was the query), i.e. the value the search matched on.
   */
  vanityName?: string | null;
}

/** Response from `GET /api/channels/{id}/mentions`. */
export interface MentionSearchResponse {
  users: MentionUser[];
  /**
   * A sentence to show the user: present when nothing could be searched (a
   * LinkedIn personal channel without a connected Page, an Instagram account
   * connected with Instagram sign-in) or when a Facebook or Instagram lookup
   * found nothing.
   */
  notice?: string;
}

// ---------- Posts ----------

/** A channel target for a post. */
export interface PostChannelEntry {
  channelId: number;
  platform: Platform;
}

/** A thread part for multi-part thread posts. */
export interface ThreadPart {
  content: string;
  mediaFileIds?: number[];
  /**
   * Optional poll on this part: 2 to 4 options of 1 to 25 characters, and
   * durationMinutes from 5 to 10080 (default 1440). X and Threads post it on
   * that part, replies included; Mastodon only on the first part; Bluesky has
   * no polls. A part with a poll cannot have mediaFileIds and needs text (its
   * question).
   */
  poll?: ThreadPartPoll | null;
}

export interface ThreadPartPoll {
  options: string[];
  durationMinutes?: number;
}

/** A per-platform record of a published post. */
export interface PostPlatform {
  id: number;
  postId: number;
  channelId: number;
  platform: Platform;
  status: PlatformStatus;
  platformPostId: string | null;
  platformUrl: string | null;
  threadPostIds: ThreadPostRecord[] | null;
  errorMessage: string | null;
  retryCount: number | null;
  maxRetries: number | null;
  publishedAt: string | null;
  createdAt: string;
}

/** A record of a single post within a thread. */
export interface ThreadPostRecord {
  sequence: number;
  postId: string;
  url: string;
  parentId?: string;
}

/** Repeat/recurring schedule configuration when creating a post. */
export interface RepeatScheduleConfig {
  frequency: RecurringFrequency;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  timeOfDay?: string;
  timezone?: string;
}

/** A label attached to a post. */
export interface Label {
  id: number;
  userId: string;
  organizationId: number;
  name: string;
  color: string;
  type: string;
  createdAt: string;
}

/** Inline metrics summary for a post in list view. */
export interface PostMetricsSummary {
  impressions: number;
  likes: number;
  comments: number;
  shares: number;
}

/** Recurring schedule info embedded in a post. */
export interface PostRecurringSchedule {
  id?: number;
  name?: string;
  frequency: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string | null;
  nextRunAt: string | null;
  isActive: boolean | null;
  channelIds?: number[];
  mediaFileIds?: number[];
  contentTemplate?: string;
  postTypeOverrides?: Record<string, string>;
  platformSpecific?: Record<string, Record<string, unknown>>;
}

/**
 * `platformSpecific` as sent on create and update: options keyed by platform,
 * plus the post's first comment.
 *
 * `_firstComment` at the top level is posted as a comment right after the post
 * publishes, on every network it goes to. A `_firstComment` inside a platform's
 * key gives that network its own: it wins over the top-level text, and an empty
 * or blank string means no first comment there. Set per platform; one inside a
 * channel-id key is refused.
 *
 * @example { _firstComment: 'Link in bio', linkedin: { _firstComment: 'Read the article: https://example.com/a' } }
 */
export type PlatformSpecificInput = {
  _firstComment?: string;
  /** Each platform's options: an object, as before. */
  [platform: string]: Record<string, unknown> | string | undefined;
} & {
  // Named so reading a platform's options back stays an object, not
  // `string | object`: params.platformSpecific.youtube?.title compiles.
  [P in Platform]?: Record<string, unknown>;
};

/** A post as returned by the API. */
export interface Post {
  id: number;
  userId: string;
  organizationId: number;
  content: string;
  platformContent: Record<string, string>;
  mediaFiles: MediaFile[] | number[];
  /**
   * Which of `mediaFiles` each platform publishes, keyed by platform (media
   * file ids, in that platform's order). A platform that is not listed
   * publishes all of `mediaFiles`; an empty list publishes it without media.
   * Absent or null when the post has no per-platform choice.
   */
  platformMediaFileIds?: Record<string, number[]> | null;
  status: PostStatus | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  timezone: string | null;
  postFormat: string | null;
  postTypeOverrides: Record<string, string>;
  platformSpecific: Record<string, Record<string, unknown>>;
  threadParts: ThreadPart[] | null;
  /**
   * Media referenced by `threadParts[].mediaFileIds`, resolved to full objects
   * and de-duplicated across parts.
   *
   * Distinct from `mediaFiles`, which is the media on the post itself. A thread
   * post can carry both, so a client that reads only `mediaFiles` renders a
   * thread without its images.
   */
  threadMediaFiles: MediaFile[];
  platformThreadParts: Record<string, ThreadPart[]>;
  recurringScheduleId: number | null;
  deleteMediaAfterPublish: boolean | null;
  autoPlugEnabled: boolean | null;
  autoPlugText: string | null;
  autoPlugThreshold: number | null;
  autoPlugFired: boolean | null;
  autoRepostEnabled: boolean | null;
  autoRepostThreshold: number | null;
  autoRepostFired: boolean | null;
  /**
   * Per-post override for link tracking (bulkpubli.sh). `true` forces links in
   * this post to be shortened and their clicks counted, `false` forces them to
   * publish as written, and `null` (the default) inherits the organization's
   * Link Tracking setting.
   */
  linkTrackingOverride: boolean | null;
  /**
   * Team approval state, orthogonal to status. 'pending' and 'rejected' posts
   * do not publish, even when scheduled and overdue. Members whose
   * role lacks post:publish (contributors) always get 'pending' when
   * scheduling; others can opt in with `requestApproval`. Default: 'none'.
   */
  approvalStatus: PostApprovalStatus;
  /** User ID of the approver (set when approvalStatus is 'approved'). */
  approvedBy: string | null;
  approvedAt: string | null;
  /** Reviewer's reason when approvalStatus is 'rejected'. */
  rejectionReason: string | null;
  /**
   * True when the author asked for the post to go out as soon as it is
   * approved, even if that is after its scheduled time. Only ever true while
   * approvalStatus is 'pending': approving or rejecting clears it, and a post
   * entering review again starts from false. Decides what
   * `posts.approve()` does when it arrives more than 15 minutes late and no
   * `whenLate` is sent.
   */
  publishWhenApproved: boolean;
  createdAt: string;
  updatedAt: string;
  postPlatforms: PostPlatform[];
  labels: Label[];
  recurringSchedule?: PostRecurringSchedule | null;
  metrics?: PostMetricsSummary | null;
  /** The member who wrote the post; null when that account no longer exists. */
  author: TeamActor | null;
  /** The member who approved it; null unless approvalStatus is 'approved'. */
  approver: TeamActor | null;
  /** The member expected to act on it next, or null when nobody is. */
  assignee: TeamActor | null;
  assignedUserId: string | null;
  assignedAt: string | null;
  /** The reviewer who rejected it, alongside rejectionReason. */
  rejectedBy: string | null;
}

/** A teammate, as posts and other records identify one. */
export interface TeamActor {
  id: string;
  name: string;
  image: string | null;
}

/** Parameters for listing posts. */
export interface ListPostsParams extends PaginationParams {
  /** Filter by post status. */
  status?: PostStatus;
  /**
   * Filter by assignee: a user id, `'me'` for the caller, or `'unassigned'`.
   * Orthogonal to `status` — a post can be scheduled AND assigned.
   */
  assignedTo?: string;
  /** Filter by channel ID. */
  channelId?: string;
  /** Filter by a single label ID. */
  labelId?: string;
  /** Comma-separated label IDs for multi-label filtering. */
  labelIds?: string;
  /** How to combine multiple labels: 'or' (any) or 'and' (all). Default: 'or'. */
  labelMode?: 'or' | 'and';
  /** Filter posts created on or after this date (ISO 8601). */
  from?: string;
  /** Filter posts created on or before this date (ISO 8601). */
  to?: string;
  /** Filter posts scheduled on or after this date (ISO 8601). */
  scheduledFrom?: string;
  /** Filter posts scheduled on or before this date (ISO 8601). */
  scheduledTo?: string;
  /** Search post content. */
  search?: string;
  /** Set to 'true' to only return recurring posts. */
  recurring?: string;
  /** Filter by team approval state (e.g. 'pending' for the approval queue). */
  approvalStatus?: PostApprovalStatus;
  /**
   * Direction of the timeline sort — posts are ordered by the timestamp that
   * matters for each one (published, else due, else created).
   *
   * `'desc'` (the default) is most-recent-first. Use `'asc'` when you want what
   * is coming next: with a limit, `'desc'` returns the posts scheduled
   * FURTHEST out, not the soonest.
   */
  order?: 'asc' | 'desc';
}

/** Response from listing posts. */
export interface ListPostsResponse {
  posts: Post[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Parameters for creating a new post. */
export interface CreatePostParams {
  /**
   * The post text content.
   *
   * LinkedIn mentions: `@[Display Name](urn:li:organization:ID)` (Page) or `@[Display Name](urn:li:person:ID)`
   * publish as real mentions on LinkedIn and as plain `@Display Name` everywhere else.
   * `GET /api/channels/{id}/mentions?q=<vanity-name>` on a LinkedIn channel returns ready-made Page tokens.
   *
   * Facebook Page mentions: `@[Display Name](facebook:page:PAGE_ID)` publishes as a real mention on Facebook
   * (in the post text and in a first comment) and as plain `@Display Name` everywhere else.
   * `GET /api/channels/{id}/mentions?q=<page-username>` on a Facebook channel returns ready-made tokens.
   * Instagram needs no token: a plain `@username` becomes a mention by itself.
   * Every token counts as `@Display Name` toward character limits.
   */
  content?: string;
  /** Array of media file IDs to attach. */
  mediaFiles?: number[];
  /** Post status: 'draft' or 'scheduled'. */
  status?: 'draft' | 'scheduled';
  /** ISO 8601 datetime for scheduled publishing. Required when status is 'scheduled'. */
  scheduledAt?: string;
  /** IANA timezone string (e.g. 'America/New_York'). Default: 'UTC'. */
  timezone?: string;
  /** Target channels. At least one is required. */
  channels: PostChannelEntry[];
  /** Array of label IDs to attach. */
  labels?: number[];
  /** Post format. Default: 'post'. */
  postFormat?: PostFormat;
  /**
   * Per-platform post type overrides.
   *
   * Valid types per platform:
   * - facebook: `post`, `reel`, `story`
   * - instagram: `feed_photo`, `feed_video`, `reel`, `story`, `carousel`
   * - x: `tweet`, `video`, `thread`, `repost`
   * - youtube: `video`, `short` (video file required)
   * - tiktok: `video`, `photo_slideshow`
   * - linkedin: `post`, `multi_image`, `pdf_carousel`, `article`, `document` (one PDF, Word or PowerPoint file, from
   *   `platformSpecific.linkedin.documentTitle`), `poll` (from `platformSpecific.linkedin.poll`; needs text, no media),
   *   `reshare` (from `platformSpecific.linkedin.reshareId`; text optional, no media)
   * - pinterest: `pin`, `video_pin`, `carousel`
   * - threads: `text`, `image`, `video`, `carousel`, `repost`, `thread` (publishes `platformThreadParts.threads` as its own thread)
   * - bluesky: `post`
   * - mastodon: `post`, `repost`
   * - gmb: `standard`, `event`, `offer`
   * - snapchat: `story` (default), `saved_story`, `spotlight` (video only)
   * - shopify, webflow: `article`
   * - dribbble: `shot` (`post` is not accepted)
   * - wordpress, wpcom, ghost, devto, blogger: `article`
   * - lemmy: `post`
   * - website: `article`
   *
   * Video length is checked per type when the post is scheduled or published; a video outside the range is
   * rejected with a 400 `VALIDATION_ERROR`: instagram `reel`/`feed_video` 3s–15min, `story` 3–60s; facebook
   * `reel` 3–90s, `story` 3–60s; threads `video`/`carousel` up to 5min; linkedin 3s–30min; pinterest
   * `video_pin` at least 4s; snapchat `story` 5–60s, `spotlight` 6–60s (`saved_story` is not checked).
   *
   * Two more checks on the attached files, refused the same way with a sentence saying what to change:
   * an instagram `feed_photo` must be between 9:16 (tall) and 1.91:1 (wide), and the first photo of an
   * instagram `carousel` no taller than 9:16 (`story` is not checked); a tiktok video must have 23 to 60
   * frames per second. A file that has not been measured yet passes, and the rules are checked again when
   * the post is due.
   *
   * @example { instagram: 'reel', facebook: 'story' }
   */
  postTypeOverrides?: Record<string, string>;
  /**
   * Per-platform specific settings.
   *
   * Required fields by platform:
   * - **youtube**: `{ title }` (required, 1-100 chars). Optional: `privacyStatus`, `categoryId`, `tags`, `playlistId`, `thumbnailUrl`, `madeForKids`.
   *   Also (post types `video` and `short`, sent to YouTube only when set): `containsSyntheticMedia` (boolean, discloses realistic
   *   altered or synthetic content), `notifySubscribers` (only an explicit `false` changes anything), `license` (`'youtube'|'creativeCommon'`),
   *   `embeddable`, `publicStatsViewable` (booleans; `false` restricts), `defaultLanguage` (title/description language) and
   *   `defaultAudioLanguage` (language codes such as `'en'`, `'pt-BR'`), `recordingDate` (`YYYY-MM-DD` or an ISO 8601 date-time)
   * - **pinterest**: `{ title }` (required, 1-100 chars). Optional: `boardId` (or falls back to channel default), `description`, `link`, `dominantColor` (hex e.g. #FF5733), `coverImageUrl` (video pins; when omitted the server falls back to an attached image, then the video's auto-extracted poster frame),
   *   `boardSectionId` (numeric section of the chosen board, for `pin`, `video_pin` and `carousel`; list sections with
   *   `GET /api/channels/{id}/options?boardId=<boardId>`; ignored when no board was chosen), `coverKeyFrameTime` (`video_pin` only: whole seconds, 0 or more, used as the cover frame; `coverImageUrl` wins when both are sent),
   *   `isAiGenerated` (boolean: shows Pinterest's "AI modified" label on a `pin`, `video_pin` or `carousel`; only `true` is sent, and Pinterest may still label a pin on its own)
   * - **instagram**: Optional: `collaborators`, `shareToStory`, `trialReel`, `graduationStrategy`
   *   (`'manual'|'auto'`), `thumbnailTimestamp`, `coverUrl`, `userTags`, `shareToFeed`, `locationId`, `isAiGenerated`, `isPaidPartnership`, `audio`. `collaborators` is a comma-separated
   *   list of usernames (no leading @) tagged as co-authors; it applies to post types
   *   `feed_photo`, `feed_video`, `reel` and `carousel` — on a carousel the co-authors go on the
   *   carousel itself, not on its individual items — and is ignored on `story`, which has no
   *   co-author concept. `thumbnailTimestamp` and `coverUrl` both set the still shown
   *   before a video or Reel plays (post types `feed_video` and `reel`); `coverUrl` wins when both
   *   are sent, because Instagram rejects a request carrying both. `userTags` is an array of
   *   `{ username, x?, y?, mediaIndex? }` (up to 20 per photo or video; `x`/`y` are 0 to 1 from the top left, given together; `mediaIndex`
   *   counts from 0 in attachment order, default 0). On a photo, and each photo of a carousel, a tag needs `x` and `y` or it is left out; on a
   *   Reel or video post people are tagged by username only. Carousel videos and Stories carry no tags. `shareToFeed` (Reels only): `false`
   *   shows the Reel only in the Reels tab, `true` also in the main feed; omitted keeps Instagram's default. `locationId` (digits) is the numeric
   *   ID of a Facebook Page that has a location (photos, videos, Reels, carousels; not Stories). `isAiGenerated` (boolean) shows Instagram's
   *   "AI info" label on a feed photo, video, Reel or carousel, not a Story (on a carousel, on the carousel itself); only `true` is sent, and Instagram may still label a post on its own.
   *   `isPaidPartnership` (boolean) shows Instagram's "Paid partnership" label without naming a brand, on a feed photo, video, Reel, Story
   *   or carousel (on a carousel, on the carousel itself). Only accounts connected through Facebook (`metadata.connectionMethod: 'facebook'`)
   *   can show it: for an Instagram sign-in account it is accepted but ignored. Only `true` is sent; a non-boolean is a 400 `VALIDATION_ERROR`.
   *   `audio` adds licensed music to a Reel (post types `reel` and `feed_video`; ignored on others): `{ audioId, audioVolume?, videoVolume?, title?, artist?, coverUrl? }`.
   *   `audioId` is the digits-only `id` of a track from `channels.options(id)` on the Instagram channel (a number is accepted); `audioVolume`
   *   (the music) is a whole number 1 to 100 and `videoVolume` (the video's own sound) 0 to 100, both defaulting to Instagram's 100. An
   *   `audioVolume` of 0 is a 400 `VALIDATION_ERROR`, because Instagram refuses a Reel whose music volume is 0 (to mute the music, leave
   *   `audio` out); a post or repeat schedule saved with 0 before this minimum publishes at 1; `title`, `artist` and
   *   `coverUrl` (https only, anything else dropped) are display only and not sent to Instagram. Absent, `null` or `{}` means no music; a
   *   non-numeric `audioId`, a bad volume, or a non-empty object without `audioId` is a 400 `VALIDATION_ERROR`. Only accounts connected
   *   through Facebook (`metadata.connectionMethod: 'facebook'`) get music: on an account connected with Instagram sign-in the field is
   *   accepted but dropped and the Reel publishes without music. A video with no sound gets a silent sound track added to a copy (the
   *   picture is unchanged) so the music can be applied; if that is not possible the post fails with a message saying so.
   * - **facebook**: Optional: `shareToStory`, `thumbnailUrl`, `textFormatPresetId`, `isAiGenerated`, `disablePreview`. `disablePreview`
   *   (boolean, default `false`; also on **linkedin** and **bluesky**, each set on its own): a post with no photo, video or document shows a
   *   link card for the first link in its text, and `true` stops BulkPublish attaching that card: on LinkedIn and Bluesky the link is then
   *   published as text only, while on Facebook, Facebook may still build a card from a link in the text by itself. No effect on a post
   *   with media. X, Threads, Mastodon and Discord build their own card and offer no way to turn it off. `isAiGenerated` (boolean) shows
   *   Facebook's "AI info" label on a text, link or photo post, a Reel or a video Story (including a video shared to Story); Facebook offers
   *   no label on regular video posts or photo Stories, where it is ignored. On text, link and photo posts it is added a moment after
   *   publishing (Facebook takes it only as an edit of the published post); if Facebook refuses it the post stays published without the
   *   label. Only `true` is sent, and Facebook may still label a post on its own. `textFormatPresetId` (digits, a Facebook background ID) shows a short
   *   text post on a coloured background; used only on a Page feed post with no photo, video or link card and at most 130 characters,
   *   otherwise left out, and dropped (published as plain text) if Facebook refuses it. `thumbnailUrl` is the cover for a video
   *   or Reel; Facebook only accepts one once the video exists, so it is applied after the video
   *   publishes and lands a moment after the post. A cover that cannot be fetched, or that Facebook
   *   rejects, leaves the video published with Facebook's own chosen frame rather than failing the post.
   * - **tiktok**: Optional: `privacyLevel` (PUBLIC_TO_EVERYONE|MUTUAL_FOLLOW_FRIENDS|FOLLOWER_OF_CREATOR|SELF_ONLY; when omitted the post is published as
   *   PUBLIC_TO_EVERYONE, so pass SELF_ONLY to keep it private), `disableDuet`, `disableStitch`, `disableComment`, `isAigc`, `autoAddMusic` (photo posts), `sendToDrafts`, `photoCoverIndex`.
   *   `sendToDrafts: true` sends a `video` or `photo_slideshow` post to the creator's TikTok drafts instead of publishing it:
   *   `privacyLevel` is then not required and the direct-post settings (`privacyLevel`, `disableDuet`, `disableStitch`, `disableComment`, `isAigc`,
   *   brand toggles, `autoAddMusic`, `thumbnailTimestamp`) are ignored; a video draft carries no caption (TikTok may show its own default description on it until the creator replaces it), a photo draft does. Once delivered the
   *   destination is `published` with no `platformUrl`; if the creator posts it within about a week, `platformPostId` becomes the video id,
   *   `platformUrl` is filled in and analytics are collected. `photoCoverIndex` (whole number 0 to 34, default 0)
   *   picks the cover image of a `photo_slideshow` (past the last image falls back to the first).
   * - **x**: Optional: `replySettings` (single post and first post of a thread), `repostId` (with post type `repost`: status URL or ID to repost),
   *   `poll` (`{ options: 2-4 strings of 1-25 chars, durationMinutes: 5-10080 }`; not with media or `quoteId`), `quoteId` (numeric ID or x.com
   *   status URL; not with `poll`), `communityId` (numeric ID or `https://x.com/i/communities/<id>`; the account must be a member),
   *   `shareWithFollowers` (boolean, default `false`; with `communityId`), `isAiGenerated` (boolean: discloses to X that the post contains AI-generated
   *   media; sent on a single post, the first post of a thread and every later part that carries media, never on a repost; only `true` is sent).
   *   On a thread, `poll`, `quoteId` and `communityId` apply to the first post only; none applies to a repost
   * - **bluesky**: Optional: `repostId` (with post type `repost`: bsky.app post URL or at:// URI), `replyAllow` (array: omitted or `[]` = everyone,
   *   else `['nobody']` or any mix of `'mention'`, `'following'`, `'follower'`), `allowQuotes` (default `true`), `quoteId` (bsky.app link or at:// URI),
   *   `langs` (up to 3 language codes), `contentLabel` (`'sexual'|'nudity'|'porn'|'graphic-media'`), `disablePreview` (boolean, default `false`; see facebook). `replyAllow`, `allowQuotes` and `quoteId` apply to the
   *   first post of a thread; `langs` and `contentLabel` to every part
   * - **linkedin**: Optional: `title`, `description`, `url` (required for article type), `carouselTitle`, `documentTitle` (`document` posts; defaults to the
   *   file's name), `poll` (`{ question: up to 140 chars, options: 2-4 strings of up to 30 chars, duration: 'ONE_DAY'|'THREE_DAYS'|'SEVEN_DAYS'|'FOURTEEN_DAYS' }`,
   *   default `THREE_DAYS`; required for `poll` posts), `reshareId` (LinkedIn post link or `urn:li:share:`/`urn:li:ugcPost:` ID; required for `reshare` posts;
   *   activity links are rejected), `thumbnailUrl` (public image URL up to 10MB, cover for a `post` with a video; skipped if it cannot be fetched),
   *   `visibility` (`'PUBLIC'|'CONNECTIONS'|'LOGGED_IN'`, default `PUBLIC`; `CONNECTIONS` on a Page is published as `PUBLIC`), `disableReshare` (boolean, default `false`),
   *   `disablePreview` (boolean, default `false`; see facebook). A `document` post needs exactly one PDF, Word or PowerPoint file in `mediaIds`; documents can be published only to LinkedIn
   * - **gmb**: Optional: `ctaType`, `ctaUrl`, `eventTitle`, `startDate`, `endDate`, `startTime`, `endTime`, `couponCode`, `redeemOnlineUrl`
   * - **mastodon**: Optional: `visibility` (public|unlisted|private|direct), `spoilerText`, `language`, `repostId` (with post type `repost`: status URL or ID to boost),
   *   `poll` (`{ options: 2-4 strings of 1-50 chars, expiresIn: 300-2629746 seconds, multiple?, hideTotals? }`; not with media), `sensitive` (hides attached media), `quoteId`
   *   (URL or status ID on your own server; needs a server running Mastodon 4.5 or later). `poll` and `quoteId` apply to the first post of a thread; `sensitive` to every part
   * - **threads**: Optional: `repostId` (with post type `repost`: the numeric Threads post ID to repost), `quotePostId`, `topicTag` (one topic, up to 50 characters, no leading '#', no periods or ampersands; a longer value is rejected with a 400 `VALIDATION_ERROR`; on a video it is left out when the caption's first hashtag names a different topic (one topic per post)), `locationId` (numeric place ID from `GET /api/channels/{id}/options?q=<place>`; needs location tagging granted on the channel),
   *   `replyControl` (`'everyone'|'accounts_you_follow'|'mentioned_only'|'parent_post_author_only'|'followers_only'`; default `everyone`; the post itself and the first part of a thread, never later replies),
   *   `pollOptions` (2-4 strings of 1-25 chars; text-only posts, left out on image/video/carousel), `linkAttachment` (public http(s) URL shown as the preview card on a text post; Threads refuses more than 5 links in total),
   *   `isAiGenerated` (boolean: shows Threads' "AI info" label on a text, image, video or carousel post and on every part of a thread; only `true` is sent)
   * - **discord**: Optional: `silent`, `buttons` (up to 5 `{ label, url }`), `startThread`, `threadName`, `embed` (`{ title, color }`), `poll` (`{ question, answers: 2-10, durationHours?, multiselect? }`), `pin`, `tags` (up to 5 forum tag IDs). Polls and pins need the Send Polls and Pin Messages permissions. `{ channelId }` (required) — the target Discord *text channel* snowflake inside the connected
   *   server, which is not the BulkPublish channel id. Publishing uses a global bot token, so failures are
   *   permission problems rather than a reconnect issue.
   * - **telegram**: Optional: `silent`, `protectContent`, `pin`, `threadId` (forum topic, digits), `buttons` (up to 3 `{ label, url }`), `spoiler`, `disablePreview`,
   *   `poll` (`{ question, options: 2-12, anonymous?, multipleAnswers?, quiz?, correctOption? }`; `correctOption` is the 0-based answer and required when `quiz` is true;
   *   `multipleAnswers` cannot be combined with `quiz`). The destination chat is fixed when the channel is connected.
   * - **tumblr**: Optional: `state` (`'published'|'queue'|'draft'|'private'`; `draft` and `private` override scheduling), `slug` (up to 200 chars), `reblogInteraction` (`'everyone'|'noone'`), `reblogUrl` (a Tumblr post link: publishes a reblog with your text as the comment), `blogName` (defaults to the blog the channel was connected as), `title`, `tags` (array of strings, or one comma-separated string; leading '#' and blank entries are dropped)
   *   (string[], no leading `#`), `link`, `sourceUrl`
   * - **snapchat**: Optional: `title` (Saved Story title, max 45 chars — defaults to the caption's first
   *   line, truncated), `locale` (Spotlight locale, default `'en_US'`). Story and Spotlight also take
   *   `link` (full http(s) URL, opened from a link sticker), `linkStickerText` (up to 40 chars, one line, no emoji),
   *   `linkStickerPosition` and `overlayPosition` (`'top'|'middle'|'bottom'`), `overlayText` (on-screen text,
   *   up to 250 chars, no emoji) and, Story only, `storyDurationDays` (`1|2|3|7`, default 1). A video with a link
   *   or on-screen text must be vertical (9:16). `saveToProfile` is still accepted but has no effect: Snapchat
   *   no longer lets an app choose it. Every Snapchat post requires exactly ONE image or
   *   video (vertical; images jpg/png, videos mp4/mov, max 1GB; story video 5–60s). The caption is NOT sent for plain
   *   stories — it is used only as the Spotlight description (max 160 chars, truncated) and as the Saved
   *   Story title fallback. Spotlight is video-only (6–60s). A video outside its range is rejected with a 400
   *   `VALIDATION_ERROR` when the post is scheduled or published (drafts may be saved with it). First
   *   comments are not supported on Snapchat.
   * - **shopify** (Shopify Blog): Optional: `title` (max 255 chars; defaults to the first line of the text, which is then left
   *   out of the body), `excerpt` (summary, max 1000), `tags` (string[], up to 50 of 100 chars each), `draft` (boolean, default `false`; `true`
   *   saves the article hidden in Shopify), `authorName` (max 100, defaults to the store's name). Images only, and only the
   *   first is used. First comments are not supported
   * - **webflow** (Webflow CMS): Optional: `title` (max 256 chars; defaults as above), `excerpt` (max 1000, used only when the
   *   collection has a summary field), `slug` (max 200, lowercase letters, numbers and hyphens; defaults to the title), `draft`
   *   (boolean, default `false`; `true` saves the item as a draft in Webflow). Images only. No tags or first comments.
   *   A draft on either still reports `published`, with no `platformUrl`
   * - **dribbble**: Optional: `title` (max 120 chars; defaults to the first line of the text, which is then left out of the
   *   description), `tags` (string[], up to 50 of 100 chars each; the first 12 are used). An image is required (jpg, png or gif,
   *   max 8 MB) at exactly 400×300, 800×600 or 1600×1200: another size is rejected with a
   *   400 `VALIDATION_ERROR` when the post is scheduled or published (drafts are not checked), or fails that destination
   *   if its size is not known then. Only the first image is used, and there is no video. Dribbble shows a
   *   shot to other people only from a Designer Account: from any other account only its owner sees it, and the destination
   *   still reports `published`. First comments are not supported
   * - **wordpress** (a self-hosted WordPress site) and **wpcom** (WordPress.com), the same options: Optional: `title` (max
   *   200 chars), `status` (`'publish'|'draft'|'pending'|'private'`, default `publish`; the destination reports `published`
   *   in every case), `excerpt` (max 1000), `slug` (max 200, lowercase letters, numbers and hyphens; defaults to the title),
   *   `postType` (default `post`; `page`, or another type the site publishes), `categoryIds`, `tagIds` (number[], up to 50
   *   each), `terms` (`{ <taxonomy slug>: number[] }`), `tags` (names, up to 50 of 100 chars each; one the site does not have
   *   is created; not on a page), `sticky` (boolean, posts only), `comments` (`'open'|'closed'`, defaults to the site's own
   *   setting), `parentId` (for types that nest). `channels.options()` lists the site's types, terms and parents. The first
   *   image is the featured image. WordPress takes up to 20 files, at most 5 of them videos; WordPress.com up to 20 images
   * - **ghost**: Optional: `title` (max 255 chars), `status` (`'published'|'draft'`), `excerpt` (max 300), `slug` (max 200, as
   *   above), `tags` (string[], up to 50 of 100 chars each). Up to 20 images. The post is not sent to members by email
   * - **devto** (DEV): Optional: `title` (max 128 chars), `description` (max 300), `tags` (string[]; the first 4 are used, as
   *   lowercase letters and digits), `canonicalUrl` (https; refused when another DEV article uses it), `series` (max 200),
   *   `draft` (boolean, default `false`). The text is Markdown. Up to 20 images
   * - **blogger**: `blogId` (string) is needed when the Google account has several blogs and no default is set (see
   *   `channels.update()`). Optional: `title` (max 200 chars), `labels` (string[], up to 20 of 100 chars each; `tags` is
   *   accepted as another name), `draft` (boolean, default `false`; a draft has no `platformUrl`). Up to 20 images
   * - **lemmy**: Optional: `title` (max 200 chars), `community` (`name` or `name@server`; defaults to the one chosen when
   *   connecting), `url` (https link; without one the first image is used), `nsfw` (boolean). The text is Markdown. Only
   *   the first image is used
   *
   *   On these six, `title` defaults to the first line of the text, which is then left out of the body unless it is too long
   *   for a title. A draft still reports `published`. On DEV and Blogger, deleting a file from the media library removes its
   *   image from the published post. First comments are not supported
   * - **website** (a block on the customer's own site, showing the channel's newest 20 posts): Optional: `title` (max 200
   *   chars; without one, the first line of a post with more than one line becomes the title, and a one-line post has none).
   *   Up to 20 images; deleting one from the media library removes it from the site. First comments are not supported
   *
   * `discord`, `telegram`, `tumblr`, `snapchat`, `shopify`, `webflow`, `dribbble`, `wordpress`, `wpcom`, `ghost`, `devto`, `blogger`, `lemmy` and `website` nest their options under the **BulkPublish channel id**, because each
   * connected account commonly targets a different Discord channel / blog. A flat object is also
   * accepted and applies to every channel of that platform on the post.
   *
   * @example { youtube: { title: 'My Video' }, pinterest: { title: 'My Pin', boardId: '123' } }
   * @example { discord: { 13: { channelId: '1090123456789012345' } } }
   */
  platformSpecific?: PlatformSpecificInput;
  /**
   * Per-platform content overrides for different character limits.
   * Use for platforms with lower limits (x: 280, or 25,000 for an account with a paid
   * X subscription, and a post to several X accounts uses the smallest of their
   * limits; bluesky: 300, pinterest/threads: 500; mastodon: 500, or the limit of
   * the account's own server when it states one, see `Channel.metadata.mastodonMaxChars`).
   *
   * @example { bluesky: 'Short version', linkedin: 'Longer professional version' }
   */
  platformContent?: Record<string, string>;
  /**
   * Which of the post's media each platform publishes, keyed by platform.
   * A platform that is not listed publishes all of `mediaFiles`, in order. A
   * listed platform publishes exactly the files in its list, in that order; an
   * empty list publishes it without media. Every id must also be in
   * `mediaFiles` (400 VALIDATION_ERROR otherwise), and each platform's media
   * limits are checked against its own list. Ignored for thread posts, whose
   * parts carry their own media. Instagram's `userTags` `mediaIndex` keeps
   * counting `mediaFiles`; TikTok's `photoCoverIndex` counts the images in
   * TikTok's own list. With `repeatSchedule`, the choice is copied onto the
   * schedule, so every run's post carries it too.
   *
   * @example { instagram: [12, 14], facebook: [] }
   */
  platformMediaFileIds?: Record<string, number[]>;
  /**
   * Whether to delete uploaded media right after publishing. Default: false —
   * media is kept and reclaimed by the server's 3-month retention sweep.
   * Forced to false by the server when the post has a repeatSchedule.
   *
   * When true, the original is removed once every channel on the post has
   * published, freeing the storage it counted against (`usage.mediaStorageMB`
   * from `quotas.usage()`). The media record survives with `isOriginalDeleted`
   * set and its original `sizeBytes` still reported, so it stays listed but
   * cannot be attached to a new post.
   */
  deleteMediaAfterPublish?: boolean;
  /**
   * Recurring schedule configuration. With a `scheduledAt`, that is the first
   * post and the schedule starts with the next occurrence after it.
   */
  repeatSchedule?: RepeatScheduleConfig;
  /**
   * Thread parts for thread format. Requires at least 2 parts.
   *
   * Every part is measured against the character limit of every platform the
   * post targets, not only the first one: an over-long part is rejected with
   * 400 VALIDATION_ERROR naming the part number, the platform and its limit.
   * URLs count as 23 characters on X and Mastodon, their real length elsewhere.
   * A part with neither text nor media is left out when the thread publishes,
   * since no network accepts an empty segment.
   */
  threadParts?: ThreadPart[];
  /**
   * Per-platform thread parts.
   *
   * In a thread post (`postFormat: 'thread'`) a platform's own list replaces
   * `threadParts` for that platform when it has entries, and those are the
   * parts measured against that platform's limit; a platform absent from here
   * uses `threadParts`.
   *
   * In any other post, a platform whose `postTypeOverrides` value is `'thread'`
   * publishes its list here as its own thread while the other platforms publish
   * the post as usual (an X thread and an Instagram Reel from one post). It
   * needs at least 2 parts; its parts are measured against its own limit
   * instead of `content`, and the shared media is not checked against it.
   */
  platformThreadParts?: Record<string, ThreadPart[]>;
  /** Enable auto-plug (reply with promo after engagement threshold). */
  autoPlugEnabled?: boolean;
  /** Text for auto-plug reply. */
  autoPlugText?: string;
  /** Engagement threshold (likes) to trigger auto-plug. Default: 50. Whole number, 0 to 2147483647. */
  autoPlugThreshold?: number;
  /** Enable auto-repost. */
  autoRepostEnabled?: boolean;
  /** Engagement threshold (likes) to trigger auto-repost. Default: 100. Whole number, 0 to 2147483647. */
  autoRepostThreshold?: number;
  /**
   * Optional. Set true to hold a scheduled post for team approval
   * (approvalStatus becomes 'pending'). Forced on server-side for roles
   * without post:publish (contributors), regardless of this flag.
   * Default: false.
   */
  requestApproval?: boolean;
  /**
   * Optional. Set true on a post that waits for approval when it should go
   * out as soon as it is approved, even if that is after its scheduled time
   * (the "publish now" of someone who needs approval: schedule it for now,
   * with `requestApproval` or a contributor role, and send this). An approval
   * that arrives more than 15 minutes late then publishes immediately; with
   * false (the default) it is approved but returned to draft for a new time.
   * An approver can override either way with `whenLate` on `posts.approve()`.
   * Stored only when the post ends up with approvalStatus 'pending';
   * otherwise saved as false. Must be a boolean (400 VALIDATION_ERROR).
   */
  publishWhenApproved?: boolean;
  /**
   * Per-post override for link tracking (bulkpubli.sh). `true` forces links in
   * this post to be shortened and their clicks counted, `false` forces them to
   * publish as written, and `null`/omitted (the default) inherits the
   * organization's Link Tracking setting.
   *
   * Shortening happens at publish time, per channel, so two accounts on the
   * same platform get distinct codes. It is skipped for a channel when the
   * rewrite would push the post past that platform's character limit — a short
   * URL is 28 characters and can be longer than the link it replaces.
   *
   * Short links are on every plan except Free: on Free, links always
   * publish as written and `true` has no effect.
   */
  linkTrackingOverride?: boolean | null;
}

/**
 * Parameters for `posts.patch()` (`PATCH /api/posts/{id}`). Only these fields
 * can be changed there; everything else goes through `posts.update()`.
 */
export interface PatchPostParams {
  /**
   * The member expected to act on the post next (a user id from the
   * workspace), or `null` to unassign. Someone outside the workspace is
   * refused with 422. Omit to leave it unchanged.
   */
  assignedUserId?: string | null;
  /**
   * A repeat schedule id in the workspace to attach, or `null` to detach
   * (which also deactivates that schedule). Another
   * workspace's id is refused with 422 VALIDATION_ERROR; a value that is not a
   * positive integer or null with 400. Omit to leave it unchanged.
   */
  recurringScheduleId?: number | null;
  /**
   * Optional precondition: the post's `updatedAt` exactly as you last read it.
   * The change is refused with 409 CONFLICT if a teammate changed the post since.
   */
  ifUnmodifiedSince?: string;
}

/** Parameters for updating an existing post. All fields are optional. */
export interface UpdatePostParams {
  /**
   * Optional precondition: the post's `updatedAt` exactly as you last read it.
   * The update is refused with 409 CONFLICT if a teammate changed the post
   * since, instead of overwriting their version. Omit for the previous
   * last-write-wins behaviour.
   *
   * Send the value the API gave you rather than a time you computed: it is
   * compared to the millisecond, which is the point — two edits inside the same
   * second are distinct.
   */
  ifUnmodifiedSince?: string;
  content?: string;
  mediaFiles?: number[];
  /**
   * Move the post between draft and scheduled. Setting 'scheduled' requires a
   * future scheduledAt (in this request or already stored) and at least one
   * channel; setting 'draft' unschedules it. Any other value is rejected. Omit
   * to leave the status unchanged (a failed post still auto-resets to draft
   * on edit; a partial post stays partial). Setting 'scheduled' on a partial
   * post re-queues its failed channels only; published channels are not
   * re-sent. To publish immediately, use posts.publish() instead.
   */
  status?: 'draft' | 'scheduled';
  /**
   * A post that stays scheduled is held to the scheduling rules even when
   * `status` is omitted: a new time must be in the future (a past or cleared
   * time on a scheduled post is a 400 `VALIDATION_ERROR`), and moving it onto
   * another day counts against that day's limit (403 `QUOTA_EXCEEDED`). An
   * edit that leaves the time alone is not refused for it. Scheduling onto a
   * disconnected channel that is new to the post (any channel, for a draft
   * being scheduled) is a 400 `CHANNEL_INACTIVE` naming the channels in
   * `error.channelIds`; a scheduled post may keep a channel that disconnected
   * after it was scheduled.
   */
  scheduledAt?: string | null;
  timezone?: string;
  /**
   * The full channel list after the update, not a diff: channels left out are
   * removed, new ones added as pending, kept ones keep their state. A channel
   * the post has already gone out on (published, publishing, processing or
   * unconfirmed) must stay in the list, or the update is refused with 400
   * CHANNEL_ALREADY_PUBLISHED (`error.channelIds` names them) and nothing is
   * saved.
   */
  channels?: PostChannelEntry[];
  labels?: number[];
  postFormat?: PostFormat;
  postTypeOverrides?: Record<string, string>;
  platformSpecific?: PlatformSpecificInput;
  platformContent?: Record<string, string>;
  /**
   * Which of the post's media each platform publishes (see
   * CreatePostParams.platformMediaFileIds). Sending it replaces the stored
   * choice. When it is omitted but `mediaFiles` changes, files no longer
   * attached are dropped from each list, and a platform left with none of the
   * files it named goes back to all of the post's media.
   */
  platformMediaFileIds?: Record<string, number[]>;
  deleteMediaAfterPublish?: boolean;
  repeatSchedule?: RepeatScheduleConfig;
  threadParts?: ThreadPart[];
  platformThreadParts?: Record<string, ThreadPart[]>;
  autoPlugEnabled?: boolean;
  autoPlugText?: string;
  autoPlugThreshold?: number;
  autoRepostEnabled?: boolean;
  autoRepostThreshold?: number;
  /**
   * Optional. Set true to hold a scheduled post for team approval
   * (approvalStatus becomes 'pending'). Forced on server-side for roles
   * without post:publish (contributors), regardless of this flag.
   * Default: false.
   */
  requestApproval?: boolean;
  /**
   * Optional. See {@link CreatePostParams.publishWhenApproved}. An explicit
   * value is stored while the post waits for approval. When omitted it is
   * kept, except that a different `scheduledAt` clears it to false, and it is
   * always false once the post no longer has approvalStatus 'pending'. An
   * approved post sent back for review starts from false unless you set it.
   */
  publishWhenApproved?: boolean;
  /**
   * Per-post override for link tracking (bulkpubli.sh). `true` forces links in
   * this post to be shortened and their clicks counted, `false` forces them to
   * publish as written, and `null` clears the override so the post inherits the
   * organization's Link Tracking setting again.
   *
   * Short links are on every plan except Free: on Free, links always
   * publish as written and `true` has no effect.
   */
  linkTrackingOverride?: boolean | null;
}

/** Parameters for rejecting a pending post. */
export interface RejectPostParams {
  /** Optional reason, max 2000 chars. Shown to the author (in-app notification + on the post). */
  reason?: string;
  /**
   * The post's `updatedAt` as you last loaded it. When sent, the call only
   * succeeds if the post has not changed since; otherwise nothing is written
   * and you get 409 CONFLICT (`error.updatedAt` carries the current value).
   * Must be an ISO 8601 timestamp (400 otherwise).
   */
  ifUnmodifiedSince?: string;
}

/** Parameters for approving a pending post. */
export interface ApprovePostParams {
  /**
   * What to do if the post's scheduled time passed more than 15 minutes ago:
   * 'publish' publishes it now (status 'publishing'); 'hold' approves it but
   * returns it to draft for the author to pick a new time. Defaults to
   * 'publish' when the post's `publishWhenApproved` is true, otherwise
   * 'hold'. No effect when the time is ahead or passed less than 15 minutes
   * ago. Any other value is rejected with 400 VALIDATION_ERROR.
   */
  whenLate?: 'publish' | 'hold';
  /**
   * The post's `updatedAt` as you last loaded it. When sent, the approval
   * only lands if the post has not changed since; otherwise nothing is written
   * and you get 409 CONFLICT (`error.updatedAt` carries the current value).
   * Must be an ISO 8601 timestamp (400 otherwise).
   */
  ifUnmodifiedSince?: string;
}

/** Response from publishing a post. */
export interface PublishPostResponse extends Post {}

/** Parameters for retrying a post's failed platforms. */
export interface RetryPostParams {
  /**
   * Explicit opt-in to also retry platforms in status 'unconfirmed' (the
   * publish request may have reached the platform but its response was lost).
   * Their publish may have already gone through; retrying can create a
   * duplicate post — check the account first. Defaults to false; without it,
   * a post with unconfirmed platforms and no failed ones fails with a 400 and
   * code UNCONFIRMED_REQUIRES_REPUBLISH.
   */
  republish?: boolean;
}

/** Response from retrying failed platforms on a post. */
export interface RetryPostResponse extends Post {
  retriedCount: number;
  skippedMaxRetries: number;
}

/** Parameters for publishing a story from a post. */
export interface PublishStoryParams {
  /** Platform to publish the story on. Must be 'facebook' or 'instagram'. */
  platform: 'facebook' | 'instagram';
}

/** Response from publishing a story. */
export interface PublishStoryResponse {
  success: boolean;
  postId?: string;
  url?: string;
  error?: string;
}

/** Parameters for bulk post actions. */
export interface BulkPostParams {
  /** The bulk action to perform. */
  action: BulkAction;
  /**
   * Array of post IDs to act on, at most 100 per request. More than 100 is
   * refused with 400 `VALIDATION_ERROR` and nothing is changed; send a larger
   * selection in batches of 100.
   */
  postIds: number[];
  /**
   * New scheduled time (required for 'reschedule' action). It must be in the
   * future, or the request is refused with 400. A draft that `reschedule`
   * would move into the queue and that names a disconnected channel makes the
   * whole request a 400 `CHANNEL_INACTIVE` (`error.channelIds` and
   * `error.postIds` list them) and nothing is changed; posts already
   * scheduled keep their channels, and a channel a draft has already gone out
   * on (a partial post saved back as a draft) is never refused.
   */
  scheduledAt?: string;
}

/** Response from a bulk post action. */
export interface BulkPostResponse {
  success: boolean;
  action: BulkAction;
  affected: number;
  /** `delete` only: posts left alone because they were mid-publish. */
  skippedInProgress?: number;
  scheduledAt?: string;
}

/** Response from getting the next queue slot. */
export interface QueueSlotResponse {
  /** The slot as an ISO 8601 UTC time; pass it as `scheduledAt`. */
  scheduledAt: string;
  /** The slot's day in the requested timezone: "Today", "Tomorrow", "Wed, Feb 14". */
  dayLabel: string;
}

// ---------- Post Metrics ----------

/** Latest metrics snapshot for a single platform. */
export interface MetricsSnapshot {
  impressions: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  clicks: number | null;
  videoViews: number | null;
  engagementRate: number | null;
  platformSpecificMetrics: Record<string, number>;
  fetchedAt: string;
}

/** Historical metrics data point. */
export interface MetricsHistoryPoint {
  impressions: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  fetchedAt: string;
}

/** Per-platform metrics for a post. */
export interface PostPlatformMetrics {
  platform: Platform;
  platformPostId: string | null;
  platformUrl: string | null;
  status: PlatformStatus;
  latest: MetricsSnapshot | null;
  history: MetricsHistoryPoint[];
  /**
   * Clicks on bulkpubli.sh short links in this post on this platform, measured
   * by BulkPublish rather than reported by the platform.
   *
   * Deliberately OUTSIDE `latest`: it is not a platform snapshot, so a platform
   * that reports no metrics at all still has link clicks. It is also distinct
   * from `latest.clicks` (the platform's own click figure) — one visit can
   * register in both, so never add them together. Bot and link-preview traffic
   * is excluded. Zero for organizations without Link Tracking enabled.
   */
  linkClicks: number;
}

/** Response from getting post metrics. */
export interface PostMetricsResponse {
  postId: number;
  platforms: PostPlatformMetrics[];
  totals: {
    impressions: number;
    likes: number;
    comments: number;
    shares: number;
    clicks: number;
    videoViews: number;
    /** Sum of `platforms[].linkClicks`. Not folded into `clicks`. */
    linkClicks: number;
  };
}

// ---------- Analytics ----------

/** Parameters for analytics endpoints that require a date range. */
export interface AnalyticsDateParams {
  /** Start date (ISO 8601 date string, e.g. '2026-01-01'). */
  from: string;
  /** End date (ISO 8601 date string, e.g. '2026-01-31'). */
  to: string;
}

/** Per-platform breakdown in analytics summary. */
export interface AnalyticsPlatformBreakdown {
  total: number;
  published: number;
  failed: number;
}

/** Daily post count in analytics summary. */
export interface AnalyticsDayCount {
  date: string;
  count: number;
  platforms: Record<string, number>;
}

/** The equal-length window before `from`, returned with `compare=1`. */
export interface AnalyticsPreviousWindow {
  from: string;
  to: string;
  /** Days in the current window. */
  days: number;
  /** False when the earlier window would reach past the 30-day retention floor; `previous` is then null. */
  available: boolean;
}

/** Response from the analytics summary endpoint. */
export interface AnalyticsSummaryResponse {
  totalPosts: number;
  published: number;
  failed: number;
  scheduled: number;
  partial: number;
  byPlatform: Record<string, AnalyticsPlatformBreakdown>;
  byDay: AnalyticsDayCount[];
  from: string;
  to: string;
  /** Counts for the previous window when `compare=1` and it is available. */
  previous?: Pick<AnalyticsSummaryResponse, 'totalPosts' | 'published' | 'failed' | 'scheduled' | 'partial' | 'from' | 'to'> | null;
  previousWindow?: AnalyticsPreviousWindow | null;
}

/** Filters shared by every analytics endpoint. A post must match every filter that is set. */
export interface AnalyticsFilterParams {
  /** Comma-separated channel ids. */
  channelIds?: string;
  /** Comma-separated platform keys. */
  platforms?: string;
  /** Comma-separated label ids (ANY match). */
  labelIds?: string;
  postFormat?: 'post' | 'thread';
  /** By the post's first media file. */
  mediaType?: 'text' | 'image' | 'video';
  /**
   * Comma-separated post types each destination was published as: `post`,
   * `video`, `reel`, `short`, `story`, `spotlight`, `carousel`, `thread`,
   * `poll`, `article`, `document`, `event`, `offer`, `repost` or `unknown`
   * (e.g. `'reel,story'`). Unknown values are ignored.
   */
  postTypes?: string;
  /** `'1'` to also compute the previous equal-length window. */
  compare?: '1';
}

export type AnalyticsRankField =
  | 'impressions' | 'reach' | 'likes' | 'comments' | 'shares' | 'saves'
  | 'clicks' | 'videoViews' | 'linkClicks' | 'engagements' | 'engagementRate';

/** Parameters for the engagement analytics endpoint. */
export interface AnalyticsEngagementParams extends AnalyticsDateParams, AnalyticsFilterParams {
  /** Legacy single-channel filter; equivalent to `channelIds`. */
  channelId?: string;
  /** Metric `topPosts` is ranked by. Default `impressions`. */
  topBy?: AnalyticsRankField;
  /** `desc` (default) for the best posts, `asc` for the worst. */
  topOrder?: 'asc' | 'desc';
  /** `'1'` to include `postTimes` for best-time-to-post views. */
  heatmap?: '1';
  /**
   * Set to `'1'` to include `bestTimes`: the window's published posts grouped by
   * weekday and hour in `tz`, with average engagements and impressions per slot
   * and up to 5 best slots (each holding at least 3 posts). When no slot has
   * enough posts, `best` is empty and `enoughData` is `false`.
   */
  bestTimes?: '1';
  /**
   * Set to `'1'` to add `vsMedian` to every `platformMetrics[]` entry: the
   * figure divided by the same channel's median in the window (`1` typical,
   * `2` twice typical). `null` means no comparison is possible, not zero.
   */
  vsMedian?: '1';
  /**
   * Set to `'1'` to return only the ranked `topPosts` leaderboard; `allPosts`
   * comes back empty. Use it when you render a short list and don't want to
   * download every post in the window.
   */
  top?: '1';
  /**
   * Sort field for `allPosts`. `linkClicks` sorts by bulkpubli.sh click count.
   * Default: `'date'`.
   */
  sort?: 'date' | AnalyticsRankField;
  /** Sort direction for `allPosts`. Default: `'desc'`. */
  order?: 'asc' | 'desc';
}

/** One bucket of engagement metrics — used per platform, per channel and per day. */
export interface EngagementBucket {
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  videoViews: number;
  /** bulkpubli.sh short-link clicks. Measured by BulkPublish, not the platform. */
  linkClicks: number;
  /** likes + comments + shares + clicks. Never includes linkClicks. */
  engagements: number;
  /** Published post_platform rows in the bucket. */
  posts: number;
}

/** Per-platform engagement breakdown. */
export type EngagementPlatformBreakdown = EngagementBucket;

/** Per-channel engagement breakdown. */
export interface EngagementChannelBreakdown extends EngagementBucket {
  channelId: number;
  platform: string;
  accountName: string | null;
}

/** Daily engagement data point. */
export interface EngagementDayData extends EngagementBucket {
  date: string;
  /** The same bucket per platform for this day. */
  platforms: Record<string, EngagementBucket>;
}

/** A post in `topPosts` / `allPosts`. */
export interface TopPost {
  postId: number;
  content: string;
  thumbnail?: string;
  publishedAt: string;
  postFormat: 'post' | 'thread' | string;
  mediaType: 'text' | 'image' | 'video';
  labels: Array<{ id: number; name: string; color: string | null }>;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  videoViews: number;
  /** bulkpubli.sh short-link clicks for this post. */
  linkClicks: number;
  engagements: number;
  /** Basis points (325 = 3.25%), averaged over the post's measurable channels. */
  engagementRate: number;
  platforms: Array<{ platform: string; platformUrl: string | null }>;
  platformMetrics: Array<EngagementBucket & {
    platform: string;
    platformUrl: string | null;
    channelId: number | null;
    accountName: string | null;
    /** This channel's own rate, basis points. */
    engagementRate: number;
    metricsSupported: boolean;
    supportedMetrics: string[];
    fetchedAt: string | null;
    /** Present with `vsMedian=1`. */
    vsMedian?: EngagementVsMedian;
  }>;
}

/**
 * One destination's figures over the median of the same channel's posts in the
 * window (`vsMedian=1`), rounded to 2 decimals. `null` means no comparison is
 * possible: the network does not report the figure, fewer than 3 of the
 * channel's posts report it, the median is 0, or the post has not been measured
 * yet. YouTube is always `null`.
 */
export interface EngagementVsMedian {
  impressions: number | null;
  engagements: number | null;
  /** How many of the channel's posts in the window have figures to compare against. */
  basis: number;
}

export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

/** One weekday-and-hour slot of `bestTimes`. */
export interface BestTimeSlot {
  /** In `bestTimes.timezone`. */
  weekday: Weekday;
  /** 0..23, in `bestTimes.timezone`. */
  hour: number;
  /** Destinations published in this slot (each network a post went to counts once). */
  posts: number;
  avgEngagements: number;
  /** `null` when no post in the slot reports impressions. */
  avgImpressions: number | null;
}

/** `bestTimes` on the engagement response (`bestTimes=1`). */
export interface EngagementBestTimes {
  timezone: string;
  postCount: number;
  /** Posts left out because their network cannot report engagements or they have not been measured yet. */
  excludedPosts: number;
  /** Posts a slot needs before it can be recommended (3). */
  minPosts: number;
  /** Every slot with at least one post, Monday 00:00 first. */
  slots: BestTimeSlot[];
  /** Up to 5 slots with at least `minPosts` posts, highest `avgEngagements` first. */
  best: BestTimeSlot[];
  /** `false` when no slot reached `minPosts`; `best` is then empty. */
  enoughData: boolean;
}

/** Response from the engagement analytics endpoint. */
export interface AnalyticsEngagementResponse {
  totalImpressions: number;
  totalEngagements: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalClicks: number;
  totalSaves: number;
  totalVideoViews: number;
  totalReach: number;
  /**
   * Clicks on bulkpubli.sh short links across the window, measured by
   * BulkPublish rather than reported by the platform.
   *
   * Deliberately NOT folded into `totalClicks`, which is the platforms' own
   * click figure: one visit can register in both, so adding them double-counts.
   * Because we measure it ourselves it is available on every platform,
   * including those that report no per-post metrics at all. Bot and
   * link-preview traffic is excluded. Zero for organizations that have not
   * enabled Link Tracking.
   */
  totalLinkClicks: number;
  /** Average engagement rate in basis points (325 = 3.25%). */
  avgEngagementRate: number;
  /** Published post_platform rows in the window. */
  publishedCount: number;
  from: string;
  to: string;
  byPlatform: Record<string, EngagementPlatformBreakdown>;
  byChannel: EngagementChannelBreakdown[];
  byDay: EngagementDayData[];
  topPosts: TopPost[];
  allPosts: TopPost[];
  /** `{t, e, i}` per published post_platform when `heatmap=1`; empty otherwise. */
  postTimes: Array<{ t: string; e: number; i: number }>;
  /** Present with `bestTimes=1`. */
  bestTimes?: EngagementBestTimes;
  /** Totals (and `byDay`) for the previous window when `compare=1` and it is available. */
  previous?: (Pick<AnalyticsEngagementResponse,
    'totalImpressions' | 'totalEngagements' | 'totalLikes' | 'totalComments' | 'totalShares' | 'totalClicks' |
    'totalSaves' | 'totalVideoViews' | 'totalReach' | 'totalLinkClicks' | 'avgEngagementRate' | 'publishedCount' | 'from' | 'to'
  > & { byDay: EngagementDayData[] }) | null;
  previousWindow?: AnalyticsPreviousWindow | null;
}

/** One stored metrics snapshot for a post_platform (GET /api/analytics/post-history). */
export interface PostHistoryPoint {
  fetchedAt: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  videoViews: number;
  /** Basis points. */
  engagementRate: number;
}

export interface PostHistorySeries {
  postPlatformId: number;
  platform: string;
  channelId: number | null;
  accountName: string | null;
  supportedMetrics: string[];
  /** False => every point is a stored 0, not a measurement. */
  metricsSupported: boolean;
  points: PostHistoryPoint[];
}

export interface AnalyticsPostHistoryResponse {
  postId: number;
  publishedAt: string | null;
  series: PostHistorySeries[];
}

/** One tracked bulkpubli.sh link (GET /api/analytics/links). */
export interface TrackedLink {
  id: number;
  shortUrl: string;
  code: string;
  originalUrl: string;
  finalUrl: string;
  destinationHost: string;
  clicks: number;
  lastClickAt: string | null;
  createdAt: string | null;
  platform: string;
  channelId: number | null;
  accountName: string | null;
  postId: number;
  postContent: string;
  publishedAt: string | null;
}

export interface AnalyticsLinksResponse {
  from: string;
  to: string;
  totalClicks: number;
  totalLinks: number;
  links: TrackedLink[];
}

/** Response from refreshing analytics. */
export interface AnalyticsRefreshResponse {
  queued: boolean;
}

/** Parameters for account-level analytics. */
export interface AnalyticsAccountParams {
  /** Legacy single-channel filter; equivalent to `channelIds`. */
  channelId?: string;
  /** Comma-separated channel ids. */
  channelIds?: string;
  /** Comma-separated platform keys. */
  platforms?: string;
  /** Start date. Default: 30 days ago. */
  from?: string;
  /** End date. Default: today. */
  to?: string;
}

/** Account metrics data point. */
export interface AccountMetricsDataPoint {
  date: string;
  channelId: number;
  platform: string;
  followers: number | null;
  following: number | null;
  impressions: number | null;
  reach: number | null;
  /** Facebook only (`page_views_total`); null/0 elsewhere — not measured. */
  profileViews: number | null;
  /** Google Business only; null/0 elsewhere — not measured. */
  websiteClicks: number | null;
  /**
   * ALWAYS null. No platform handler computes an account-level engagement rate,
   * so the server returns null rather than a 0 that would look like a measured
   * 0%. For a real rate use `platformMetrics[].engagementRate` from
   * `analytics.engagement()`.
   */
  engagementRate: number | null;
}

/** Channel reference in account analytics. */
export interface AccountChannel {
  id: number;
  platform: Platform;
  accountName: string;
}

/** Response from account-level analytics. */
export interface AnalyticsAccountResponse {
  metrics: AccountMetricsDataPoint[];
  channels: AccountChannel[];
}

// ---------- Labels ----------

/** Parameters for listing labels. */
export interface ListLabelsParams {
  /** Filter by label type: 'post', 'media' or 'inbox'. */
  type?: LabelType;
}

/** Parameters for creating a label. */
export interface CreateLabelParams {
  /** Label name. */
  name: string;
  /** Hex color (e.g. '#6366f1'). Default: '#6366f1'. */
  color?: string;
  /** Label type: 'post', 'media' or 'inbox' (Inbox conversations). Default: 'post'. */
  type?: LabelType;
}

/** Parameters for updating a label. */
export interface UpdateLabelParams {
  /** New label name. */
  name?: string;
  /** New hex color. */
  color?: string;
}

// ---------- Schedules ----------

/** A recurring schedule. */
export interface RecurringSchedule {
  id: number;
  userId: string;
  organizationId: number;
  name: string;
  frequency: RecurringFrequency;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string | null;
  channelIds: number[];
  mediaFileIds: number[];
  /**
   * Which of `mediaFileIds` each platform gets on every run, keyed by
   * platform. A platform that is not listed gets all of them; an empty list
   * posts it without media. Absent or null when not set.
   */
  platformMediaFileIds?: Record<string, number[]> | null;
  contentTemplate: string;
  /**
   * Per-platform captions used instead of `contentTemplate` on every post the
   * schedule creates. `{}` when none is set.
   */
  platformContent: Record<string, string>;
  /**
   * IDs of the post labels put on every post the schedule creates. May include
   * a label deleted since, which is ignored. `[]` when none is set.
   */
  labelIds: number[];
  /** Link tracking for every post the schedule creates; null follows the organization's setting. */
  linkTrackingOverride: boolean | null;
  /** Whether each post gets a comment once it reaches `autoPlugThreshold` likes. */
  autoPlugEnabled: boolean | null;
  autoPlugText: string | null;
  autoPlugThreshold: number | null;
  /** Whether each post is reposted once it reaches `autoRepostThreshold` likes. */
  autoRepostEnabled: boolean | null;
  autoRepostThreshold: number | null;
  postTypeOverrides: Record<string, string>;
  platformSpecific: Record<string, Record<string, unknown>>;
  postFormat: string | null;
  threadParts: ThreadPart[] | null;
  isActive: boolean | null;
  lastRunAt: string | null;
  nextRunAt: string | null;
  /**
   * Whether every occurrence this schedule generates is held for team approval.
   */
  requireApproval?: boolean;
  createdAt: string;
}

/** Parameters for creating a recurring schedule. */
export interface CreateScheduleParams {
  /** Schedule name. */
  name: string;
  /** Recurrence frequency. */
  frequency: RecurringFrequency;
  /** Day of week (0=Sunday, 6=Saturday). Required for weekly/biweekly. */
  dayOfWeek?: number;
  /** Day of month (1-31). Required for monthly. */
  dayOfMonth?: number;
  /** Time of day in HH:MM format (24h). */
  timeOfDay: string;
  /** IANA timezone. Default: 'UTC'. */
  timezone?: string;
  /** Channel IDs to publish to. At least one required. */
  channelIds: number[];
  /** Media file IDs to attach. */
  mediaFileIds?: number[];
  /**
   * Which of `mediaFileIds` each platform gets on every run, keyed by
   * platform. A platform that is not listed gets all of them; a listed one
   * gets exactly those files, in that order; an empty list posts it without
   * media. Every id must also be in `mediaFileIds` (400 VALIDATION_ERROR
   * otherwise). Each run's post carries the same choice.
   *
   * @example { instagram: [12], linkedin: [] }
   */
  platformMediaFileIds?: Record<string, number[]>;
  /** Post content template. */
  contentTemplate?: string;
  /**
   * A platform's own caption for every post the schedule creates, keyed by
   * platform. A platform that is not listed gets `contentTemplate`. Not used by
   * a thread. Lengths are not checked here: a caption over its platform's limit
   * fails when the post publishes.
   *
   * @example { x: 'Short version' }
   */
  platformContent?: Record<string, string>;
  /**
   * IDs of post labels to put on every post the schedule creates
   * (`labels.list({ type: 'post' })`). An ID that is not a post label of your
   * organization is refused with 403. A label deleted later is left off.
   */
  labelIds?: number[];
  /**
   * Link tracking for every post the schedule creates: true shortens and counts
   * links, false publishes them as written, null follows the organization's setting.
   */
  linkTrackingOverride?: boolean | null;
  /** Comment on each post the schedule creates once it reaches `autoPlugThreshold` likes. */
  autoPlugEnabled?: boolean;
  /** The comment `autoPlugEnabled` posts. Without it nothing is posted. */
  autoPlugText?: string | null;
  /** Likes that trigger the comment (default: 50). */
  autoPlugThreshold?: number;
  /** Repost each post the schedule creates once it reaches `autoRepostThreshold` likes. */
  autoRepostEnabled?: boolean;
  /** Likes that trigger the repost (default: 100). */
  autoRepostThreshold?: number;
  /** Per-platform post type overrides. */
  postTypeOverrides?: Record<string, string>;
  /** Per-platform specific settings. */
  platformSpecific?: PlatformSpecificInput;
  /**
   * `'post'` (the default) or `'thread'`. A thread needs `threadParts`.
   */
  postFormat?: 'post' | 'thread';
  /**
   * Thread parts, required when `postFormat` is `'thread'` (at least 2). Every
   * part is measured against the character limit of every platform the
   * schedule posts to; an over-long part is rejected with 400 naming the part,
   * the platform and its limit. Replayed on every run.
   */
  threadParts?: ThreadPart[];
  /** Whether the schedule is active. Default: true. */
  isActive?: boolean;
  /**
   * Hold every occurrence this schedule generates for team approval — each
   * generated post lands with `approvalStatus: 'pending'` and does not
   * publish until an approver releases it via `posts.approve(id)`.
   * Default: false.
   *
   * Forced to true server-side for roles without publish rights
   * (contributors), regardless of this flag — on create and on every
   * update, including one that does not send it.
   */
  requireApproval?: boolean;
}

/** Parameters for updating a recurring schedule. All fields are optional. */
export interface UpdateScheduleParams {
  name?: string;
  frequency?: RecurringFrequency;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
  timeOfDay?: string;
  timezone?: string;
  channelIds?: number[];
  mediaFileIds?: number[];
  /**
   * See CreateScheduleParams.platformMediaFileIds. Sending it replaces the
   * stored choice. When it is omitted but `mediaFileIds` changes, files no
   * longer attached are dropped from each list, and a platform left with none
   * of the files it named goes back to all of them.
   */
  platformMediaFileIds?: Record<string, number[]>;
  contentTemplate?: string;
  /**
   * A platform's own caption for every post the schedule creates, keyed by
   * platform. A platform that is not listed gets `contentTemplate`. Not used by
   * a thread. Lengths are not checked here: a caption over its platform's limit
   * fails when the post publishes.
   * Sending it replaces the stored object (not merged), `{}` removes every
   * caption; omit to keep it.
   */
  platformContent?: Record<string, string>;
  /**
   * IDs of post labels to put on every post the schedule creates
   * (`labels.list({ type: 'post' })`). An ID that is not a post label of your
   * organization is refused with 403. A label deleted later is left off.
   * Sending it replaces the stored list, `[]` removes every label; omit to
   * keep it.
   */
  labelIds?: number[];
  /**
   * Link tracking for every post the schedule creates: true shortens and counts
   * links, false publishes them as written, null follows the organization's setting. Omit to keep the stored value.
   */
  linkTrackingOverride?: boolean | null;
  /** Comment on each post the schedule creates once it reaches `autoPlugThreshold` likes. Omit to keep the stored value. */
  autoPlugEnabled?: boolean;
  /** The comment `autoPlugEnabled` posts. Without it nothing is posted. Omit to keep the stored value. */
  autoPlugText?: string | null;
  /** Likes that trigger the comment. Omit to keep the stored value. */
  autoPlugThreshold?: number;
  /** Repost each post the schedule creates once it reaches `autoRepostThreshold` likes. Omit to keep the stored value. */
  autoRepostEnabled?: boolean;
  /** Likes that trigger the repost. Omit to keep the stored value. */
  autoRepostThreshold?: number;
  postTypeOverrides?: Record<string, string>;
  platformSpecific?: PlatformSpecificInput;
  /**
   * `'post'` or `'thread'`. Switching to a thread needs `threadParts` (in this call or already stored).
   */
  postFormat?: 'post' | 'thread';
  /**
   * Thread parts, required when `postFormat` is `'thread'` (at least 2). Every
   * part is measured against the character limit of every platform the
   * schedule posts to; an over-long part is rejected with 400 naming the part,
   * the platform and its limit. Replayed on every run.
   */
  threadParts?: ThreadPart[];
  isActive?: boolean;
  /**
   * Hold every occurrence this schedule generates for team approval — each
   * generated post lands with `approvalStatus: 'pending'` and does not
   * publish until an approver releases it via `posts.approve(id)`.
   * Default: false.
   *
   * Forced to true server-side for roles without publish rights
   * (contributors), regardless of this flag — on create and on every
   * update, including one that does not send it.
   */
  requireApproval?: boolean;
}

// ---------- API Keys ----------

/** An API key (listing view — does not include the full key). */
/**
 * What an API key may do. `full` can do anything its owner's team role allows;
 * `read_only` can read but never change anything: a change is refused with
 * 403 `INSUFFICIENT_SCOPE`, or 403 `FORBIDDEN` on surfaces a read-only key
 * may not reach at all (account administration and channel settings, which
 * are refused even to read).
 */
export type ApiKeyAccess = 'full' | 'read_only';

export interface ApiKeyInfo {
  id: number;
  name: string;
  keyPreview: string;
  /** The key's access level. Keys made before access levels existed are `full`. */
  access: ApiKeyAccess;
  lastUsedAt: string | null;
  expiresAt: string | null;
  isActive: boolean | null;
  createdAt: string;
}

/** Parameters for creating an API key. */
export interface CreateApiKeyParams {
  /** A descriptive name for the key. */
  name: string;
  /** Optional expiration date (ISO 8601). */
  expiresAt?: string;
  /** Optional: number of days until expiration. */
  expires_in_days?: number;
  /** What the key may do. Defaults to `full`; any other value is a 400. */
  access?: ApiKeyAccess;
}

/** Response from creating an API key — includes the full key (shown only once). */
export interface CreateApiKeyResponse {
  id: number;
  name: string;
  /** The full API key. Store this securely — it is only shown once. */
  key: string;
  keyPrefix: string;
  access: ApiKeyAccess;
  expiresAt: string | null;
  createdAt: string;
}

/** Today's request count for one API key, as returned in `ApiKeyUsage.perKey`. */
export interface ApiKeyPerKeyUsage {
  id: number;
  name: string;
  /** Requests made with this key so far today (UTC). */
  today: number;
  lastUsedAt: string | null;
  expiresAt: string | null;
}

/**
 * Response from `GET /api/api-keys/usage` — today's API request usage against
 * the plan's daily cap. `today` is the ORGANIZATION-wide total across every
 * key (not just the key authenticating the call) and pairs with `limit`
 * (the same value as `QuotasPlanLimits.apiRequestsPerDay`); `-1` = unlimited.
 */
export interface ApiKeyUsage {
  today: number;
  limit: number;
  plan: 'free' | 'ltd' | 'pro' | 'business' | 'agency' | 'partner';
  perKey: ApiKeyPerKeyUsage[];
}

/** One day's request count, as returned by `GET /api/api-keys/usage/history`. */
export interface ApiKeyUsageHistoryEntry {
  /** Calendar day, `YYYY-MM-DD` (UTC). */
  date: string;
  count: number;
}

/**
 * Notification preferences for the authenticated user.
 *
 * Email categories are OPT-IN (default `false`) so no email is ever sent that
 * the user did not ask for; in-app categories cost nothing and default to
 * `true`.
 */
export interface NotificationPreferences {
  id: number;
  userId: string;
  emailOnFailure: boolean | null;
  emailOnTokenExpiry: boolean | null;
  inAppPublished: boolean | null;
  inAppFailed: boolean | null;
  inAppScheduleReminder: boolean | null;
  inAppTokenExpiry: boolean | null;
  /** Billing notices for the channel-slot add-on. Opt-out: default `true`. */
  emailOnChannelSlots: boolean | null;
  /** A new direct message or review on a connected channel. */
  inAppInbox: boolean | null;
  /** A teammate assigned you a post. */
  inAppAssignments: boolean | null;
  /** A post needs your approval, or one of yours was approved or rejected. */
  inAppApprovals: boolean | null;
  /** A teammate mentioned you in a note. */
  inAppMentions: boolean | null;
  /** A teammate left a note on a post you wrote or are assigned to. */
  inAppNotes: boolean | null;
  /** Email as well as an in-app notification when a post needs your approval. Opt-in. */
  emailOnApprovalRequest: boolean | null;
}

/** The subset of {@link NotificationPreferences} a caller may change. */
export type UpdateNotificationPreferencesParams = Partial<
  Omit<NotificationPreferences, 'id' | 'userId'>
>;

/**
 * An organization the authenticated user belongs to.
 *
 * `role` is the CALLER's role in this organization, not the organization's own
 * property: one of `owner`, `admin`, `approver`, `contributor` or `viewer`.
 */
export interface Organization {
  id: number;
  name: string;
  slug: string;
  /** `partner` is a partner's customer workspace: its limits come with the partner plan, and it cannot buy a plan of its own. */
  plan: 'free' | 'ltd' | 'pro' | 'business' | 'agency' | 'partner';
  ownerId: string;
  role: 'owner' | 'admin' | 'member' | 'approver' | 'contributor' | 'viewer';
  createdAt: string;
}

/** Open Graph preview data for a URL, from `GET /api/link-preview`. */
export interface LinkPreview {
  title: string;
  description: string;
  image: string;
  siteName: string;
  /** Hostname with a leading `www.` stripped, e.g. `example.com`. */
  domain: string;
  url: string;
}

// ---------- Quotas ----------

/**
 * The plan's configured limits, as returned in `QuotasUsageResponse.limits`.
 * `-1` = unlimited for that resource, `0` = disabled / not available on this plan.
 */
export interface QuotasPlanLimits {
  channels: number;
  channelsPerPlatform: number;
  postsPerDay: number;
  postsPerMonth: number;
  maxPendingScheduled: number;
  scheduledPerDay: number;
  mediaStorageMB: number;
  apiKeys: number;
  apiRequestsPerDay: number;
  recurringSchedules: number;
  maxLabels: number;
  maxOrgMembers: number;
  /** Platform keys not available on this plan. */
  excludedPlatforms: string[];
  /** Monthly budget for X (Twitter) external API costs, in tenths of a cent. */
  xMonthlyBudgetDcents: number;
  /** Plan-included AI caption generations per month, in run-units. 0 = none, -1 = unlimited. */
  aiMonthlyRuns: number;
  rssFeeds: number;
  rssAutoPublish: boolean;
  rssPollIntervalMinutes: number;
  [key: string]: unknown;
}

/**
 * Response from `GET /api/quotas/usage`.
 * Usage counters and plan limits are parallel objects: e.g. `usage.postsToday`
 * pairs with `limits.postsPerDay`, `usage.scheduledToday` with
 * `limits.scheduledPerDay`, `usage.pendingScheduled` with
 * `limits.maxPendingScheduled`.
 */
export interface QuotasUsageResponse {
  organizationId: number;
  plan: 'free' | 'ltd' | 'pro' | 'business' | 'agency' | 'partner';
  limits: QuotasPlanLimits;
  subscription: {
    status: string | null;
    /** ISO timestamp, null when there is no active subscription. */
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  };
  usage: {
    channels: number;
    /**
     * Posts *created* today (pairs with `limits.postsPerDay`). A post that
     * failed on every channel, with nothing live, is taken back off; sending
     * it again counts it again, on the day that happens.
     */
    postsToday: number;
    postsThisMonth: number;
    /** All pending scheduled posts regardless of date (pairs with `limits.maxPendingScheduled`). */
    pendingScheduled: number;
    /** Posts scheduled FOR today, excluding drafts/failed (pairs with `limits.scheduledPerDay`). */
    scheduledToday: number;
    apiKeys: number;
    recurringSchedules: number;
    mediaStorageMB: number;
    labels: number;
    orgMembers: number;
    /**
     * X (Twitter) allowance used this period, in tenths of a cent. On a plan
     * with an included X allowance this is the owner's combined use across
     * every workspace on the plan, since the allowance is shared.
     */
    xApiSpendDcents: number;
    /** Purchased X credit balance, in tenths of a cent. */
    xCreditDcents: number;
    /** AI caption run-units consumed this month. */
    aiRunsUsed: number;
    /** Plan AI allowance (mirrors `limits.aiMonthlyRuns`). 0 = none, -1 = unlimited. */
    aiRunsLimit: number;
    /** Purchased AI credit balance, in tenths of a cent. */
    aiCreditDcents: number;
    /** Lifetime count of refunded subscription orders (support visibility, not enforced). */
    subscriptionRefundCount: number;
    [key: string]: unknown;
  };
  /**
   * Purchased extra channel slots (the $2.99/month add-on, available on every plan — a
   * seat-based subscription; unused slots are auto-canceled before renewal).
   * Each active slot raises the effective total channel limit by one and allows
   * one channel above the per-platform cap (shared across platforms).
   * `effectiveChannelLimit` = base plan limit + active slots (`-1` stays `-1`)
   * and is what channel-connect quota checks actually enforce. Each slot's
   * `autoRenews` says whether it renews with the subscription (`expiresAt` then
   * rolls forward each cycle) or lapses at `expiresAt`.
   */
  channelSlots: {
    active: number;
    slots: Array<{ id: number; expiresAt: string; autoRenews: boolean }>;
    baseChannelLimit: number;
    effectiveChannelLimit: number;
  };
  /**
   * A plan's channel limits are one allowance for every workspace its owner
   * has on that plan, not one per workspace. `used` is the active channels
   * across all `workspaces` of them and `slots` their active extra slots.
   * Compare `used` with `channelSlots.effectiveChannelLimit` (which adds the
   * slots of every sharing workspace) to know whether another channel can be
   * connected; `usage.channels` is this workspace's own count. With a single
   * workspace the two counts are equal.
   */
  sharedChannels?: {
    workspaces: number;
    used: number;
    slots: number;
  };
  [key: string]: unknown;
}

// ---------- Notifications ----------

/** A notification. */
export interface Notification {
  id: number;
  userId: string;
  organizationId: number | null;
  organizationName: string | null;
  type: NotificationType;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  isRead: boolean | null;
  createdAt: string;
}

/** Parameters for listing notifications. */
export interface ListNotificationsParams extends PaginationParams {
  /** Only return unread notifications. */
  unreadOnly?: boolean;
}

/** Response from listing notifications. */
export interface ListNotificationsResponse {
  notifications: Notification[];
  /**
   * Unread notifications for the whole account, counted independently of
   * `unreadOnly` and of the page size — so it means the same thing on every
   * tab, and is not `notifications.filter(n => !n.isRead).length`.
   */
  unreadTotal: number;
  pagination: PaginationMeta;
}

// ---------- Activity ----------

/** An activity log entry. */
export interface ActivityLog {
  id: number;
  userId: string | null;
  organizationId: number | null;
  action: string;
  resource: string | null;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  level: string | null;
  ipAddress: string | null;
  createdAt: string;
  thumbnail?: { url: string; mimeType: string };
}

/** Parameters for listing activity logs. */
export interface ListActivityParams extends PaginationParams {
  /** Filter by action (e.g. 'post.published'). */
  action?: string;
  /** Filter by resource type (e.g. 'post', 'channel'). */
  resource?: string;
}

/** Response from listing activity logs. */
export interface ListActivityResponse {
  activities: ActivityLog[];
  pagination: PaginationMeta;
}

// ---------- Channel Sets ----------

/** A saved channel grouping for one-click multi-channel targeting. */
export interface ChannelSet {
  id: number;
  userId: string;
  organizationId: number;
  name: string;
  channelIds: number[];
  createdAt: string;
  updatedAt: string;
}

/** Parameters for creating a channel set. */
export interface CreateChannelSetParams {
  /** Set name (max 100 chars, unique per organization). */
  name: string;
  /** IDs of channels in your organization (at least 1). */
  channelIds: number[];
}

/** Parameters for updating a channel set. At least one field is required. */
export interface UpdateChannelSetParams {
  /** New set name (max 100 chars, unique per organization). */
  name?: string;
  /** Replacement channel IDs (at least 1). */
  channelIds?: number[];
}

// ---------- RSS Autopost ----------

/**
 * Per-channel override inside an RSS field mapping. Text-only — media
 * selection (`mediaField`) cannot be overridden per channel, and channels on
 * the same platform share one rendered text (it is written to the post's
 * per-platform content, like composer overrides).
 */
export interface RssMappingChannelOverride {
  /** Caption template for this channel (max 2000 chars). */
  template?: string;
  /** Hashtags appended for this channel (max 500 chars). */
  hashtags?: string;
  stripHtml?: boolean;
  truncate?: 'smart' | 'hard' | 'skip';
}

/**
 * How an RSS/Atom item becomes post content. `null` on a feed means the
 * built-in default: template `"{title}\n\n{link}"`, no enclosure attached,
 * an article image taken when a channel needs one, stripHtml true, smart
 * truncation, no hashtags.
 */
export interface RssFieldMapping {
  /**
   * Caption template (max 2000 chars). Tokens: {title} {link} {description}
   * {content} {author} {categories} {feedName}, plus any extra leaf field on
   * the feed item as {fieldName} (lowercased localName). A line whose tokens
   * all render empty is dropped. Default "{title}\n\n{link}".
   */
  template: string;
  /**
   * Which item enclosure to import and attach to the post: 'none' (default),
   * 'image', 'video', or 'auto' (video if present, else image). The file is
   * re-hosted to your media library; if the import fails the post is created
   * without media. An item with no usable enclosure falls back to an image
   * from its article unless `articleImage` is 'never'; channels whose platform
   * requires media are skipped only when that finds nothing too (and always
   * for the video-only platforms, TikTok and YouTube).
   */
  mediaField?: 'none' | 'image' | 'video' | 'auto';
  /**
   * Where to get a picture when the item has no usable enclosure of its own.
   * 'when_needed' (default) takes one from the article the item links to, but
   * only when a channel on the feed is on a platform that cannot publish
   * without an image; 'always' takes one whenever the item has none; 'never'
   * leaves those items without media, so image-required channels are skipped.
   *
   * Candidates in order: the article's share image, a picture embedded in the
   * item itself, then the largest pictures on the page. The first that imports
   * cleanly and measures at least 200x200 wins, at most four are tried.
   * Post-level like mediaField: the picture attaches to the post, so every
   * channel of the feed receives it.
   */
  articleImage?: 'when_needed' | 'always' | 'never';
  /** Strip HTML tags/entities from {title}/{description}/{content}. Default true. */
  stripHtml?: boolean;
  /**
   * When rendered text exceeds the platform character limit: 'smart' (default)
   * trims at a word boundary keeping a trailing link line; 'hard' cuts at the
   * limit; 'skip' drops that channel for the item.
   */
  truncate?: 'smart' | 'hard' | 'skip';
  /** Hashtags appended after the rendered template (max 500 chars). Default "". */
  hashtags?: string;
  /** Per-channel text overrides keyed by channel id (as a string). */
  channelOverrides?: Record<string, RssMappingChannelOverride>;
}

/** An RSS/Atom feed, checked on a schedule set by the plan (every 60 minutes on Free and Lifetime, 30 on Pro, 15 on Business and Agency); new items become posts. */
export interface RssFeed {
  id: number;
  userId: string;
  organizationId: number;
  name: string;
  feedUrl: string;
  channelIds: number[];
  /** 'draft' = new items become drafts for review; 'publish' = auto-published. */
  mode: 'draft' | 'publish';
  /** Field mapping controlling item → post rendering; null = built-in default. */
  fieldMapping: RssFieldMapping | null;
  enabled: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Parameters for adding an RSS feed. */
export interface CreateRssFeedParams {
  /** Feed name (max 100 chars). */
  name: string;
  /** Public RSS 2.0 or Atom feed URL (validated as reachable). */
  feedUrl: string;
  /** IDs of channels new items are posted to (at least 1). */
  channelIds: number[];
  /**
   * 'draft' = new items land as draft posts for review; 'publish' = auto-published.
   * Defaults to 'draft'.
   */
  mode?: 'draft' | 'publish';
  /**
   * Field mapping controlling how each item becomes a post (caption template,
   * media selection, truncation, hashtags, per-channel overrides). Omit for
   * the built-in default ("{title}\n\n{link}", no media).
   */
  fieldMapping?: RssFieldMapping;
  /**
   * Hold items auto-published from this feed for team approval — each generated
   * post lands with `approvalStatus: 'pending'` and waits for
   * `posts.approve(id)`. Only meaningful when `mode` is 'publish' (draft items
   * never publish on their own, and a feed force-demoted to draft by the plan
   * gate stays ungated). Default: false.
   *
   * Forced to true server-side for roles without publish rights
   * (contributors), regardless of this flag — on create and on every
   * update, including one that does not send it.
   */
  requireApproval?: boolean;
}

/** Parameters for updating an RSS feed (partial update). */
export interface UpdateRssFeedParams {
  name?: string;
  /**
   * New feed URL. Note: changing feedUrl re-baselines the feed — only items
   * published after the change are posted (the backlog is not flooded).
   */
  feedUrl?: string;
  channelIds?: number[];
  mode?: 'draft' | 'publish';
  /** New field mapping; pass null to clear back to the built-in default. */
  fieldMapping?: RssFieldMapping | null;
  enabled?: boolean;
  /**
   * Hold items auto-published from this feed for team approval — each generated
   * post lands with `approvalStatus: 'pending'` and waits for
   * `posts.approve(id)`. Only meaningful when `mode` is 'publish' (draft items
   * never publish on their own, and a feed force-demoted to draft by the plan
   * gate stays ungated). Default: false.
   *
   * Forced to true server-side for roles without publish rights
   * (contributors), regardless of this flag — on create and on every
   * update, including one that does not send it.
   */
  requireApproval?: boolean;
}

// ---------- Media multipart upload ----------

/** Parameters for starting a chunked (multipart) upload. */
export interface CreateMultipartUploadParams {
  /** One of the allowed media MIME types. */
  contentType: string;
  /** Exact file size in bytes. Videos up to 1GB; images up to 100MB. */
  sizeBytes: number;
}

/** Response from starting a multipart upload. */
export interface CreateMultipartUploadResponse {
  r2Key: string;
  uploadId: string;
  /** Fixed part size: 10485760 bytes (10MB). Every part except the last is exactly this size. */
  partSize: number;
  /** One presigned PUT URL per part, in order. */
  partUrls: string[];
  /** Seconds until the part URLs expire (3600). */
  expiresIn: number;
}

/** One uploaded part: its 1-based number and the ETag response header from its PUT. */
export interface MultipartUploadPart {
  partNumber: number;
  etag: string;
}

/** Parameters for completing a multipart upload. */
export interface CompleteMultipartUploadParams {
  r2Key: string;
  uploadId: string;
  /** All uploaded parts with their ETags (at least 1). */
  parts: MultipartUploadPart[];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  duration?: number;
}

// ---------------------------------------------------------------------------
// Post comments (engagement read, reply, moderate)
// ---------------------------------------------------------------------------

export type CommentModerationAction = 'like' | 'unlike' | 'hide' | 'unhide' | 'delete';

export interface PostComment {
  id: string;
  text: string;
  createdAt: string;
  likeCount?: number;
  actor?: { id?: string; name?: string; handle?: string; headline?: string; profileImage?: string; profileUrl?: string };
  /** Set when this comment is a reply: the id of the comment it replies to. */
  parentId?: string;
  /** True when the account hid this comment (Threads and Facebook). */
  hidden?: boolean;
}

export interface PostEngagementPlatform {
  /** What `replyToComment` / `moderateComment` address. Absent when the read failed. */
  postPlatformId?: number;
  platform: string;
  accountName: string | null;
  platformPostId: string | null;
  platformUrl: string | null;
  engagement: {
    comments: PostComment[];
    reactions: Array<{ id: string; type?: string; createdAt?: string; actor?: Record<string, unknown> }>;
    hasMoreComments?: boolean;
    hasMoreReactions?: boolean;
    unsupported?: boolean;
    notice?: string;
    reactionsUnsupported?: boolean;
    commentsNotice?: string;
    /** True when this channel cannot reply to comments; `replyNotice` says why. */
    replyUnsupported?: boolean;
    replyNotice?: string;
    /** Which `moderateComment` actions this channel supports (Threads: `hide`/`unhide`; Facebook: `hide`/`unhide`/`delete`). */
    commentActions?: CommentModerationAction[];
  } | null;
  error?: string;
}

export interface PostEngagementResponse {
  postId: number;
  platforms: PostEngagementPlatform[];
}

export interface ReplyToCommentParams {
  /** From the post's `engagement` entry for that channel. */
  postPlatformId: number;
  /** The comment's `id`. */
  commentId: string;
  /** Up to 2,000 characters. */
  text: string;
  /** When replying to a reply: the thread's top-level comment id (Instagram, YouTube). */
  rootCommentId?: string;
}

export interface ReplyToCommentResponse {
  success: boolean;
  replyId: string | null;
  accountName: string | null;
}

export interface ModerateCommentParams {
  postPlatformId: number;
  commentId: string;
  /** `delete` is permanent on the platform and needs a role that can publish. */
  action: CommentModerationAction;
}

// ---------- Partners ----------

/** Your partnership, from `GET /api/partner`. */
export interface PartnerSettings {
  /** Your partner workspace. */
  workspaceId: number;
  /** How many customer workspaces you may hold; `null` is no cap. Ask us to raise it. */
  workspaceLimit: number | null;
  workspaceCount: number;
  /** Origins a client connect link may send your customer back to (`returnUrl`). */
  connectReturnOrigins: string[];
}

/** Body of `PATCH /api/partner`. */
export interface UpdatePartnerParams {
  /**
   * Exact https origins with no path (e.g. `https://app.example.com`), up to 10.
   * Removing an origin also stops links already handed out from returning there.
   */
  connectReturnOrigins: string[];
}

/** A workspace you created for one of your customers. */
export interface CustomerWorkspace {
  id: number;
  name: string;
  /** Your own id for this customer, unique among your customer workspaces. */
  externalId: string | null;
  /** Always `partner`: the customer's limits come with your partner plan. */
  plan: 'partner';
  createdAt: string;
}

/** Query for `GET /api/partner/workspaces`. Newest first. */
export interface ListCustomerWorkspacesParams {
  /** Only the workspace with this id of yours. */
  externalId?: string;
  /** 1 to 100 (default 50). */
  limit?: number;
  /** The `nextBefore` of the previous page. */
  before?: number;
}

export interface ListCustomerWorkspacesResponse {
  workspaces: CustomerWorkspace[];
  /** Pass as `before` for the next page; `null` on the last page. */
  nextBefore: number | null;
}

/** Body of `POST /api/partner/workspaces`. */
export interface CreateCustomerWorkspaceParams {
  /** Up to 100 characters. */
  name: string;
  /** Your own id for this customer: up to 255 of `A-Z a-z 0-9 . _ : @ / -`. */
  externalId?: string;
}

/** Body of `PATCH /api/partner/workspaces/{id}`. `externalId: null` clears it. */
export interface UpdateCustomerWorkspaceParams {
  name?: string;
  externalId?: string | null;
}

/** `meta` covers Facebook Pages and Instagram; `google` covers Google Business Profile and YouTube. */
export type AppCredentialProvider = 'meta' | 'google';

/** One of your own network apps. Secrets are never returned. */
export interface AppCredential {
  provider: AppCredentialProvider;
  clientId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /**
   * What to enter in your app's settings with that network: the redirect
   * addresses and, for Meta, the event callback address and its verify token.
   */
  setup: Record<string, unknown>;
}

/** Body of `PUT /api/partner/app-credentials/{provider}`. */
export interface PutAppCredentialParams {
  clientId: string;
  clientSecret: string;
  /** Meta only, with `instagramAppSecret`: an Instagram app for Instagram sign-in. */
  instagramAppId?: string;
  instagramAppSecret?: string;
  /** Meta only: a Facebook Login for Business configuration. */
  configId?: string;
  messagingConfigId?: string;
  instagramConfigId?: string;
}

// ---------- Webhooks ----------

/** Event types a webhook endpoint can subscribe to. */
export type WebhookEventType =
  | 'post.published'
  | 'post.partial'
  | 'post.failed'
  | 'channel.connected'
  | 'channel.disconnected';

export interface WebhookEndpoint {
  id: number;
  url: string;
  description: string | null;
  /** Event types sent to this endpoint; empty means all of them. */
  events: WebhookEventType[];
  /** Partners only: also send the events of every customer workspace. */
  includeChildWorkspaces: boolean;
  isActive: boolean;
  /**
   * Set when we stopped sending after 20 deliveries in a row failed. Update
   * with `isActive: true` to turn it back on.
   */
  disabledAt: string | null;
  consecutiveFailures: number;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/webhook-endpoints`. */
export interface CreateWebhookEndpointParams {
  /** Public https address. Private and local addresses are refused. */
  url: string;
  /** Omit or send `[]` for every type. */
  events?: WebhookEventType[];
  /** Up to 200 characters. */
  description?: string;
  /** Partners only: also receive every customer workspace's events, while the partnership is active. */
  includeChildWorkspaces?: boolean;
}

/** Body of `PATCH /api/webhook-endpoints/{id}`. */
export interface UpdateWebhookEndpointParams {
  /** Public https address. Private and local addresses are refused. */
  url?: string;
  /** Omit or send `[]` for every type. */
  events?: WebhookEventType[];
  description?: string;
  includeChildWorkspaces?: boolean;
  /** `true` also turns back on an endpoint we stopped after repeated failures. */
  isActive?: boolean;
  /** Issue a new secret (returned as `secret`); the old one stops signing at once. */
  rotateSecret?: true;
}

export interface CreateWebhookEndpointResponse {
  webhookEndpoint: WebhookEndpoint;
  /** The signing secret (`whsec_…`). Shown only here and when rotated: store it. */
  secret: string;
}

export interface UpdateWebhookEndpointResponse {
  webhookEndpoint: WebhookEndpoint;
  /** Only when `rotateSecret` was sent. */
  secret?: string;
}

export type WebhookDeliveryStatus = 'pending' | 'delivered' | 'failed';

export interface WebhookDelivery {
  id: number;
  status: WebhookDeliveryStatus;
  attempts: number;
  responseStatus: number | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  eventId: string;
  eventType: string;
  workspaceId: number;
}

/** Query for `GET /api/webhook-endpoints/{id}/deliveries`. Newest first, last 30 days. */
export interface ListWebhookDeliveriesParams {
  /** 1 to 100 (default 50). */
  limit?: number;
  /** The `nextBefore` of the previous page. */
  before?: number;
}

export interface ListWebhookDeliveriesResponse {
  deliveries: WebhookDelivery[];
  nextBefore: number | null;
}

/** The JSON body of every webhook delivery. */
export interface WebhookEvent<TData = Record<string, unknown>> {
  /**
   * The event's id. The same event delivered twice (a retry or a redelivery)
   * keeps its id, so use it to ignore duplicates.
   */
  id: string;
  /** One of the event types, or `webhook.test` from the test endpoint. */
  type: WebhookEventType | 'webhook.test';
  createdAt: string;
  workspace: {
    id: number;
    /** Your id for the customer, when the event happened in a customer workspace. */
    externalId: string | null;
  };
  /**
   * `post` for post events: `{ id, status, platforms: [{ channelId, platform, status, url, error }] }`.
   * `channel` for channel events: `{ id, platform, accountName, accountType }`.
   */
  data: TData;
}
