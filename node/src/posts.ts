import type { HttpClient } from './client.js';
import type {
  Post,
  ListPostsParams,
  ListPostsResponse,
  CreatePostParams,
  UpdatePostParams,
  PatchPostParams,
  RejectPostParams,
  ApprovePostParams,
  PublishPostResponse,
  RetryPostParams,
  RetryPostResponse,
  PublishStoryParams,
  PublishStoryResponse,
  BulkPostParams,
  BulkPostResponse,
  QueueSlotResponse,
  PostMetricsResponse,
  PostEngagementResponse,
  ReplyToCommentParams,
  ReplyToCommentResponse,
  ModerateCommentParams,
  CommentModerationAction,
} from './types.js';

/**
 * Resource for managing posts.
 *
 * Access via `client.posts`.
 *
 * @example
 * ```typescript
 * const bp = new BulkPublish({ apiKey: 'bp_...' });
 *
 * // List recent posts
 * const { posts } = await bp.posts.list({ limit: 10 });
 *
 * // Create and schedule a post
 * const post = await bp.posts.create({
 *   content: 'Hello world!',
 *   channels: [{ channelId: 1, platform: 'x' }],
 *   status: 'scheduled',
 *   scheduledAt: '2026-04-10T09:00:00Z',
 * });
 * ```
 */
export class PostsResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * List posts with pagination and filters.
   *
   * Ordered newest-first by the timestamp that applies to each post:
   * `publishedAt` if it is live, else `scheduledAt` if it is due, else
   * `createdAt`. A post drafted weeks before it publishes sorts by when it went
   * live, not when it was written.
   *
   * @param params - Filtering and pagination options.
   * @returns Paginated list of posts with relations.
   *
   * @example
   * ```typescript
   * // Get all scheduled posts
   * const { posts, total } = await bp.posts.list({ status: 'scheduled' });
   *
   * // Search posts with pagination
   * const result = await bp.posts.list({
   *   search: 'product launch',
   *   page: 2,
   *   limit: 50,
   * });
   * ```
   */
  list(params?: ListPostsParams): Promise<ListPostsResponse> {
    return this.http.get<ListPostsResponse>('/api/posts', params as Record<string, string>);
  }

  /**
   * Get a single post by ID with all relations (platforms, labels, media, schedule).
   *
   * @param id - The post ID.
   * @returns The full post object with all related data.
   *
   * @example
   * ```typescript
   * const post = await bp.posts.get(42);
   * console.log(post.content, post.postPlatforms);
   * ```
   */
  get(id: number): Promise<Post> {
    return this.http.get<Post>(`/api/posts/${id}`);
  }

  /**
   * Create a new post (draft or scheduled).
   *
   * @param params - Post content, channels, schedule, and options.
   * @returns The created post with platform entries and labels.
   *
   * @example
   * ```typescript
   * // Create a draft post targeting X and LinkedIn
   * const post = await bp.posts.create({
   *   content: 'Big news coming soon!',
   *   channels: [
   *     { channelId: 1, platform: 'x' },
   *     { channelId: 2, platform: 'linkedin' },
   *   ],
   *   status: 'draft',
   * });
   *
   * // Create a scheduled post with media
   * const post = await bp.posts.create({
   *   content: 'Check out our new feature!',
   *   mediaFiles: [uploadedFile.id],
   *   channels: [{ channelId: 1, platform: 'instagram' }],
   *   postFormat: 'reel',
   *   status: 'scheduled',
   *   scheduledAt: '2026-04-10T14:00:00Z',
   *   timezone: 'America/New_York',
   * });
   * ```
   */
  create(params: CreatePostParams): Promise<Post> {
    return this.http.post<Post>('/api/posts', params);
  }

  /**
   * Update an existing post. Only draft, scheduled, failed, or partial posts can be edited.
   *
   * A scheduled post stays held to the scheduling rules when only
   * `scheduledAt` (or `timezone`) is sent: the new time must be in the future,
   * and a move onto another day counts against that day's limit (403
   * `QUOTA_EXCEEDED`). Scheduling onto a disconnected channel new to the post
   * is refused with 400 `CHANNEL_INACTIVE`.
   *
   * @param id - The post ID.
   * @param params - Fields to update. Only provided fields are changed.
   * @returns The updated post with platform entries and labels.
   *
   * @example
   * ```typescript
   * // Update post content and reschedule
   * const updated = await bp.posts.update(42, {
   *   content: 'Updated content!',
   *   scheduledAt: '2026-04-12T10:00:00Z',
   * });
   *
   * // Change target channels
   * const updated = await bp.posts.update(42, {
   *   channels: [{ channelId: 3, platform: 'threads' }],
   * });
   *
   * // Schedule a draft: requires a future scheduledAt and at least one channel
   * const scheduled = await bp.posts.update(42, {
   *   status: 'scheduled',
   *   scheduledAt: '2026-04-12T10:00:00Z',
   * });
   * ```
   */
  update(id: number, params: UpdatePostParams): Promise<Post> {
    return this.http.put<Post>(`/api/posts/${id}`, params);
  }

  /**
   * Change a post's assignee or its repeat-schedule link
   * (`PATCH /api/posts/{id}`). These are not part of `update()`, the full
   * save, so an edit cannot clear a teammate's assignment by accident. Any
   * other field is refused with 400.
   *
   * @param id - The post ID.
   * @param params - `assignedUserId` and/or `recurringScheduleId`; `null` clears either.
   * @returns The updated post.
   *
   * @example
   * ```typescript
   * await bp.posts.patch(42, { assignedUserId: 'user_abc123' });
   * await bp.posts.patch(42, { recurringScheduleId: null }); // detach from its repeat schedule
   * ```
   */
  patch(id: number, params: PatchPostParams): Promise<Post> {
    return this.http.patch<Post>(`/api/posts/${id}`, params);
  }

  /**
   * Delete a post and all its related records (platforms, labels).
   * Also deactivates any linked recurring schedule.
   * This deletes the post from BulkPublish only: anything already published
   * stays live on its network.
   *
   * @param id - The post ID.
   * @returns `{ success: true }` on success.
   *
   * @example
   * ```typescript
   * await bp.posts.delete(42);
   * ```
   */
  delete(id: number): Promise<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`/api/posts/${id}`);
  }

  /**
   * Immediately publish a draft, scheduled, or failed post.
   * The post is queued for publishing and its status changes to 'publishing'.
   *
   * Requires a role with post:publish — contributors get 403 APPROVAL_REQUIRED
   * and must submit the post for approval instead (create/update with
   * `requestApproval`, then a teammate approves). Publishing a pending/rejected
   * post as an approver implicitly approves it.
   *
   * A channel the post would be sent to that is disconnected refuses the
   * request with 400 `CHANNEL_INACTIVE` (`error.channelIds` lists them) and
   * leaves the post untouched: reconnect those accounts, or remove them from
   * the post with `update()`. A channel the post has already gone out on (a
   * partial post being re-sent for its failed channels) is never refused.
   *
   * @param id - The post ID.
   * @returns The post with updated status and platform entries.
   *
   * @example
   * ```typescript
   * // Publish a draft immediately
   * const result = await bp.posts.publish(42);
   * console.log(result.status); // 'publishing'
   * ```
   */
  publish(id: number): Promise<PublishPostResponse> {
    return this.http.post<PublishPostResponse>(`/api/posts/${id}/publish`);
  }

  /**
   * Retry failed platform deliveries for a post.
   * Only platforms that haven't exceeded their max retry count are retried.
   *
   * Platforms in status 'unconfirmed' (the publish request may have reached
   * the platform but its response was lost — the post may already be live)
   * are NOT retried unless `params.republish` is true; without it, a post
   * whose retryable platforms are all unconfirmed fails with a 400 and code
   * `UNCONFIRMED_REQUIRES_REPUBLISH`. Check the account before passing
   * `republish: true` — retrying an unconfirmed platform can duplicate the
   * post.
   *
   * @param id - The post ID.
   * @param params - Optional; pass `{ republish: true }` to also retry
   *   unconfirmed platforms.
   * @returns The post with retry counts.
   *
   * @example
   * ```typescript
   * const result = await bp.posts.retry(42);
   * console.log(`Retried ${result.retriedCount} platforms, skipped ${result.skippedMaxRetries}`);
   *
   * // After confirming on the platform that the post is NOT live:
   * await bp.posts.retry(42, { republish: true });
   * ```
   */
  retry(id: number, params?: RetryPostParams): Promise<RetryPostResponse> {
    return this.http.post<RetryPostResponse>(`/api/posts/${id}/retry`, params);
  }

  /**
   * Approve a pending post. Requires a role with post:approve (owner, admin,
   * approver). Releases a post with approvalStatus 'pending': it publishes at
   * its scheduled time, or immediately if that time passed less than 15
   * minutes ago. If the scheduled time passed more than 15 minutes ago,
   * `whenLate` decides: 'publish' publishes it immediately (status
   * 'publishing'); 'hold' approves it but returns it with status 'draft'
   * (approvalStatus 'approved', scheduledAt unchanged) and the author is
   * notified to choose a new time. Omitted, it follows the post's
   * `publishWhenApproved`: true means 'publish', false means 'hold'. The
   * author is notified in-app either way.
   *
   * Approving sets `publishWhenApproved` to false. Pass the `updatedAt` you
   * reviewed as `ifUnmodifiedSince` so an edit made since then is not
   * approved unseen.
   *
   * Errors: 400 if the post is not awaiting approval, `whenLate` is not
   * 'publish'/'hold' or `ifUnmodifiedSince` is not a timestamp, 403 if the role
   * lacks post:approve, 404 if not found, 409 CONFLICT if the post changed
   * since you loaded it (checked when `ifUnmodifiedSince` is sent) or is no
   * longer awaiting approval — reload it and review again.
   *
   * @param id - The post ID.
   * @param params - Optional `{ whenLate, ifUnmodifiedSince }`.
   * @returns The approved post. Check `status`: 'draft' means it was approved
   *   too late to publish and needs a new time.
   *
   * @example
   * ```typescript
   * // Approve everything in the approval queue
   * const { posts } = await bp.posts.list({ approvalStatus: 'pending' });
   * for (const post of posts) await bp.posts.approve(post.id);
   *
   * // Approve a late post and publish it now rather than sending it back
   * await bp.posts.approve(42, { whenLate: 'publish' });
   *
   * // Approve only the version you reviewed
   * const post = await bp.posts.get(42);
   * await bp.posts.approve(42, { ifUnmodifiedSince: post.updatedAt });
   * ```
   */
  approve(id: number, params?: ApprovePostParams): Promise<Post> {
    return this.http.post<Post>(`/api/posts/${id}/approve`, params);
  }

  /**
   * Reject a pending post. Requires a role with post:approve. The post returns
   * to draft with approvalStatus 'rejected' and the optional reason; the author
   * is notified and can edit + reschedule to resubmit for approval.
   *
   * Rejecting sets `publishWhenApproved` to false.
   *
   * Errors: 400 if the post is not awaiting approval or `ifUnmodifiedSince` is
   * not a timestamp, 403 if the role lacks post:approve, 404 if not found, 409
   * CONFLICT if the post changed since you loaded it (checked when
   * `ifUnmodifiedSince` is sent) or is no longer awaiting approval — reload it
   * and review again.
   *
   * @param id - The post ID.
   * @param params - Optional `{ reason, ifUnmodifiedSince }` (reason max 2000
   *   chars, shown to the author).
   * @returns The rejected post.
   *
   * @example
   * ```typescript
   * await bp.posts.reject(42, { reason: 'Please tone down the CTA.' });
   * ```
   */
  reject(id: number, params?: RejectPostParams): Promise<Post> {
    return this.http.post<Post>(`/api/posts/${id}/reject`, params ?? {});
  }

  /**
   * Get engagement metrics for a post, broken down by platform.
   * Includes the latest snapshot and up to 10 historical data points per platform.
   *
   * @param id - The post ID.
   * @returns Metrics by platform and aggregate totals.
   *
   * @example
   * ```typescript
   * const metrics = await bp.posts.metrics(42);
   * console.log(metrics.totals.impressions, metrics.totals.likes);
   * for (const p of metrics.platforms) {
   *   console.log(p.platform, p.latest?.impressions);
   * }
   * ```
   */
  metrics(id: number): Promise<PostMetricsResponse> {
    return this.http.get<PostMetricsResponse>(`/api/posts/${id}/metrics`);
  }

  /**
   * Publish the post's first media as a story to Facebook or Instagram.
   *
   * @param id - The post ID (must have at least one media file and a matching platform).
   * @param params - Which platform to publish the story on.
   * @returns The story publish result with postId and URL.
   *
   * @example
   * ```typescript
   * const result = await bp.posts.story(42, { platform: 'instagram' });
   * if (result.success) {
   *   console.log('Story published:', result.url);
   * }
   * ```
   */
  story(id: number, params: PublishStoryParams): Promise<PublishStoryResponse> {
    return this.http.post<PublishStoryResponse>(`/api/posts/${id}/story`, params);
  }

  /**
   * Perform bulk actions on multiple posts at once.
   *
   * - `delete` — Delete selected posts.
   * - `retry` — Retry failed/partial posts.
   * - `reschedule` — Reschedule draft/scheduled posts to a new time, which
   *   must be in the future. A draft it would queue that names a disconnected
   *   channel refuses the whole request with 400 `CHANNEL_INACTIVE`; a
   *   channel the draft has already gone out on is not counted.
   *
   * At most 100 `postIds` per call; more is refused with 400
   * `VALIDATION_ERROR`, so send a larger selection in batches of 100.
   *
   * @param params - The action, post IDs (at most 100), and optional scheduledAt.
   * @returns The number of affected posts.
   *
   * @example
   * ```typescript
   * // Bulk delete (from BulkPublish only: published posts stay live on their networks)
   * await bp.posts.bulk({ action: 'delete', postIds: [1, 2, 3] });
   *
   * // Bulk retry failed posts
   * await bp.posts.bulk({ action: 'retry', postIds: [4, 5] });
   *
   * // Bulk reschedule
   * await bp.posts.bulk({
   *   action: 'reschedule',
   *   postIds: [6, 7],
   *   scheduledAt: '2026-04-15T09:00:00Z',
   * });
   * ```
   */
  bulk(params: BulkPostParams): Promise<BulkPostResponse> {
    return this.http.post<BulkPostResponse>('/api/posts/bulk', params);
  }

  /**
   * Get the next available queue slot for scheduling a post.
   * Useful for auto-suggesting optimal publish times.
   *
   * @param timezone - IANA timezone string (default: 'UTC').
   * @param position - `'next'` (default) for the next free slot, `'end'` for the
   *   slot after the last pending scheduled post (the bottom of the queue).
   * @param excludePostId - Leave this post's own slot out of the booked set when
   *   the answer is for rescheduling it.
   * @returns The suggested time slot.
   *
   * @example
   * ```typescript
   * const slot = await bp.posts.queueSlot('America/New_York');
   * console.log('Next available slot:', slot.scheduledAt, slot.dayLabel);
   * const last = await bp.posts.queueSlot('America/New_York', 'end');
   * ```
   */
  queueSlot(timezone?: string, position?: 'next' | 'end', excludePostId?: number): Promise<QueueSlotResponse> {
    return this.http.get<QueueSlotResponse>('/api/posts/queue-slot', { timezone, position, excludePostId });
  }

  /**
   * Create (or return) the post's read-only review link. Anyone with the URL
   * can open it without signing in. `{ regenerate: true }` mints a new token
   * and kills the old link.
   */
  share(id: number, params?: { regenerate?: boolean }): Promise<{ shareToken: string; url: string; created: boolean }> {
    return this.http.post(`/api/posts/${id}/share`, params ?? {});
  }

  /** Revoke the post's review link. Idempotent. */
  unshare(id: number): Promise<{ success: boolean; revoked: boolean }> {
    return this.http.delete(`/api/posts/${id}/share`);
  }

  /**
   * Who commented on and reacted to a published post, per channel, read live
   * from each platform. Each entry's `postPlatformId` and a comment's `id` are
   * what `replyToComment` and `moderateComment` take.
   *
   * @param id - The post ID.
   * @param params - Optional `{ commentsLimit, reactionsLimit }`.
   */
  engagement(id: number, params?: { commentsLimit?: number; reactionsLimit?: number }): Promise<PostEngagementResponse> {
    return this.http.get<PostEngagementResponse>(`/api/posts/${id}/engagement`, params);
  }

  /**
   * Post a public reply to a comment, immediately, as the channel the post was
   * published to. It cannot be taken back from here.
   *
   * Throws 403 `FEATURE_DISABLED` (`feature: 'comments_inbox'`) until comment
   * replies are available to the account, and 409 `RECONNECT_REQUIRED` when
   * the channel must be reconnected. OAuth tokens need `inbox:write` (or
   * `full`); `posts:write` does not cover it.
   *
   * @example
   * ```typescript
   * const { platforms } = await bp.posts.engagement(42);
   * const p = platforms[0];
   * const c = p.engagement!.comments[0];
   * await bp.posts.replyToComment(42, { postPlatformId: p.postPlatformId!, commentId: c.id, text: 'Thank you!' });
   * ```
   */
  replyToComment(id: number, params: ReplyToCommentParams): Promise<ReplyToCommentResponse> {
    return this.http.post<ReplyToCommentResponse>(`/api/posts/${id}/comments/reply`, params);
  }

  /**
   * Like, unlike, hide, unhide or delete a comment on the platform, as the
   * channel the post was published to. `delete` is permanent and needs a role
   * that can publish. Supported actions per channel are in the engagement
   * entry's `commentActions` (Threads: `hide`/`unhide`; Facebook: `hide`/`unhide`/`delete`).
   * A comment hidden on Threads or Facebook comes back with `hidden: true`.
   */
  moderateComment(id: number, params: ModerateCommentParams): Promise<{ success: boolean; action: CommentModerationAction }> {
    return this.http.post(`/api/posts/${id}/comments/moderate`, params);
  }
}
