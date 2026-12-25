---
name: recurring-posts
description: Set up and manage BulkPublish posts that repeat on a schedule, daily, weekly, every two weeks or monthly, and pause, change or stop them. Use when the user wants evergreen content, a weekly series or any post that repeats.
profiles: core, full
---

# BulkPublish — Recurring Posts

<<<full:
Two ways to repeat, both shown on the Repeat Posts page of the app:

| Way | Use when |
|---|---|
| `create_post` with `repeatSchedule` | One post the user has written should go out again and again |
| `create_schedule` | A rule that creates a new post from a template on every run |
||| core:
A repeating post is a `create_post` with `repeatSchedule`. It shows on the
Repeat Posts page of the app, which is also where it is paused, changed or
stopped.
>>>

Work in the user's timezone (an IANA name such as `America/New_York`), and read
the cadence back in plain words ("every Monday and Thursday at 09:00 New York
time") before creating anything.

## create_post with repeatSchedule

`repeatSchedule` = `{frequency, daysOfWeek, dayOfMonth, timeOfDay, timezone}`:
`frequency` is `daily`, `weekly`, `biweekly` or `monthly`; `daysOfWeek` (0 =
Sunday … 6 = Saturday) for weekly and biweekly; `dayOfMonth` for monthly;
`timeOfDay` as `"HH:MM"`. Send it with `status: "scheduled"` and the first
`scheduledAt`.

<<<full:
## create_schedule

`name`, `channelIds`, `frequency` (`daily`, `weekly`, `biweekly`, `monthly`),
`timeOfDay` (`"HH:MM"`, 24h), `dayOfWeek` (0 = Sunday … 6 = Saturday) for
weekly and biweekly, `dayOfMonth` (1-31) for monthly, `contentTemplate`,
`mediaFileIds` (reused on every run), `platformMediaFileIds` (which of those
files each platform gets, e.g. `{"x": [12]}`; a platform not listed gets all
of them), `platformContent` (a platform's own caption, e.g.
`{"x": "Short version"}`; a platform not listed gets `contentTemplate`; not
used by a thread; lengths are checked when the post publishes), `labelIds`
(post labels from `list_labels`, put on every post; another organization's or a
non-post label is refused), `timezone` (default UTC), `isActive`
(default true), and `requireApproval` to hold every generated post for a
teammate (forced on for a member who cannot publish).

Call `list_schedules` first to avoid duplicates. A post exists only once a run
fires; it carries `recurringScheduleId`.

## Managing schedules

- `list_schedules` (newest first, up to 500): name, timing, accounts, active or
  paused, and `nextRunAt`.
- Pause or resume with `update_schedule` `isActive`; change timing, text, media
  or approval with `update_schedule` (the next run is recomputed). Sending
  `platformContent` or `labelIds` replaces what is stored, so send everything
  to keep; `{}` and `[]` clear them.
- `delete_schedule` stops it for good; posts it already made stay.
- `list_posts` with `recurring` lists the posts schedules made.

>>>

Deleting any post a schedule made (`delete_post`) also switches that schedule
off. To skip one occurrence, set that post to `draft` with `update_post`.

Media on a repeating post is always kept in the library, even when
`deleteMediaAfterPublish` is set.
