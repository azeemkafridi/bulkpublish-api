# Scheduling

BulkPublish supports three ways to time your posts: immediate publishing, one-time scheduling, and recurring schedules.

## Creating a Scheduled Post

Set `status` to `"scheduled"` and provide a `scheduledAt` timestamp in ISO 8601 format:

```bash
curl -X POST https://app.bulkpublish.com/api/posts \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Coming soon!",
    "channels": [{"channelId": 1, "platform": "x"}],
    "status": "scheduled",
    "scheduledAt": "2026-04-10T14:00:00Z",
    "timezone": "America/New_York"
  }'
```

**Python**

```python
post = client.posts.create(
    content="Coming soon!",
    channels=[{"channelId": 1, "platform": "x"}],
    status="scheduled",
    scheduledAt="2026-04-10T14:00:00Z",
    timezone="America/New_York",
)
```

**Node.js**

```javascript
const post = await client.posts.create({
  content: "Coming soon!",
  channels: [{ channelId: 1, platform: "x" }],
  status: "scheduled",
  scheduledAt: "2026-04-10T14:00:00Z",
  timezone: "America/New_York",
});
```

### Key Points

- `scheduledAt` must be a valid ISO 8601 datetime string (e.g., `2026-04-10T14:00:00Z`)
- `timezone` is optional and defaults to `"UTC"`. Use IANA timezone names like `"America/New_York"`, `"Europe/London"`, `"Asia/Tokyo"`
- If `scheduledAt` is in the past or is the current time, the post is queued for immediate publishing
- Scheduled posts enter the `"scheduled"` status and transition to `"publishing"` at their scheduled time

### Scheduling Without a Specific Time

If you set `status` to `"draft"`, the post is saved but not queued. You can publish it later by calling:

```bash
curl -X POST https://app.bulkpublish.com/api/posts/POST_ID/publish \
  -H "Authorization: Bearer bp_your_key_here"
```

If a channel the post would be sent to is disconnected, publishing is refused with `400 CHANNEL_INACTIVE` (`error.channelIds` lists them) and the post is left untouched. Reconnect those accounts, or remove them from the post with `PUT /api/posts/:id`. A channel the post has already gone out on (a `partial` post being re-sent for its failed channels) is never refused.

### Moving a Post Between Draft and Scheduled

You can move an existing post between the two states with `PUT /api/posts/:id` by sending a `status` field:

```bash
# Schedule a draft (requires a future scheduledAt and at least one channel)
curl -X PUT https://app.bulkpublish.com/api/posts/POST_ID \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{ "status": "scheduled", "scheduledAt": "2026-04-15T10:00:00Z" }'

# Unschedule (back to draft)
curl -X PUT https://app.bulkpublish.com/api/posts/POST_ID \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{ "status": "draft" }'
```

`status` accepts only `"draft"` or `"scheduled"` (any other value is rejected). Setting `"scheduled"` requires a future `scheduledAt` (in the request or already stored) and at least one channel. Omit `status` to leave it unchanged. To publish immediately, use `POST /api/posts/:id/publish` instead.

A post that stays scheduled is held to the same rules when only `scheduledAt` (or `timezone`) is sent: a new time must be in the future (a past or cleared time on a scheduled post is rejected with `400 VALIDATION_ERROR`, whether or not `status` is sent), and moving it onto another day counts against that day's limit (`403 QUOTA_EXCEEDED`). An edit that leaves the time alone is not refused for it.

Scheduling onto a disconnected channel is refused with `400 CHANNEL_INACTIVE`, and `error.channelIds` lists the channels concerned. This applies to a channel that is new to the post, or to any channel when a draft is being scheduled; a scheduled post may keep a channel that disconnected after it was scheduled, and a draft may name one. Reconnect the account, or leave it out.

`POST /api/posts/bulk` with `"action": "reschedule"` refuses a `scheduledAt` that is not in the future (`400`). If it would move a draft that names a disconnected channel into the queue, the whole request is refused with `400 CHANNEL_INACTIVE` (`error.channelIds` and `error.postIds` list them) and nothing is changed; posts already scheduled keep their channels, and a channel a draft has already gone out on (a `partial` post saved back as a draft) is never refused.

### Reading the Queue

`GET /api/posts` sorts newest-first by default, which is the wrong end of the
list for a queue: with a `limit`, it hands back the posts scheduled FURTHEST
out. Pass `order=asc` for what goes out next.

```bash
# The next five posts due
curl "https://app.bulkpublish.com/api/posts?status=scheduled&order=asc&limit=5" \
  -H "Authorization: Bearer bp_your_key_here"
```

`status` must be one of the post statuses (`draft`, `scheduled`, `publishing`,
`published`, `processing`, `partial`, `failed`); anything else answers `400`.
Team approval is a **separate axis** — a post can be `scheduled` and awaiting
review at the same time — so find the review queue with `approvalStatus=pending`,
never with a status value.

## Team Approval Flow

Posts carry an `approvalStatus` (`none` (default) | `pending` | `approved` | `rejected`), orthogonal to `status`. `pending` and `rejected` posts do not publish, even when they are scheduled and overdue.

- **Requesting approval** — pass `"requestApproval": true` on `POST /api/posts` or `PUT /api/posts/:id` to hold a scheduled post for team approval (`approvalStatus` becomes `"pending"`). Approval applies only to scheduled posts: a post saved as a `"draft"` ignores `requestApproval` and comes back with `approvalStatus` `"none"`. For API keys belonging to members whose role lacks `post:publish` (contributors), this is **forced server-side** regardless of the flag — their scheduled posts always land in the approval queue. Those keys also get `403 APPROVAL_REQUIRED` from `POST /api/posts/:id/publish`.
- **"Publish now" with approval** — someone who needs approval publishes now by scheduling the post for now with `requestApproval` (or a contributor key) and `"publishWhenApproved": true`. The post then goes out as soon as it is approved, however late that is. `publishWhenApproved` (boolean, default `false`) is stored only while the post is `pending` (approving or rejecting clears it, and a post entering review again starts from `false`), and every post response includes it. On `PUT`, an explicit value wins; omitted, it is kept, except that sending a different `scheduledAt` clears it.
- **The approval queue** — `GET /api/posts?approvalStatus=pending`.
- **Approving** — `POST /api/posts/:id/approve` (requires a role with `post:approve`: owner, admin, approver). Releases the post: it publishes at its scheduled time, or immediately if that time passed less than 15 minutes ago. If the scheduled time passed more than 15 minutes ago, the optional body `{ "whenLate": "publish" | "hold" }` decides: `"publish"` publishes it immediately (`status` `"publishing"`); `"hold"` approves it but does not publish it: it comes back with `status` `"draft"` (`approvalStatus` `"approved"`, `scheduledAt` unchanged) and the author is notified to choose a new time. Without `whenLate`, the post's `publishWhenApproved` decides (`true` = publish, `false` = hold). `whenLate` has no effect when the time is still ahead or passed less than 15 minutes ago; any other value returns `400`. Publishing a pending/rejected post as an approver implicitly approves it.
- **Rejecting** — `POST /api/posts/:id/reject` with an optional JSON body `{ "reason": "..." }` (max 2000 chars). The post returns to draft with `approvalStatus` `"rejected"` and the reason; the author is notified and can edit + reschedule to resubmit.

Both endpoints also accept an optional `ifUnmodifiedSince`: the post's `updatedAt` as you reviewed it. When sent, the call only succeeds on that exact version, so an edit made after you loaded the post is never approved (and published) unseen. Both set `publishWhenApproved` to `false`.

Both endpoints return the post on 200, `400` if the post is not awaiting approval, `ifUnmodifiedSince` is not a timestamp, or (on approve) `whenLate` is not `publish`/`hold`, `403` if the role lacks `post:approve`, `404` if not found, and `409` if the post changed since you loaded it (checked when `ifUnmodifiedSince` is sent; `error.updatedAt` carries the current value) or is no longer awaiting approval — reload it and review again.

### Gating automated sources

Approval is not limited to posts you create by hand — the two automated post sources can be gated too, so nothing they generate goes out unreviewed:

- **Recurring schedules** — pass `"requireApproval": true` on `POST /api/schedules` or `PUT /api/schedules/:id` (default `false`; the flag is also returned on the schedule object). Every occurrence the schedule generates lands with `approvalStatus` `"pending"` and does not publish until an approver releases it via `POST /api/posts/:id/approve`. Toggling the flag affects future occurrences only — already-generated posts keep the status they were created with.

  For a key whose role lacks `post:publish` (contributors), `requireApproval` is **forced to `true` server-side** on create and on every update, whatever the request sends and even when it omits the field. Editing a schedule somebody else created without approval therefore converts it to a moderated one; an approver can turn it back off. The same rule the single-post `requestApproval` flag already follows: a member who cannot publish one post cannot own an automation that publishes without review.
- **RSS autopost feeds** — pass `"requireApproval": true` on `POST /api/rss-feeds` or `PUT /api/rss-feeds/:id` (default `false`). Items auto-published from the feed land as `approvalStatus` `"pending"` and wait for approval. Only meaningful when `mode` is `"publish"`: draft items never publish on their own, and a feed force-demoted to draft by the plan gate (Free is draft-only) stays ungated. Forced to `true` for roles without `post:publish` in exactly the same way as recurring schedules, on create and on every update.
- **Posts with `repeatSchedule`** — creating an approval-gated post (via `requestApproval`, or automatically for a contributor key) that also carries a `repeatSchedule` propagates the gate onto the recurring schedule it creates, so all future occurrences are held too. Editing such a post keeps the schedule's gate in step.

## Queue Slots

The queue is workspace-wide: it follows your queue settings, not one channel. Ask for the next free slot in a timezone:

```bash
curl "https://app.bulkpublish.com/api/posts/queue-slot?timezone=America/New_York" \
  -H "Authorization: Bearer bp_your_key_here"
```

The response is `{ "scheduledAt": "<ISO 8601>", "dayLabel": "Today" }`. `timezone` defaults to UTC and sets which day counts as today. Add `&position=end` for the slot after the last scheduled post (the bottom of the queue), and `&excludePostId=<id>` to leave a post's own slot out when you are rescheduling it. Then create or update the post with `status: "scheduled"` and the returned `scheduledAt`.

## Recurring Schedules

Recurring schedules automatically create and publish posts on a repeating basis. This is useful for evergreen content, regular updates, or social media calendars.

### Frequencies

| Frequency | Description |
|-----------|-------------|
| `daily` | Every day at the specified time |
| `weekly` | Every week on a specific day |
| `biweekly` | Every two weeks on a specific day |
| `monthly` | On a specific day of the month |

### Creating a Recurring Schedule

**Standalone schedule (POST /api/schedules)**

```bash
curl -X POST https://app.bulkpublish.com/api/schedules \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Weekly product update",
    "frequency": "weekly",
    "dayOfWeek": 1,
    "timeOfDay": "10:00",
    "timezone": "America/New_York",
    "channelIds": [1, 2, 3],
    "contentTemplate": "Here is our weekly product update!"
  }'
```

**Inline with a post (POST /api/posts)**

You can attach a recurring schedule when creating a post by including `repeatSchedule`:

```json
{
  "content": "Weekly tip: use keyboard shortcuts!",
  "channels": [{"channelId": 1, "platform": "x"}],
  "status": "scheduled",
  "scheduledAt": "2026-04-10T10:00:00Z",
  "repeatSchedule": {
    "frequency": "weekly",
    "daysOfWeek": [1],
    "timeOfDay": "10:00",
    "timezone": "America/New_York"
  }
}
```

The post at `scheduledAt` is the first one, and the schedule starts with the next occurrence after it. Without a `scheduledAt`, it starts at the next occurrence from now.

### Schedule Parameters

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Human-readable name for the schedule |
| `frequency` | string | `daily`, `weekly`, `biweekly`, or `monthly` |
| `dayOfWeek` | number | Day of week (0 = Sunday, 6 = Saturday). Required for `weekly` and `biweekly` |
| `dayOfMonth` | number | Day of month (1-31). Required for `monthly` |
| `timeOfDay` | string | Time in `HH:MM` 24-hour format (e.g., `"14:30"`) |
| `timezone` | string | IANA timezone name (defaults to `"UTC"`) |
| `channelIds` | number[] | Channel IDs to publish to |
| `contentTemplate` | string | Post content |
| `platformContent` | object | Optional. A platform's own caption for every post the schedule creates, e.g. `{"x": "Short version"}`. A platform not listed gets `contentTemplate`. Not used by a thread. Lengths are not checked when you save: a caption over its platform's limit fails when the post publishes. On update it replaces the stored object (not merged); `{}` removes every caption; omit to keep it |
| `labelIds` | number[] | Optional. IDs of post labels (`GET /api/labels?type=post`) put on every post the schedule creates. A label that is not a post label of your organization is refused with 403. A label deleted later is left off. On update it replaces the stored list; `[]` removes every label; omit to keep it |
| `linkTrackingOverride` | boolean \| null | Optional. Link tracking for every post the schedule creates: `true` shortens and counts links, `false` publishes them as written, `null` (default) follows your organization's setting |
| `autoPlugEnabled`, `autoPlugText`, `autoPlugThreshold` | boolean, string, integer | Optional. Comment `autoPlugText` on each post once it reaches `autoPlugThreshold` likes (default: 50) |
| `autoRepostEnabled`, `autoRepostThreshold` | boolean, integer | Optional. Repost each post once it reaches `autoRepostThreshold` likes (default: 100) |
| `mediaFileIds` | number[] | Optional media to attach |
| `platformMediaFileIds` | object | Optional. Which of `mediaFileIds` each platform gets on every run, e.g. `{"x": [12], "linkedin": []}`. A platform not listed gets all of them; an empty list posts it without media; every id must also be in `mediaFileIds`. See [Per-Platform Media](platforms.md#per-platform-media) |
| `isActive` | boolean | Whether the schedule is active (default: `true`) |

### Managing Schedules

**List schedules**

Newest first, at most 500 (a workspace with more gets the 500 most recently created).

```bash
curl https://app.bulkpublish.com/api/schedules \
  -H "Authorization: Bearer bp_your_key_here"
```

**Get one schedule**

Same shape as a list item; 404 if it does not exist or belongs to another workspace.

```bash
curl https://app.bulkpublish.com/api/schedules/SCHEDULE_ID \
  -H "Authorization: Bearer bp_your_key_here"
```

**Update a schedule**

```bash
curl -X PUT https://app.bulkpublish.com/api/schedules/SCHEDULE_ID \
  -H "Authorization: Bearer bp_your_key_here" \
  -H "Content-Type: application/json" \
  -d '{"isActive": false}'
```

**Delete a schedule**

```bash
curl -X DELETE https://app.bulkpublish.com/api/schedules/SCHEDULE_ID \
  -H "Authorization: Bearer bp_your_key_here"
```

### Recurring Schedule Limits

| Plan | Recurring Schedules |
|------|-------------------|
| Free | Not available |
| Pro | 10 |
| Business | Unlimited |

## Timezone Handling

- All timestamps stored internally are in UTC
- The `timezone` field is used for display and for calculating recurring schedule run times
- When `scheduledAt` includes a timezone offset (e.g., `2026-04-10T14:00:00-04:00`), it is correctly interpreted regardless of the `timezone` field
- When `scheduledAt` ends in `Z`, it is treated as UTC
- The `timezone` field affects recurring schedule calculations -- "every day at 10:00 America/New_York" correctly adjusts for DST changes

### Common Timezone Examples

| Timezone | UTC Offset |
|----------|-----------|
| `America/New_York` | UTC-5 / UTC-4 (DST) |
| `America/Los_Angeles` | UTC-8 / UTC-7 (DST) |
| `Europe/London` | UTC+0 / UTC+1 (BST) |
| `Europe/Berlin` | UTC+1 / UTC+2 (CEST) |
| `Asia/Tokyo` | UTC+9 |
| `Australia/Sydney` | UTC+10 / UTC+11 (AEDT) |
| `UTC` | UTC+0 |
