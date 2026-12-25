import type { HttpClient } from './client.js';

/**
 * Filters shared by every analytics endpoint (added 2026-09-03). All optional;
 * a post must match every filter that is set.
 */
export interface AnalyticsFilterParams {
  /** Comma-separated channel ids, e.g. `'12,15'`. Only post_platform rows on these channels count. */
  channelIds?: string;
  /** Comma-separated platform keys, e.g. `'x,linkedin'`. Unknown keys are ignored. */
  platforms?: string;
  /** Comma-separated label ids; a post matches when it carries ANY of them. */
  labelIds?: string;
  /** `'post'` (single) or `'thread'`. */
  postFormat?: 'post' | 'thread';
  /** `'text'` (no media), `'image'` or `'video'`, by the post's first media file. */
  mediaType?: 'text' | 'image' | 'video';
  /**
   * Comma-separated post types each destination was published as: `post`,
   * `video`, `reel`, `short`, `story`, `spotlight`, `carousel`, `thread`,
   * `poll`, `article`, `document`, `event`, `offer`, `repost` or `unknown`
   * (e.g. `'reel,story'`). Unknown values are ignored.
   */
  postTypes?: string;
  /**
   * Set to `'1'` to also compute the equal-length window immediately before
   * `from`. The response then carries `previous` (same totals for that window)
   * and `previousWindow` (`{from, to, days, available}`). `previous` is `null`
   * when the earlier window would reach past the 30-day retention floor — in
   * practice comparison works for windows of 15 days or fewer.
   */
  compare?: '1';
}

export interface AnalyticsSummaryParams extends AnalyticsFilterParams {
  from?: string;
  to?: string;
  /**
   * IANA timezone (e.g. `'Asia/Karachi'`) for day boundaries and per-day
   * bucketing. Default `'UTC'`; an unrecognised name falls back to UTC.
   */
  tz?: string;
  /** Legacy single-channel filter; equivalent to `channelIds`. */
  channelId?: number;
}

export type AnalyticsRankField =
  | 'impressions' | 'reach' | 'likes' | 'comments' | 'shares' | 'saves'
  | 'clicks' | 'videoViews' | 'linkClicks' | 'engagements' | 'engagementRate';

export interface EngagementParams extends AnalyticsFilterParams {
  from?: string;
  to?: string;
  /**
   * IANA timezone (e.g. `'Asia/Karachi'`) that sets where each day of
   * `from`..`to` starts and ends, and how `byDay` is bucketed. Default `'UTC'`.
   * Pass the same zone to {@link summary} so the two agree. An unknown zone is
   * a 400.
   */
  tz?: string;
  /** Legacy single-channel filter; equivalent to `channelIds`. */
  channelId?: number;
  /**
   * @deprecated The server has never read this. `byDay` is always daily
   * buckets; passing `'week'` or `'month'` silently returned daily data.
   * Aggregate client-side. This field is kept only so existing builds keep
   * compiling and will be removed in the next major.
   */
  groupBy?: 'day' | 'week' | 'month';
  /**
   * Set to `'1'` to return only the ranked `topPosts` leaderboard; `allPosts`
   * comes back empty.
   */
  top?: '1';
  /**
   * Sort field for `allPosts`. `engagements` = likes + comments + shares +
   * clicks; `linkClicks` sorts by bulkpubli.sh short-link click count;
   * `engagementRate` by the post-level rate. Default: `'date'`.
   */
  sort?: 'date' | AnalyticsRankField;
  /** Sort direction for `allPosts`. Default: `'desc'`. */
  order?: 'asc' | 'desc';
  /** Metric `topPosts` is ranked by. Default: `'impressions'`. */
  topBy?: AnalyticsRankField;
  /** `'desc'` (default) for the best posts, `'asc'` for the worst. */
  topOrder?: 'asc' | 'desc';
  /**
   * Set to `'1'` to include `postTimes` — one `{t, e, i}` (publish instant,
   * engagements, impressions) per published post_platform, up to 5000, for
   * engagement-weighted best-time-to-post views.
   */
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
}

export interface AccountMetricsParams {
  /** Legacy single-channel filter; equivalent to `channelIds`. */
  channelId?: number;
  /** Comma-separated channel ids. */
  channelIds?: string;
  /** Comma-separated platform keys. */
  platforms?: string;
  /** Start date (YYYY-MM-DD), default 30 days ago; dates earlier than 30 days before today are raised to that date. */
  from?: string;
  /** End date (YYYY-MM-DD), default today. */
  to?: string;
}

export interface PostHistoryParams {
  /** The post id. */
  postId: number;
}

export interface LinksParams extends Omit<AnalyticsFilterParams, 'compare'> {
  from: string;
  to: string;
  /**
   * IANA timezone (e.g. `'Asia/Karachi'`) that sets where each day of
   * `from`..`to` starts and ends. Default `'UTC'`. An unknown zone is a 400.
   */
  tz?: string;
  /**
   * Set to `'1'` to also return `previous` (`totalClicks`, `totalLinks`) for
   * the equal-length window before `from`, plus `previousWindow`. `previous` is
   * `null` unless that window falls inside the 30-day statistics limit, i.e.
   * for ranges of 15 days or fewer.
   */
  compare?: '1';
}

/**
 * Access analytics and engagement data across your connected channels.
 *
 * @example
 * ```ts
 * const summary = await bp.analytics.summary({ from: '2026-04-01', to: '2026-04-08' });
 * const engagement = await bp.analytics.engagement({ from: '2026-04-01', to: '2026-04-08' });
 * ```
 */
export class AnalyticsResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Get an analytics summary (impressions, engagement, followers) for a date range.
   *
   * @example
   * ```ts
   * const data = await bp.analytics.summary({
   *   from: '2026-04-01',
   *   to: '2026-04-08',
   *   channelId: 5, // optional — filter to one channel
   * });
   * console.log(data.impressions, data.engagementRate);
   * ```
   */
  async summary(params?: AnalyticsSummaryParams): Promise<any> {
    return this.http.get('/api/analytics/summary', params as Record<string, string | number | undefined>);
  }

  /**
   * Get engagement data grouped by time period.
   *
   * All figures come from the stored metrics snapshot — not a live read of the
   * platform. A post is read every hour in its first day, then every 6 hours
   * to day 3, every 12 hours to day 7 and daily to day 30 (or on demand via
   * {@link refresh}, for the posts that are due).
   *
   * The response's `unmeasuredPlatforms` lists platforms in the window that
   * cannot report per-post metrics: Google Business and Telegram have no
   * readable metrics API, Tumblr reports only a combined note count that
   * cannot be split, and LinkedIn exposes share statistics only for
   * organization pages (personal/profile channels never report). Those posts are still counted, with zeroes — so a zero for one of
   * these platforms means "not reported", not "measured zero". The same signal
   * appears per entry as `platformMetrics[].metricsSupported`.
   *
   * Support is also per-METRIC, not just per-platform. `metricSupport` maps each
   * platform in the window to the metric keys its API can actually report; every
   * other key is stored as 0 because the platform has no such field. X reports
   * impressions/likes/comments/shares/saves — saves via bookmarks (never
   * reach, clicks or video views); Bluesky and Mastodon report no impressions,
   * so their engagement rate is always 0 — though Bluesky does report `saves`,
   * via bookmarks; Pinterest reports no reach; YouTube reports no shares or
   * reach; Discord reports likes (reaction counts) and comments (thread replies).
   * `supportedTotals` is the union across the window — a `total*` field whose key
   * is absent there should be shown as "not available", never as 0.
   * `partialTotals` maps a supported key to the platforms that do NOT report it,
   * and `conditionalMetrics` flags supported-but-permission-gated metrics
   * (Facebook's insights need `read_insights`). Each post's `platformMetrics`
   * entries carry the same list as `supportedMetrics`.
   *
   * `metricsDisabledChannels` lists channels whose metrics sync is switched off,
   * so their posts contribute zeroes. X is the only such platform today: its
   * reads are billed, so sync is opt-in per channel and each post is read 1, 3,
   * 7 and 14 days after it is published —
   * {@link refresh} will not produce X figures for a channel that hasn't opted in.
   *
   * Filters (`channelIds`, `platforms`, `labelIds`, `postFormat`, `mediaType`,
   * `postTypes`) narrow every figure in the response; `compare: '1'` adds `previous` /
   * `previousWindow` for the equal-length window before `from` (available for
   * windows of 15 days or fewer). `byDay[]` carries every metric plus a
   * per-platform `platforms` breakdown; `byChannel[]` totals per channel;
   * each post carries `engagements`, `reach`, `postFormat`, `mediaType` and
   * `labels[]`.
   *
   * @example
   * ```ts
   * const data = await bp.analytics.engagement({
   *   from: '2026-04-01',
   *   to: '2026-04-08',
   *   platforms: 'x,linkedin',
   *   compare: '1',
   * });
   * ```
   */
  async engagement(params?: EngagementParams): Promise<any> {
    return this.http.get('/api/analytics/engagement', params as Record<string, string | number | undefined>);
  }

  /**
   * Refresh analytics data from connected platforms.
   *
   * @example
   * ```ts
   * await bp.analytics.refresh();
   * ```
   */
  async refresh(): Promise<any> {
    return this.http.post('/api/analytics/refresh');
  }

  /**
   * Get account-level metrics for a specific channel.
   *
   * @example
   * ```ts
   * const metrics = await bp.analytics.account({ channelId: 5 });
   * console.log(metrics.followers, metrics.following);
   * ```
   */
  async account(params: AccountMetricsParams = {}): Promise<any> {
    return this.http.get('/api/analytics/account', params as Record<string, string | number | undefined>);
  }

  /**
   * The metrics snapshots stored for one post, per platform, oldest first —
   * the series behind a "since publish" trend. A snapshot is taken each time
   * a post's metrics are read, which depends on its age: hourly in its first
   * day, every 6 hours to day 3, every 12 hours to day 7, then daily to day 30.
   * LinkedIn Pages follow the same schedule within LinkedIn's daily limit (new
   * posts first); X channels that opted in are read at 1, 3, 7 and 14 days. A
   * refresh from the Analytics page adds one as well. At most one snapshot per destination per hour is returned (the
   * latest in that hour), so a series holds at most about 770 points.
   * Snapshots older than the 30-day retention floor are excluded.
   *
   * @example
   * ```ts
   * const { series } = await bp.analytics.postHistory({ postId: 123 });
   * for (const s of series) console.log(s.platform, s.points.map((p) => p.impressions));
   * ```
   */
  async postHistory(params: PostHistoryParams): Promise<any> {
    return this.http.get('/api/analytics/post-history', { postId: params.postId });
  }

  /**
   * Tracked-link performance: every bulkpubli.sh short link minted for a post
   * published in the window, with its click count. Clicks are measured by
   * BulkPublish's own redirector (bots and link previews excluded), so they
   * exist on every network. Totals sync every 15 minutes; referrer and country
   * splits are not stored. Empty for organizations without Link Tracking.
   *
   * `links` holds at most the 2000 most-clicked links; `totalClicks` and
   * `totalLinks` always count every tracked link in the window, so
   * `totalLinks > links.length` means the list was capped.
   *
   * @example
   * ```ts
   * const { totalClicks, links } = await bp.analytics.links({ from: '2026-08-01', to: '2026-08-31' });
   * ```
   */
  async links(params: LinksParams): Promise<any> {
    return this.http.get('/api/analytics/links', params as unknown as Record<string, string | number | undefined>);
  }
}
