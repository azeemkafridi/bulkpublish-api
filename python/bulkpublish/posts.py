"""
Posts resource for the BulkPublish SDK.

Provides methods to create, read, update, delete, publish, and manage
social-media posts through the BulkPublish API.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Dict, List, Literal, Optional, Sequence

if TYPE_CHECKING:
    from .client import _BaseClient

from .types import BulkOperationResult, Post, PostList, PostMetrics, QueueSlot

# Marks a keyword argument the caller did not pass, where ``None`` is a real
# value (it clears the field) and so cannot mean "leave unchanged".
_UNSET: Any = object()


class PostsResource:
    """Operations on social-media posts.

    Access via ``client.posts``:

    Example::

        bp = BulkPublish("bp_key")
        posts = bp.posts.list(status="published", limit=5)
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    # -- List -----------------------------------------------------------------

    def list(
        self,
        *,
        status: Optional[str] = None,
        search: Optional[str] = None,
        page: Optional[int] = None,
        limit: Optional[int] = None,
        channel_id: Optional[str] = None,
        label_id: Optional[str] = None,
        label_ids: Optional[List[str]] = None,
        label_mode: Optional[str] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        sort_by: Optional[str] = None,
        sort_order: Optional[str] = None,
        approval_status: Optional[str] = None,
        order: Optional[str] = None,
        scheduled_from: Optional[str] = None,
        scheduled_to: Optional[str] = None,
        recurring: Optional[bool] = None,
        assigned_to: Optional[str] = None,
    ) -> PostList:
        """List posts with optional filtering and pagination.

        Ordered by the timestamp that applies to each post: ``published_at`` if
        it is live, else ``scheduled_at`` if it is due, else ``created_at``. A
        post drafted weeks before it publishes sorts by when it went live, not
        when it was written.

        Newest-first by default. Pass ``order="asc"`` for earliest-first, which
        is what you want to read what is coming NEXT — combined with ``limit``,
        the default returns the posts scheduled FURTHEST out, not the soonest.

        Args:
            status: Filter by status (``"draft"``, ``"scheduled"``,
                ``"published"``, ``"failed"``).
            search: Full-text search across post content.
            page: Page number (1-based).
            limit: Results per page (default 20, max 100).
            channel_id: Filter to a specific channel.
            label_id: Filter by a single label ID.
            label_ids: Filter by multiple label IDs.
            label_mode: How to combine label_ids — ``"any"`` or ``"all"``.
            from_date: ISO-8601 start date filter.
            to_date: ISO-8601 end date filter.
            sort_by: Deprecated and ignored. The sort field is not selectable;
                posts always order by the timestamp described above. Sending it
                changed nothing, and the server never read it.
            sort_order: Deprecated alias for ``order``. Previously sent as
                ``sortOrder``, which the server does not read, so it silently
                did nothing; it is now forwarded as ``order``.
            approval_status: Filter by team approval state — one of ``"none"``,
                ``"pending"``, ``"approved"``, ``"rejected"`` (e.g.
                ``"pending"`` for the approval queue).
            order: ``"desc"`` (default, newest first) or ``"asc"`` (earliest
                first).
            scheduled_from: Only posts scheduled on or after this date
                (``YYYY-MM-DD``).
            scheduled_to: Only posts scheduled on or before this date
                (``YYYY-MM-DD``).
            recurring: ``True`` to return only posts that belong to a repeat
                schedule.
            assigned_to: Filter by assignee: a user id, ``"me"`` for the
                caller, or ``"unassigned"`` for posts nobody has taken.
                Orthogonal to ``status``: a post can be scheduled and assigned.

        Returns:
            A dict with ``posts``, ``total``, ``page``, ``limit``, and
            ``totalPages`` keys.

        Example::

            # Fetch the 10 scheduled posts that go out NEXT
            result = bp.posts.list(status="scheduled", limit=10, order="asc")
            for post in result["posts"]:
                print(post["content"][:80], post["scheduledAt"])

            # Search posts containing "launch"
            result = bp.posts.list(search="launch")
        """
        params: Dict[str, Any] = {}
        if status is not None:
            params["status"] = status
        if search is not None:
            params["search"] = search
        if page is not None:
            params["page"] = page
        if limit is not None:
            params["limit"] = limit
        if channel_id is not None:
            params["channelId"] = channel_id
        if label_id is not None:
            params["labelId"] = label_id
        if label_ids is not None:
            params["labelIds"] = ",".join(label_ids)
        if label_mode is not None:
            params["labelMode"] = label_mode
        if from_date is not None:
            params["from"] = from_date
        if to_date is not None:
            params["to"] = to_date
        # `sort_by` is dropped, not forwarded: there has never been a server
        # parameter behind it. `sort_order` becomes `order`, the parameter that
        # does exist — as `sortOrder` it was silently discarded, so anyone who
        # asked for ascending order got newest-first anyway.
        if order is None and sort_order is not None:
            order = sort_order
        if order is not None:
            params["order"] = order
        if approval_status is not None:
            params["approvalStatus"] = approval_status
        if scheduled_from is not None:
            params["scheduledFrom"] = scheduled_from
        if scheduled_to is not None:
            params["scheduledTo"] = scheduled_to
        if recurring:
            params["recurring"] = "true"
        if assigned_to is not None:
            params["assignedTo"] = assigned_to
        return self._client._request("GET", "/api/posts", params=params)

    # -- Get ------------------------------------------------------------------

    def get(self, post_id: str) -> Post:
        """Get a single post by ID.

        Args:
            post_id: The post's unique identifier.

        Returns:
            The full post object.

        Raises:
            NotFoundError: If the post does not exist.

        Example::

            post = bp.posts.get("post_abc123")
            print(post["content"], post["status"])
        """
        return self._client._request("GET", f"/api/posts/{post_id}")

    # -- Create ---------------------------------------------------------------

    def create(
        self,
        *,
        content: str,
        channels: List[Dict[str, str]],
        status: str = "draft",
        scheduled_at: Optional[str] = None,
        timezone: Optional[str] = None,
        media_files: Optional[List[str]] = None,
        label_ids: Optional[List[str]] = None,
        post_format: Optional[str] = None,
        platform_specific: Optional[Dict[str, Any]] = None,
        platform_content: Optional[Dict[str, str]] = None,
        platform_media_file_ids: Optional[Dict[str, List[int]]] = None,
        delete_media_after_publish: Optional[bool] = None,
        thread_parts: Optional[List[Dict[str, Any]]] = None,
        post_type_overrides: Optional[Dict[str, str]] = None,
        request_approval: Optional[bool] = None,
        publish_when_approved: Optional[bool] = None,
        link_tracking_override: Optional[bool] = None,
        platform_thread_parts: Optional[Dict[str, List[Dict[str, Any]]]] = None,
        repeat_schedule: Optional[Dict[str, Any]] = None,
        auto_plug_enabled: Optional[bool] = None,
        auto_plug_text: Optional[str] = None,
        auto_plug_threshold: Optional[int] = None,
        auto_repost_enabled: Optional[bool] = None,
        auto_repost_threshold: Optional[int] = None,
    ) -> Post:
        """Create a new post.

        Args:
            content: The text content of the post. Mention tokens:
                ``@[Display Name](urn:li:organization:ID)`` (or ``urn:li:person:ID``)
                is a real mention on LinkedIn, ``@[Display Name](facebook:page:PAGE_ID)``
                a real mention on Facebook (in the post text and in a first comment);
                both publish as plain ``@Display Name`` on every other channel and
                count as ``@Display Name`` toward character limits.
                ``GET /api/channels/{id}/mentions`` returns ready-made tokens.
                Instagram needs no token: a plain ``@username`` becomes a mention.
            channels: Target channels, each a dict with ``channelId`` and
                ``platform`` keys.
            status: Initial status — ``"draft"`` or ``"scheduled"``.
            scheduled_at: ISO-8601 datetime for scheduled publishing.
            timezone: IANA timezone (e.g. ``"America/New_York"``).
            media_files: List of media file IDs to attach.
            label_ids: Label IDs to tag the post with.
            post_format: Format hint (e.g. ``"thread"``, ``"carousel"``).
            platform_specific: Per-platform settings. Required fields by platform:

                - **youtube**: ``{"title": "..."}`` (required, 1-100 chars).
                  Optional: ``privacyStatus``, ``categoryId``, ``tags``, ``playlistId``, ``thumbnailUrl``, ``madeForKids``.
                  Also, for post types ``video`` and ``short`` (sent to YouTube only when set):
                  ``containsSyntheticMedia`` (discloses realistic altered or synthetic content),
                  ``notifySubscribers`` (only an explicit ``False`` changes anything), ``license``
                  (``"youtube"``/``"creativeCommon"``), ``embeddable`` and ``publicStatsViewable``
                  (``False`` restricts), ``defaultLanguage`` and ``defaultAudioLanguage`` (language
                  codes such as ``"en"``, ``"pt-BR"``), ``recordingDate`` (``YYYY-MM-DD`` or an
                  ISO 8601 date-time)
                - **pinterest**: ``{"title": "..."}`` (required, 1-100 chars).
                  Optional: ``boardId``, ``description``, ``link``, ``dominantColor``,
                  ``coverImageUrl`` (video pins; when omitted the server falls back to an
                  attached image, then the video's auto-extracted poster frame),
                  ``boardSectionId`` (numeric section of the chosen board, for ``pin``,
                  ``video_pin`` and ``carousel``; list sections with
                  ``GET /api/channels/{id}/options?boardId=<boardId>``; ignored when no board was
                  chosen), ``coverKeyFrameTime`` (``video_pin`` only: whole seconds, 0 or more, used
                  as the cover frame; ``coverImageUrl`` wins when both are sent), ``isAiGenerated``
                  (bool: shows Pinterest's "AI modified" label on a ``pin``, ``video_pin`` or
                  ``carousel``; only ``True`` is sent, and Pinterest may still label a pin on its own)
                - **instagram**: Optional: ``collaborators``, ``shareToStory``, ``trialReel``,
                  ``graduationStrategy`` (``"manual"``/``"auto"``), ``thumbnailTimestamp``,
                  ``coverUrl``, ``userTags``, ``shareToFeed``, ``locationId``, ``isAiGenerated``, ``isPaidPartnership``, ``audio``.
                  ``isAiGenerated`` (bool) shows Instagram's "AI info" label on a feed photo, video, Reel or carousel, not a Story (on a
                  carousel, on the carousel itself); only ``True`` is sent. ``isPaidPartnership`` (bool) shows Instagram's
                  "Paid partnership" label without naming a brand, on a feed photo, video, Reel, Story or carousel (on a carousel,
                  on the carousel itself). Only accounts connected through Facebook
                  (``metadata["connectionMethod"] == "facebook"``) can show it: for an Instagram sign-in account it is accepted
                  but ignored. Only ``True`` is sent; a non-bool is a 400 ``VALIDATION_ERROR``. ``collaborators`` is a comma-separated list of usernames (no
                  leading @) tagged as co-authors; it applies to post types ``feed_photo``,
                  ``feed_video``, ``reel`` and ``carousel`` -- on a carousel the co-authors go
                  on the carousel itself, not on its individual items -- and is ignored on
                  ``story``, which has no co-author concept.
                  ``trialReel`` applies to the ``reel`` and ``feed_video`` post types, which
                  Instagram publishes as the same Reel; ``graduationStrategy`` is ignored unless ``trialReel`` is true.
                  ``thumbnailTimestamp`` and ``coverUrl`` both set the still shown before a
                  video or Reel plays (post types ``feed_video`` and ``reel``); ``coverUrl``
                  wins when both are sent, because Instagram rejects a request carrying both.
                  ``userTags`` is a list of ``{"username", "x", "y", "mediaIndex"}`` (up to 20 per photo
                  or video; ``x``/``y`` are 0 to 1 from the top left, given together; ``mediaIndex`` counts
                  from 0 in attachment order, default 0). On a photo, and each photo of a carousel, a tag
                  needs ``x`` and ``y`` or it is left out; on a Reel or video post people are tagged by
                  username only. Carousel videos and Stories carry no tags. ``shareToFeed`` (Reels only):
                  ``False`` shows the Reel only in the Reels tab, ``True`` also in the main feed.
                  ``locationId`` (digits) is the numeric ID of a Facebook Page that has a location
                  (photos, videos, Reels, carousels; not Stories).
                  ``audio`` adds licensed music to a Reel (post types ``reel`` and ``feed_video``; ignored
                  on others): ``{"audioId", "audioVolume", "videoVolume", "title", "artist", "coverUrl"}``.
                  ``audioId`` (required) is the digits-only ``id`` of a track from
                  ``bp.channels.options(channel_id)`` on the Instagram channel (a number is accepted);
                  ``audioVolume`` (the music) is a whole number 1 to 100 and ``videoVolume`` (the video's
                  own sound) 0 to 100, both defaulting to Instagram's 100. An ``audioVolume`` of 0 is a 400
                  ``VALIDATION_ERROR``, because Instagram refuses a Reel whose music volume is 0 (to mute the
                  music, leave ``audio`` out); a post or repeat schedule saved with 0 before this minimum
                  publishes at 1; ``title``, ``artist`` and ``coverUrl`` (https
                  only, anything else dropped) are display only and not sent to Instagram. Absent,
                  ``None`` or ``{}`` means no music; a non-numeric ``audioId``, a bad volume, or a
                  non-empty dict without ``audioId`` is a 400 ``VALIDATION_ERROR``. Only accounts
                  connected through Facebook (``metadata["connectionMethod"] == "facebook"``) get music:
                  on an account connected with Instagram sign-in the field is accepted but dropped and
                  the Reel publishes without music. A video with no sound gets a silent sound track
                  added to a copy (the picture is unchanged) so the music can be applied; if that is not
                  possible the post fails with a message saying so.
                - **facebook**: Optional: ``shareToStory``, ``thumbnailUrl``, ``textFormatPresetId``,
                  ``isAiGenerated``, ``disablePreview``. ``disablePreview`` (bool, default ``False``; also on
                  **linkedin** and **bluesky**, each set on its own): a post with no photo, video or document
                  shows a link card for the first link in its text, and ``True`` stops BulkPublish attaching
                  that card: on LinkedIn and Bluesky the link is then published as text only, while on
                  Facebook, Facebook may still build a card from a link in the text by itself. No effect on
                  a post with media. X, Threads, Mastodon and
                  Discord build their own card and offer no way to turn it off. ``isAiGenerated`` (bool) shows Facebook's "AI info" label on a text,
                  link or photo post, a Reel or a video Story (including a video shared to Story);
                  Facebook offers no label on regular video posts or photo Stories, where it is ignored.
                  On text, link and photo posts it is added a moment after publishing (Facebook takes it
                  only as an edit of the published post); if Facebook refuses it the post stays published
                  without the label. Only ``True`` is sent, and Facebook may still label a post on its own.
                  ``textFormatPresetId`` (digits, a Facebook background ID) shows a short text post on a
                  coloured background; used only on a Page feed post with no photo, video or link card
                  and at most 130 characters, otherwise left out, and dropped (published as plain text)
                  if Facebook refuses it. ``thumbnailUrl`` is
                  the cover for a video or Reel; Facebook only accepts one once the video exists, so
                  it is applied after the video publishes and lands a moment after the post. A cover
                  that cannot be fetched, or that Facebook rejects, leaves the video published with
                  Facebook's own chosen frame rather than failing the post.
                - **tiktok**: Optional: ``privacyLevel`` (PUBLIC_TO_EVERYONE|MUTUAL_FOLLOW_FRIENDS|FOLLOWER_OF_CREATOR|SELF_ONLY;
                  when omitted the post is published as PUBLIC_TO_EVERYONE, so pass SELF_ONLY to keep it private), ``disableDuet``, ``disableStitch``, ``autoAddMusic`` (photo posts), ``sendToDrafts``,
                  ``photoCoverIndex``. ``sendToDrafts=True`` sends a ``video`` or ``photo_slideshow``
                  post to the creator's TikTok drafts instead of publishing it: ``privacyLevel`` is then
                  not required and the direct-post settings are ignored; a video draft carries no
                  caption (TikTok may show its own default description on it until the creator
                  replaces it), a photo draft does. Once delivered the destination is ``published`` with no
                  ``platformUrl``; if the creator posts it within about a week, ``platformPostId``
                  becomes the video id, ``platformUrl`` is filled in and analytics are collected. ``photoCoverIndex`` (whole number
                  0 to 34, default 0) picks the cover image of a ``photo_slideshow``.
                - **x**: Optional: ``replySettings`` (single post and first post of a thread), ``poll``
                  (``{"options": 2-4 strings of 1-25 chars, "durationMinutes": 5-10080}``; not with media
                  or ``quoteId``), ``quoteId`` (numeric ID or x.com status URL; not with ``poll``),
                  ``communityId`` (numeric ID or ``https://x.com/i/communities/<id>``; the account must be
                  a member), ``shareWithFollowers`` (default ``False``; with ``communityId``),
                  ``isAiGenerated`` (bool: discloses to X that the post contains AI-generated media; sent
                  on a single post, the first post of a thread and every later part that carries media,
                  never on a repost; only ``True`` is sent). On a thread,
                  ``poll``, ``quoteId`` and ``communityId`` apply to the first post only; none applies to a repost
                - **bluesky**: Optional: ``replyAllow`` (list: omitted or empty = everyone, else
                  ``["nobody"]`` or any mix of ``"mention"``, ``"following"``, ``"follower"``),
                  ``allowQuotes`` (default ``True``), ``quoteId`` (bsky.app link or at:// URI), ``langs``
                  (up to 3 language codes), ``contentLabel`` (``"sexual"``/``"nudity"``/``"porn"``/
                  ``"graphic-media"``), ``disablePreview`` (bool, default ``False``; see facebook).
                  ``replyAllow``, ``allowQuotes`` and ``quoteId`` apply to the first
                  post of a thread; ``langs`` and ``contentLabel`` to every part
                - **linkedin**: Optional: ``title``, ``description``, ``url`` (required for article type),
                  ``documentTitle`` (``document`` posts; defaults to the file's name), ``poll``
                  (``{"question": up to 140 chars, "options": 2-4 strings of up to 30 chars, "duration":
                  "ONE_DAY"|"THREE_DAYS"|"SEVEN_DAYS"|"FOURTEEN_DAYS"}``, default ``THREE_DAYS``;
                  required for ``poll`` posts), ``reshareId`` (LinkedIn post link or
                  ``urn:li:share:``/``urn:li:ugcPost:`` ID; required for ``reshare`` posts; activity links
                  are rejected), ``thumbnailUrl`` (public image URL up to 10MB, cover for a ``post`` with a
                  video; skipped if it cannot be fetched), ``visibility`` (``"PUBLIC"``/``"CONNECTIONS"``/
                  ``"LOGGED_IN"``, default ``PUBLIC``; ``CONNECTIONS`` on a Page is published as ``PUBLIC``),
                  ``disableReshare`` (default ``False``), ``disablePreview`` (bool, default ``False``; see
                  facebook). A ``document`` post needs exactly one PDF, Word
                  or PowerPoint file in ``media_files``; documents can be published only to LinkedIn
                - **gmb**: Optional: ``ctaType``, ``ctaUrl``, ``eventTitle``, ``startDate``, ``endDate``
                - **mastodon**: Optional: ``visibility``, ``spoilerText``, ``language``, ``poll``
                  (``{"options": 2-4 strings of 1-50 chars, "expiresIn": 300-2629746 seconds, "multiple",
                  "hideTotals"}``; not with media), ``sensitive`` (hides attached media), ``quoteId`` (URL
                  or status ID on your own server; needs a server running Mastodon 4.5 or later).
                  ``poll`` and ``quoteId`` apply to the first post of a thread
                - **threads**: Optional: ``replyControl`` (``"everyone"``/``"accounts_you_follow"``/
                  ``"mentioned_only"``/``"parent_post_author_only"``/``"followers_only"``; default
                  ``everyone``; the post itself and first part of a thread), ``pollOptions`` (2-4 strings
                  of 1-25 chars; text-only posts), ``linkAttachment`` (public http(s) URL shown as the
                  preview card on a text post; Threads refuses more than 5 links in total), plus
                  ``topicTag`` (up to 50 characters, a longer value is rejected with a 400
                  ``VALIDATION_ERROR``; left out on a video whose caption's first hashtag names a
                  different topic: one topic per post), ``locationId``, ``quotePostId``,
                  ``isAiGenerated`` (bool: shows
                  Threads' "AI info" label on a text, image, video or carousel post and on every
                  part of a thread; only ``True`` is sent)
                - **discord**: Optional: ``silent``, ``buttons`` (up to 5 ``{label, url}``), ``startThread``,
                  ``threadName``, ``embed`` (``{title, color}``), ``poll`` (``{question, answers: 2-10,
                  durationHours, multiselect}``), ``pin``, ``tags`` (up to 5 forum tag IDs); polls and pins
                  need the Send Polls and Pin Messages permissions. ``{"channelId": "..."}`` (required) — the target Discord *text
                  channel* snowflake inside the connected server, which is not the BulkPublish
                  channel id. Publishing uses a global bot token, so failures are permission
                  problems rather than a reconnect issue.
                - **telegram**: Optional: ``silent``, ``protectContent``, ``pin``, ``threadId`` (forum topic,
                  digits), ``buttons`` (up to 3 ``{label, url}``), ``spoiler``, ``disablePreview``,
                  ``poll`` (``{question, options: 2-12, anonymous, multipleAnswers, quiz,
                  correctOption}``; ``correctOption`` is the 0-based answer and required when ``quiz`` is
                  true; ``multipleAnswers`` cannot be combined with ``quiz``). The destination chat is
                  fixed at connect time.
                - **tumblr**: Optional: ``state`` (``"published"``/``"queue"``/``"draft"``/``"private"``; ``draft`` and
                  ``private`` override scheduling), ``slug`` (up to 200 chars), ``reblogInteraction``
                  (``"everyone"``/``"noone"``), ``reblogUrl`` (a Tumblr post link: publishes a reblog with
                  your text as the comment), ``blogName`` (defaults to the blog the channel was
                  connected as), ``title``, ``tags`` (list of strings, no leading ``#``),
                  ``link``, ``sourceUrl``
                - **snapchat**: Optional: ``title`` (Saved Story title, max 45 chars —
                  defaults to the caption's first line, truncated), ``locale`` (Spotlight
                  locale, default ``"en_US"``). Story and Spotlight also take ``link`` (full
                  http(s) URL, opened from a link sticker), ``linkStickerText`` (up to 40
                  chars, one line, no emoji), ``linkStickerPosition`` and ``overlayPosition``
                  (``"top"``/``"middle"``/``"bottom"``), ``overlayText`` (on-screen text, up to
                  250 chars, no emoji) and, Story only, ``storyDurationDays`` (1, 2, 3 or 7;
                  default 1). A video with a link or on-screen text must be vertical (9:16).
                  ``saveToProfile`` is still accepted but has no effect. Every Snapchat post
                  requires exactly ONE image or video (vertical; jpg/png or mp4/mov,
                  max 1GB; story video 5–60s). The caption is NOT sent for plain stories — it is used
                  only as the Spotlight description (max 160 chars, truncated) and as the
                  Saved Story title fallback. Spotlight is video-only (6–60s). A video
                  outside its range is rejected with a 400 ``VALIDATION_ERROR`` when the
                  post is scheduled or published (drafts may be saved with it). First
                  comments are not supported on Snapchat.
                - **shopify** (Shopify Blog): Optional: ``title`` (max 255 chars; defaults to the
                  first line of the text, which is then left out of the body), ``excerpt``
                  (summary, max 1000), ``tags`` (up to 50 strings of 100 chars), ``draft`` (default
                  ``False``; ``True`` saves the article hidden in Shopify), ``authorName`` (max
                  100, defaults to the store's name). Images only, and only the first is used.
                - **webflow** (Webflow CMS): Optional: ``title`` (max 256 chars; defaults as
                  above), ``excerpt`` (max 1000, used only when the collection has a summary
                  field), ``slug`` (max 200, lowercase letters, numbers and hyphens; defaults to the
                  title), ``draft`` (default ``False``; ``True`` saves the item as a draft in
                  Webflow). Images only, no tags. A draft on either still reports
                  ``published``, with no ``platformUrl``. Neither supports first comments.
                - **dribbble**: Optional: ``title`` (max 120 chars; defaults to the first
                  line of the text, which is then left out of the description), ``tags``
                  (up to 50 strings of 100 chars; the first 12 are used). An image is
                  required (jpg, png or gif, max 8 MB) at exactly 400×300, 800×600 or 1600×1200:
                  another size is rejected with a 400 ``VALIDATION_ERROR`` when the post is
                  scheduled or published (drafts are not checked), or fails that
                  destination if its size is not known then. Only the first image is used,
                  and there is no video.
                  Dribbble shows a shot to other people only from a Designer Account:
                  from any other account only its owner sees it, and the destination
                  still reports ``published``. First comments are not supported.
                - **wordpress** (a self-hosted WordPress site) and **wpcom**
                  (WordPress.com), the same options: Optional: ``title`` (max 200 chars),
                  ``status`` (``"publish"``, the default, ``"draft"``, ``"pending"`` or
                  ``"private"``; the destination reports ``published`` in every case),
                  ``excerpt`` (max 1000), ``slug`` (max 200, lowercase letters, numbers
                  and hyphens; defaults to the title), ``postType`` (default ``"post"``;
                  ``"page"``, or another type the site publishes), ``categoryIds`` and
                  ``tagIds`` (up to 50 ids each), ``terms``
                  (``{"<taxonomy slug>": [ids]}``), ``tags`` (names, up to 50 of 100
                  chars; one the site does not have is created; not on a page),
                  ``sticky`` (posts only), ``comments`` (``"open"``/``"closed"``, defaults
                  to the site's own setting), ``parentId`` (for types that nest).
                  ``channels.options()`` lists the site's types, terms and parents. The
                  first image is the featured image. WordPress takes up to 20 files, at
                  most 5 of them videos; WordPress.com up to 20 images.
                - **ghost**: Optional: ``title`` (max 255 chars), ``status``
                  (``"published"``/``"draft"``), ``excerpt`` (max 300), ``slug`` (max 200,
                  as above), ``tags`` (up to 50 strings of 100 chars). Up to 20 images.
                  The post is not sent to members by email.
                - **devto** (DEV): Optional: ``title`` (max 128 chars), ``description``
                  (max 300), ``tags`` (the first 4 are used, as lowercase letters and
                  digits), ``canonicalUrl`` (https; refused when another DEV article uses
                  it), ``series`` (max 200), ``draft`` (default ``False``). The text is
                  Markdown. Up to 20 images.
                - **blogger**: ``blogId`` (a string) is needed when the Google account has
                  several blogs and no default is set (see ``channels.update()``).
                  Optional: ``title`` (max 200 chars), ``labels`` (up to 20 strings of 100
                  chars; ``tags`` is accepted as another name), ``draft`` (default
                  ``False``; a draft has no ``platformUrl``). Up to 20 images.
                - **lemmy**: Optional: ``title`` (max 200 chars), ``community`` (``name``
                  or ``name@server``; defaults to the one chosen when connecting),
                  ``url`` (https link; without one the first image is used), ``nsfw``.
                  The text is Markdown. Only the first image is used.

                On these six, ``title`` defaults to the first line of the text,
                which is then left out of the body unless it is too long for a title. A
                draft still reports ``published``. On DEV and Blogger, deleting a file
                from the media library removes its image from the published post. First
                comments are not supported.

                - **website** (a block on the customer's own site, showing the channel's
                  newest 20 posts): Optional: ``title`` (max 200 chars; without one, the
                  first line of a post with more than one line becomes the title, and a
                  one-line post has none). Up to 20 images; deleting one from the media
                  library removes it from the site. First comments are not supported.

                ``discord``, ``telegram``, ``tumblr``, ``snapchat``, ``shopify``,
                ``webflow``, ``dribbble``, ``wordpress``, ``wpcom``, ``ghost``, ``devto``,
                ``blogger``, ``lemmy`` and ``website`` nest their options under the
                **BulkPublish channel id**, because each connected account commonly targets a
                different Discord channel / blog. A flat object is also accepted
                and applies to every channel of that platform on the post::

                    {"discord": {"12": {"channelId": "1090123456789012345"}}}

                **First comment:** ``"_firstComment"`` at the top level is posted as a
                comment right after the post publishes, on every network it goes to. A
                ``"_firstComment"`` inside a platform's key gives that network its own
                (it wins over the top-level text; an empty or blank string means no
                first comment on that network). Set per platform; one inside a
                channel-id key is refused::

                    {"_firstComment": "Link in bio",
                     "linkedin": {"_firstComment": "Read the article: https://example.com/a"}}

            platform_content: Per-platform content overrides for different char limits
                (x: 280, or 25,000 for an account with a paid X subscription, and a
                post to several X accounts uses the smallest of their limits;
                bluesky: 300, pinterest/threads: 500; mastodon: 500, or the limit
                of the account's own server when it states one, see
                ``metadata["mastodonMaxChars"]`` on the channel; etc.).
            platform_media_file_ids: Which of the attached media each platform
                publishes, keyed by platform, e.g.
                ``{"instagram": [12, 14], "x": [12], "linkedin": []}``. A
                platform that is not listed publishes all of ``media_files``,
                in order. A listed platform publishes exactly the files in its
                list, in that order; an empty list publishes it without media.
                Every id must also be in ``media_files`` (400
                VALIDATION_ERROR otherwise), and each platform's media limits
                are checked against its own list. Ignored for thread posts,
                whose parts carry their own media. Instagram's ``userTags``
                ``mediaIndex`` keeps counting ``media_files``; TikTok's
                ``photoCoverIndex`` counts the images in TikTok's own list.
            delete_media_after_publish: Remove attached media after publishing,
                once every channel has published, freeing the storage it counted
                against. The media records remain, flagged as having their
                originals deleted.
            thread_parts: Parts of a thread post (min 2 required). Every part is
                measured against the character limit of every platform the post
                targets, not only the first one: an over-long part is rejected
                with 400 VALIDATION_ERROR naming the part number, the platform
                and its limit. URLs count as 23 characters on X and Mastodon,
                their real length elsewhere. A part may carry a ``poll``:
                ``{"options": [...2-4 choices of 1-25 chars], "durationMinutes": 1440}``
                (5 to 10080 minutes, default 1440). X and Threads post it on
                that part, replies included; Mastodon only on the first part;
                Bluesky has no polls. A part with a poll cannot have media
                and needs text (its question).
            post_type_overrides: Per-platform post type. Valid types:

                - facebook: ``post``, ``reel``, ``story``
                - instagram: ``feed_photo``, ``feed_video``, ``reel``, ``story``, ``carousel``
                - youtube: ``video``, ``short`` (video file required)
                - tiktok: ``video``, ``photo_slideshow``
                - linkedin: ``post``, ``multi_image``, ``pdf_carousel``, ``article``, ``document``
                  (one PDF, Word or PowerPoint file; title from ``documentTitle``), ``poll`` (from
                  ``poll``; needs text, no media), ``reshare`` (from ``reshareId``; text optional, no media)
                - pinterest: ``pin``, ``video_pin``, ``carousel``
                - threads: ``text``, ``image``, ``video``, ``carousel``, ``repost``, ``thread``
                  (``thread`` publishes ``platform_thread_parts["threads"]`` as its own thread)
                - gmb: ``standard``, ``event``, ``offer``
                - snapchat: ``story`` (default), ``saved_story``, ``spotlight`` (video only)
                - mastodon, discord, telegram, tumblr: ``post``
                - shopify, webflow: ``article``
                - dribbble: ``shot`` (``post`` is not accepted)
                - wordpress, wpcom, ghost, devto, blogger: ``article``
                - lemmy: ``post``
                - website: ``article``

                Video length is checked per type when the post is scheduled or
                published; a video outside the range is rejected with a 400
                ``VALIDATION_ERROR``: instagram ``reel``/``feed_video`` 3s–15min,
                ``story`` 3–60s; facebook ``reel`` 3–90s, ``story`` 3–60s; threads
                ``video``/``carousel`` up to 5min; linkedin 3s–30min; pinterest
                ``video_pin`` at least 4s; snapchat ``story`` 5–60s,
                ``spotlight`` 6–60s (``saved_story`` is not checked).

                Two more checks on the attached files, refused the same way with a
                sentence saying what to change: an instagram ``feed_photo`` must be
                between 9:16 (tall) and 1.91:1 (wide), and the first photo of an
                instagram ``carousel`` no taller than 9:16 (``story`` is not
                checked); a tiktok video must have 23 to 60 frames per second. A
                file that has not been measured yet passes, and the rules are
                checked again when the post is due.

            request_approval: Set ``True`` to hold a scheduled post for team
                approval (``approvalStatus`` becomes ``"pending"``; default
                ``False``). Forced on server-side for roles without
                post:publish (contributors), regardless of this flag.

            publish_when_approved: Set ``True`` on a post that waits for
                approval when it should go out as soon as it is approved,
                even if that is after its scheduled time (the "publish now"
                of someone who needs approval: schedule it for now with
                ``request_approval`` or a contributor role, and send this).
                An approval arriving more than 15 minutes late then publishes
                immediately; with ``False`` (the default) it is approved but
                returned to draft for a new time. An approver can override
                either way with ``when_late`` on :meth:`approve`. Stored only
                when the post ends up ``"pending"``; otherwise saved as
                ``False``. On :meth:`update`, an explicit value wins; omitted,
                it is kept unless a different ``scheduled_at`` clears it.

            link_tracking_override: Per-post override for link tracking
                (bulkpubli.sh). ``True`` forces links in this post to be
                shortened and their clicks counted, ``False`` forces them to
                publish as written, and ``None`` (the default) inherits the
                organization's Link Tracking setting. Shortening happens at
                publish time, per channel, so two accounts on the same platform
                get distinct codes; it is skipped for a channel when the
                rewrite would push the post past that platform's character
                limit (a short URL is 28 characters and can be longer than the
                link it replaces).

            platform_thread_parts: Per-platform thread parts, keyed by
                platform, e.g. ``{"x": [{"content": "Part 1"}, {"content":
                "Part 2"}]}``. In a thread post (``post_format="thread"``) they
                replace ``thread_parts`` for that platform. In any other post, a
                thread-capable platform (x, threads, bluesky, mastodon) whose
                ``post_type_overrides`` value is ``"thread"`` and that has at
                least 2 parts here publishes them as its own thread while the
                other platforms publish the post as usual (an X thread and an
                Instagram Reel from one post). Fewer than 2 parts is a 400
                VALIDATION_ERROR, and a ``"thread"`` override with no entry here
                publishes as an ordinary post. A platform posting its own
                thread this way is not available with ``repeat_schedule``
                (400 VALIDATION_ERROR).

            repeat_schedule: Make the post recurring: ``{"frequency":
                "daily"|"weekly"|"biweekly"|"monthly", "daysOfWeek": [0-6]
                (0 = Sunday), "dayOfMonth": 1-31, "timeOfDay": "HH:MM",
                "timezone": "<IANA>"}``. With ``scheduled_at``, that is the
                first post and the repeats start with the next occurrence
                after it.

            auto_plug_enabled: Post a promotional comment once the post
                reaches ``auto_plug_threshold`` likes (default ``False``).
            auto_plug_text: The comment text for auto-plug.
            auto_plug_threshold: Likes that trigger auto-plug (default 50; a
                whole number from 0 to 2147483647).
            auto_repost_enabled: Repost/reshare the post once it reaches
                ``auto_repost_threshold`` likes (default ``False``).
            auto_repost_threshold: Likes that trigger the repost (default 100;
                a whole number from 0 to 2147483647).

        Returns:
            The newly created post object.

        Raises:
            ValidationError: If required fields are missing or invalid.

        Important:
            - **YouTube and TikTok require video files.** Do not include them for image-only posts.
            - **Instagram defaults to feed_photo.** Set ``post_type_overrides`` for video content.
            - **Pinterest requires a title** in ``platform_specific``.

        Example::

            # Simple draft post
            post = bp.posts.create(
                content="Hello world!",
                channels=[{"channelId": "1", "platform": "facebook"}],
            )

            # Video to YouTube + image to Instagram
            video = bp.media.upload("./video.mp4")
            post = bp.posts.create(
                content="Check this out!",
                channels=[
                    {"channelId": "1", "platform": "youtube"},
                    {"channelId": "2", "platform": "instagram"},
                ],
                media_files=[video["file"]["id"]],
                post_type_overrides={"instagram": "reel"},
                platform_specific={"youtube": {"title": "My Video Title"}},
            )
        
        Reposts: any of x, threads, bluesky, mastodon accept
        ``post_type_overrides[platform] = "repost"`` with
        ``platform_specific[platform]["repostId"]`` = the post URL or ID (Threads
        needs the numeric ID); the post's own text and media are ignored.
        """
        body: Dict[str, Any] = {
            "content": content,
            "channels": channels,
            "status": status,
        }
        if scheduled_at is not None:
            body["scheduledAt"] = scheduled_at
        if timezone is not None:
            body["timezone"] = timezone
        if media_files is not None:
            body["mediaFiles"] = media_files
        if label_ids is not None:
            body["labels"] = label_ids
        if post_format is not None:
            body["postFormat"] = post_format
        if platform_specific is not None:
            body["platformSpecific"] = platform_specific
        if platform_content is not None:
            body["platformContent"] = platform_content
        if platform_media_file_ids is not None:
            body["platformMediaFileIds"] = platform_media_file_ids
        if delete_media_after_publish is not None:
            body["deleteMediaAfterPublish"] = delete_media_after_publish
        if thread_parts is not None:
            body["threadParts"] = thread_parts
        if post_type_overrides is not None:
            body["postTypeOverrides"] = post_type_overrides
        if request_approval is not None:
            body["requestApproval"] = request_approval
        if publish_when_approved is not None:
            body["publishWhenApproved"] = publish_when_approved
        if link_tracking_override is not None:
            body["linkTrackingOverride"] = link_tracking_override
        if platform_thread_parts is not None:
            body["platformThreadParts"] = platform_thread_parts
        if repeat_schedule is not None:
            body["repeatSchedule"] = repeat_schedule
        if auto_plug_enabled is not None:
            body["autoPlugEnabled"] = auto_plug_enabled
        if auto_plug_text is not None:
            body["autoPlugText"] = auto_plug_text
        if auto_plug_threshold is not None:
            body["autoPlugThreshold"] = auto_plug_threshold
        if auto_repost_enabled is not None:
            body["autoRepostEnabled"] = auto_repost_enabled
        if auto_repost_threshold is not None:
            body["autoRepostThreshold"] = auto_repost_threshold
        return self._client._request("POST", "/api/posts", json=body)

    # -- Update ---------------------------------------------------------------

    def update(self, post_id: str, **fields: Any) -> Post:
        """Update an existing post.

        Pass any combination of the fields accepted by :meth:`create` as
        keyword arguments.  Only the fields you provide will be changed.

        Args:
            post_id: The post's unique identifier.
            **fields: Fields to update.  Use snake_case names — they are
                converted to camelCase automatically (e.g.
                ``scheduled_at`` becomes ``scheduledAt``).  Pass
                ``status="draft"`` or ``status="scheduled"`` to move the post
                between those states — ``"scheduled"`` requires a future
                ``scheduled_at`` (in this call or already stored) and at least
                one channel; ``"draft"`` unschedules it.  Any other status
                value is rejected.  Omit ``status`` to leave it unchanged (a
                failed post still auto-resets to draft on edit; a partial post
                stays partial).  Scheduling a partial post re-queues only its
                failed channels.  To publish immediately, use :meth:`publish`
                instead.

                A post that stays scheduled is held to the scheduling rules
                even when ``status`` is omitted: a new ``scheduled_at`` must be
                in the future (a past or cleared time on a scheduled post is a
                400 ``VALIDATION_ERROR``), and moving it onto another day counts
                against that day's limit (403 ``QUOTA_EXCEEDED``).  An edit that
                leaves the time alone is not refused for it.  Scheduling onto a
                disconnected channel that is new to the post (any channel, for
                a draft being scheduled) is a 400 ``CHANNEL_INACTIVE`` naming
                the channels in ``error.channelIds``; a scheduled post may keep
                a channel that disconnected after it was scheduled.

                ``channels`` is the full list after the update, not a diff:
                channels left out are removed.  A channel the post has already
                gone out on (published, publishing, processing or
                unconfirmed) must stay in the list, or the update is refused
                with 400 ``CHANNEL_ALREADY_PUBLISHED`` and nothing is saved.

                ``platform_media_file_ids`` replaces the stored per-platform
                media choice.  When it is omitted but ``media_files`` changes,
                files no longer attached are dropped from each list, and a
                platform left with none of the files it named goes back to all
                of the post's media.

                Pass ``if_unmodified_since`` (the post's ``updatedAt`` exactly
                as your last read returned it) to have the update refused with
                409 CONFLICT when a teammate changed the post in the meantime,
                instead of overwriting their version.  Omit it for the previous
                last-write-wins behaviour.

                The assignee and the repeat-schedule link are not part of this
                full save: change them with :meth:`patch`.

        Note:
            Fields passed as ``None`` are dropped, not sent as JSON ``null``.
            So a nullable field cannot be *cleared* through this method —
            ``update(post_id, link_tracking_override=None)`` leaves the
            existing override in place rather than reverting the post to the
            organization default. Pass an explicit ``True``/``False``, or use
            the REST endpoint directly to send ``null``.

        Returns:
            The updated post object.

        Raises:
            NotFoundError: If the post does not exist.

        Example::

            bp.posts.update("post_abc123", content="Updated text!", status="scheduled",
                            scheduled_at="2026-04-15T10:00:00Z")
        """
        body = _snake_to_camel_dict(fields)
        return self._client._request("PUT", f"/api/posts/{post_id}", json=body)

    # -- Patch ----------------------------------------------------------------

    def patch(
        self,
        post_id: str,
        *,
        assigned_user_id: Any = _UNSET,
        recurring_schedule_id: Any = _UNSET,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Change a post's assignee or repeat-schedule link (``PATCH /api/posts/{id}``).

        Only these two fields can be changed here; everything else is edited
        with :meth:`update`. Omit an argument to leave it unchanged; pass
        ``None`` to clear it (unassign, or detach from the repeat schedule,
        which also deactivates that schedule).

        Args:
            post_id: The post's unique identifier.
            assigned_user_id: The member expected to act on the post next (a
                user id from the workspace), or ``None`` to unassign. Someone
                outside the workspace is refused with 422.
            recurring_schedule_id: A repeat schedule id in the workspace to
                attach, or ``None`` to detach. Another workspace's id is
                refused with 422 ``VALIDATION_ERROR``; anything that is not a
                positive integer or ``None`` with 400.
            if_unmodified_since: Optional. The post's ``updatedAt`` exactly as
                your last read returned it; the change is refused with 409
                CONFLICT if a teammate changed the post since.

        Returns:
            The updated post object.

        Example::

            bp.posts.patch("42", assigned_user_id="user_abc123")
            bp.posts.patch("42", recurring_schedule_id=None)  # detach
        """
        body = _build_patch_body(assigned_user_id, recurring_schedule_id, if_unmodified_since)
        return self._client._request("PATCH", f"/api/posts/{post_id}", json=body)

    # -- Delete ---------------------------------------------------------------

    def delete(self, post_id: str) -> Dict[str, Any]:
        """Delete a post.

        This deletes the post from BulkPublish only: anything already published
        stays live on its network.

        Args:
            post_id: The post's unique identifier.

        Returns:
            Confirmation dict (typically ``{"success": true}``).

        Raises:
            NotFoundError: If the post does not exist.

        Example::

            bp.posts.delete("post_abc123")
        """
        return self._client._request("DELETE", f"/api/posts/{post_id}")

    # -- Publish now ----------------------------------------------------------

    def publish(self, post_id: str) -> Post:
        """Publish a post immediately (bypassing its schedule).

        Requires a role with post:publish — contributors get a 403 with code
        ``APPROVAL_REQUIRED`` and must submit the post for approval instead
        (create/update with ``request_approval``, then a teammate approves).
        Publishing a pending/rejected post as an approver implicitly approves
        it.

        A channel the post would be sent to that is disconnected refuses the
        request with a 400 ``CHANNEL_INACTIVE`` (``error.channelIds`` lists
        them) and leaves the post untouched: reconnect those accounts, or
        remove them from the post with :meth:`update`. A channel the post has
        already gone out on (a partial post being re-sent for its failed
        channels) is never refused.

        Args:
            post_id: The post's unique identifier.

        Returns:
            The post object with updated status.

        Example::

            post = bp.posts.create(content="Going live!", channels=[...])
            bp.posts.publish(post["id"])
        """
        return self._client._request("POST", f"/api/posts/{post_id}/publish")

    # -- Retry ----------------------------------------------------------------

    def retry(self, post_id: str, *, republish: bool = False) -> Post:
        """Retry publishing a failed post.

        Platforms in status ``unconfirmed`` (the publish request may have
        reached the platform but its response was lost — the post may already
        be live) are NOT retried unless ``republish=True``; without it, a post
        with unconfirmed platforms and no failed ones fails with a 400 and
        code ``UNCONFIRMED_REQUIRES_REPUBLISH``. Check the account before
        passing ``republish=True`` — retrying an unconfirmed platform can
        duplicate the post.

        Args:
            post_id: The post's unique identifier (must have ``"failed"`` status).
            republish: Explicit opt-in to also retry ``unconfirmed``
                platforms. Defaults to ``False``. Can duplicate the post —
                only pass after confirming the post is not live.

        Returns:
            The post object, now re-queued for publishing.

        Example::

            failed = bp.posts.list(status="failed")
            for post in failed["posts"]:
                bp.posts.retry(post["id"])

            # After confirming on the platform that the post is NOT live:
            bp.posts.retry(post_id, republish=True)
        """
        body = {"republish": True} if republish else None
        return self._client._request("POST", f"/api/posts/{post_id}/retry", json=body)

    # -- Approval -------------------------------------------------------------

    def approve(
        self,
        post_id: str,
        when_late: Optional[str] = None,
        *,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Approve a pending post.

        Requires a role with post:approve (owner, admin, approver). Releases a
        post with ``approvalStatus`` ``"pending"``: it publishes at its
        scheduled time, or immediately if that time passed less than 15
        minutes ago. If the scheduled time passed more than 15 minutes ago,
        ``when_late`` decides: ``"publish"`` publishes it immediately
        (``status`` ``"publishing"``); ``"hold"`` approves it but returns it
        with ``status`` ``"draft"`` (``approvalStatus`` ``"approved"``,
        ``scheduledAt`` unchanged) and the author is notified to choose a new
        time. Omitted, it follows the post's ``publishWhenApproved``: true
        means ``"publish"``, false means ``"hold"``. The author is notified
        in-app either way.

        Args:
            post_id: The post's unique identifier.
            when_late: Optional ``"publish"`` or ``"hold"``; only matters when
                the scheduled time passed more than 15 minutes ago. Sent as
                ``whenLate``. Any other value is rejected by the server (400).
            if_unmodified_since: Optional. The post's ``updatedAt`` as you
                reviewed it, sent as ``ifUnmodifiedSince``. The approval only
                lands on that version; if the post changed since, nothing is
                written and you get 409. Approving sets
                ``publishWhenApproved`` to false.

        Returns:
            The approved post object. A ``status`` of ``"draft"`` means it was
            approved too late to publish and needs a new time.

        Raises:
            ValidationError: If the post is not awaiting approval,
                ``when_late`` is not ``"publish"``/``"hold"``, or
                ``if_unmodified_since`` is not a timestamp (400).
            PermissionError: If the role lacks post:approve (403).
            NotFoundError: If the post does not exist (404).
            ConflictError: If the post changed since you loaded it (checked
                when ``if_unmodified_since`` is sent) or is no longer awaiting
                approval (409). Reload it and review again.

        Example::

            queue = bp.posts.list(approval_status="pending")
            for post in queue["posts"]:
                bp.posts.approve(post["id"])

            # Approve a late post and publish it now instead of sending it back
            bp.posts.approve(post_id, when_late="publish")
        """
        body: Dict[str, Any] = {}
        if when_late is not None:
            body["whenLate"] = when_late
        if if_unmodified_since is not None:
            body["ifUnmodifiedSince"] = if_unmodified_since
        return self._client._request("POST", f"/api/posts/{post_id}/approve", json=body or None)

    def reject(
        self,
        post_id: str,
        *,
        reason: Optional[str] = None,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Reject a pending post.

        Requires a role with post:approve. The post returns to draft with
        ``approvalStatus`` ``"rejected"`` and the optional reason; the author
        is notified and can edit + reschedule to resubmit for approval.

        Args:
            post_id: The post's unique identifier.
            reason: Optional reason, max 2000 chars. Shown to the author
                (in-app notification + on the post).
            if_unmodified_since: Optional. The post's ``updatedAt`` as you
                reviewed it, sent as ``ifUnmodifiedSince``; 409 if the post
                changed since. Rejecting sets ``publishWhenApproved`` to
                false.

        Returns:
            The rejected post object.

        Raises:
            ValidationError: If the post is not awaiting approval, or
                ``if_unmodified_since`` is not a timestamp (400).
            PermissionError: If the role lacks post:approve (403).
            NotFoundError: If the post does not exist (404).
            ConflictError: If the post changed since you loaded it (checked
                when ``if_unmodified_since`` is sent) or is no longer awaiting
                approval (409). Reload it and review again.

        Example::

            bp.posts.reject("42", reason="Please tone down the CTA.")
        """
        body: Dict[str, Any] = {}
        if reason is not None:
            body["reason"] = reason
        if if_unmodified_since is not None:
            body["ifUnmodifiedSince"] = if_unmodified_since
        return self._client._request("POST", f"/api/posts/{post_id}/reject", json=body)

    # -- Metrics --------------------------------------------------------------

    def metrics(self, post_id: str) -> PostMetrics:
        """Get engagement metrics for a published post.

        Args:
            post_id: The post's unique identifier.

        Returns:
            Metrics dict with likes, comments, shares, impressions, etc.

        Example::

            metrics = bp.posts.metrics("post_abc123")
            print(f"Likes: {metrics['likes']}, Impressions: {metrics['impressions']}")
        """
        return self._client._request("GET", f"/api/posts/{post_id}/metrics")

    # -- Story ----------------------------------------------------------------

    def publish_as_story(
        self, post_id: str, *, platform: Literal["facebook", "instagram"]
    ) -> Post:
        """Publish a post as a story (Instagram/Facebook stories).

        Args:
            post_id: The post's unique identifier.
            platform: Which platform to publish the story on — ``"facebook"``
                or ``"instagram"``. Required by the API; the post must have
                media and a published platform entry for this platform.

        Returns:
            The updated post object.

        Example::

            bp.posts.publish_as_story("post_abc123", platform="instagram")
        """
        return self._client._request(
            "POST", f"/api/posts/{post_id}/story", json={"platform": platform}
        )

    # -- Bulk operations ------------------------------------------------------

    def bulk(
        self,
        *,
        action: str,
        post_ids: List[str],
        scheduled_at: Optional[str] = None,
    ) -> BulkOperationResult:
        """Perform a bulk operation on multiple posts.

        Args:
            action: One of ``"delete"``, ``"retry"``, or ``"reschedule"``.
                ``"delete"`` removes posts from BulkPublish only: anything
                already published stays live on its network.
            post_ids: List of post IDs to operate on, at most 100 per call.
                More than 100 raises :class:`ValidationError` (400) and
                nothing is changed; send a larger selection in batches of 100.
            scheduled_at: Required when ``action`` is ``"reschedule"`` — the
                new ISO-8601 datetime, which must be in the future (400
                otherwise).  A draft that ``reschedule`` would move into the
                queue and that names a disconnected channel refuses the whole
                request with 400 ``CHANNEL_INACTIVE`` (``error.channelIds`` and
                ``error.postIds`` list them) and nothing is changed; posts
                already scheduled keep their channels, and a channel a draft
                has already gone out on (a partial post saved back as a draft)
                is never refused.

        Returns:
            Result dict with ``success``, ``action`` and ``affected`` (the
            number of posts acted on). A ``delete`` also returns
            ``skippedInProgress``: posts left alone because they were
            mid-publish.

        Example::

            # Retry failed posts, 100 at a time
            failed = bp.posts.list(status="failed", limit=100)
            ids = [p["id"] for p in failed["posts"]]
            result = bp.posts.bulk(action="retry", post_ids=ids)
            print(f"Retried {result['affected']}")

            # Reschedule posts
            bp.posts.bulk(
                action="reschedule",
                post_ids=["post_1", "post_2"],
                scheduled_at="2026-05-01T12:00:00Z",
            )
        """
        body: Dict[str, Any] = {"action": action, "postIds": post_ids}
        if scheduled_at is not None:
            body["scheduledAt"] = scheduled_at
        return self._client._request("POST", "/api/posts/bulk", json=body)

    # -- Review link ----------------------------------------------------------

    def share(self, post_id: str, *, regenerate: bool = False) -> Dict[str, Any]:
        """Create (or return) the post's read-only review link.

        Anyone with the URL can open it without signing in. ``regenerate=True``
        mints a new token and kills the old link.

        Returns:
            ``{"shareToken", "url", "created"}``.
        """
        return self._client._request("POST", f"/api/posts/{post_id}/share", json={"regenerate": regenerate})

    def unshare(self, post_id: str) -> Dict[str, Any]:
        """Revoke the post's review link (idempotent)."""
        return self._client._request("DELETE", f"/api/posts/{post_id}/share")

    # -- Comments -------------------------------------------------------------

    def engagement(
        self,
        post_id: str,
        *,
        comments_limit: Optional[int] = None,
        reactions_limit: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Who commented on and reacted to a published post, per channel.

        Each platform entry's ``postPlatformId`` and a comment's ``id`` are what
        :meth:`reply_to_comment` and :meth:`moderate_comment` take.

        Returns:
            ``{"postId", "platforms": [...]}``.
        """
        params: Dict[str, Any] = {}
        if comments_limit is not None:
            params["commentsLimit"] = comments_limit
        if reactions_limit is not None:
            params["reactionsLimit"] = reactions_limit
        return self._client._request("GET", f"/api/posts/{post_id}/engagement", params=params)

    def reply_to_comment(
        self,
        post_id: str,
        *,
        post_platform_id: int,
        comment_id: str,
        text: str,
        root_comment_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Post a public reply to a comment, immediately, as the channel the
        post was published to. It cannot be taken back from here.

        Raises ``PermissionError`` (403 ``FEATURE_DISABLED``, feature
        ``comments_inbox``) until comment replies are available to the
        account, and ``ConflictError`` (409) when the channel must be
        reconnected or the post is not published there. OAuth tokens need
        ``inbox:write`` (or ``full``); ``posts:write`` does not cover it.

        Args:
            post_id: The post id.
            post_platform_id: From the post's engagement entry for that channel.
            comment_id: The comment's ``id``.
            text: Up to 2,000 characters.
            root_comment_id: When replying to a reply, the thread's top-level
                comment (Instagram, YouTube).

        Returns:
            ``{"success", "replyId", "accountName"}``.
        """
        body: Dict[str, Any] = {"postPlatformId": post_platform_id, "commentId": comment_id, "text": text}
        if root_comment_id is not None:
            body["rootCommentId"] = root_comment_id
        return self._client._request("POST", f"/api/posts/{post_id}/comments/reply", json=body)

    def moderate_comment(
        self,
        post_id: str,
        *,
        post_platform_id: int,
        comment_id: str,
        action: str,
    ) -> Dict[str, Any]:
        """Like, unlike, hide, unhide or delete a comment on the platform.

        ``"delete"`` is permanent and needs a role that can publish. Which
        actions a channel supports is in ``commentActions`` on its engagement
        entry (Threads: ``hide``/``unhide``; Facebook: ``hide``/``unhide``/``delete``).
        A comment hidden on Threads or Facebook comes back with ``hidden: true``.

        Returns:
            ``{"success", "action"}``.
        """
        body = {"postPlatformId": post_platform_id, "commentId": comment_id, "action": action}
        return self._client._request("POST", f"/api/posts/{post_id}/comments/moderate", json=body)

    # -- Queue slot -----------------------------------------------------------

    def queue_slot(
        self,
        *,
        timezone: Optional[str] = None,
        position: Optional[str] = None,
        exclude_post_id: Optional[int] = None,
    ) -> QueueSlot:
        """Get the organization's next optimal publishing time slot.

        Args:
            timezone: IANA timezone for the slot calculation (defaults to UTC).
            position: ``"next"`` (default) for the next free slot, ``"end"`` for
                the slot after the last pending scheduled post (the bottom of
                the queue).
            exclude_post_id: Leave this post's own slot out of the booked set
                when the answer is for rescheduling it.

        Returns:
            Dict with ``scheduledAt`` (ISO 8601 UTC) and ``dayLabel``.

        Example::

            slot = bp.posts.queue_slot(timezone="America/New_York")
            print(f"Next slot: {slot['scheduledAt']} ({slot['dayLabel']})")
        """
        params: Dict[str, Any] = {}
        if timezone is not None:
            params["timezone"] = timezone
        if position is not None:
            params["position"] = position
        if exclude_post_id is not None:
            params["excludePostId"] = exclude_post_id
        return self._client._request("GET", "/api/posts/queue-slot", params=params)


class AsyncPostsResource:
    """Async version of :class:`PostsResource`.

    Every method is an ``async`` coroutine with the same signature and
    behaviour as its synchronous counterpart.

    Example::

        async with AsyncBulkPublish("bp_key") as bp:
            posts = await bp.posts.list(status="published")
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    async def list(self, **kwargs: Any) -> PostList:
        """List posts — see :meth:`PostsResource.list` for full docs."""
        params = _build_list_params(kwargs)
        return await self._client._request("GET", "/api/posts", params=params)

    async def get(self, post_id: str) -> Post:
        """Get a post — see :meth:`PostsResource.get` for full docs."""
        return await self._client._request("GET", f"/api/posts/{post_id}")

    async def create(self, **kwargs: Any) -> Post:
        """Create a post — see :meth:`PostsResource.create` for full docs."""
        body = _build_create_body(kwargs)
        return await self._client._request("POST", "/api/posts", json=body)

    async def update(self, post_id: str, **fields: Any) -> Post:
        """Update a post — see :meth:`PostsResource.update` for full docs."""
        body = _snake_to_camel_dict(fields)
        return await self._client._request("PUT", f"/api/posts/{post_id}", json=body)

    async def patch(
        self,
        post_id: str,
        *,
        assigned_user_id: Any = _UNSET,
        recurring_schedule_id: Any = _UNSET,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Change assignee / repeat-schedule link — see :meth:`PostsResource.patch`."""
        body = _build_patch_body(assigned_user_id, recurring_schedule_id, if_unmodified_since)
        return await self._client._request("PATCH", f"/api/posts/{post_id}", json=body)

    async def delete(self, post_id: str) -> Dict[str, Any]:
        """Delete a post — see :meth:`PostsResource.delete` for full docs."""
        return await self._client._request("DELETE", f"/api/posts/{post_id}")

    async def publish(self, post_id: str) -> Post:
        """Publish a post now — see :meth:`PostsResource.publish`."""
        return await self._client._request("POST", f"/api/posts/{post_id}/publish")

    async def retry(self, post_id: str, *, republish: bool = False) -> Post:
        """Retry a failed post — see :meth:`PostsResource.retry`."""
        body = {"republish": True} if republish else None
        return await self._client._request("POST", f"/api/posts/{post_id}/retry", json=body)

    async def approve(
        self,
        post_id: str,
        when_late: Optional[str] = None,
        *,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Approve a pending post — see :meth:`PostsResource.approve`."""
        body: Dict[str, Any] = {}
        if when_late is not None:
            body["whenLate"] = when_late
        if if_unmodified_since is not None:
            body["ifUnmodifiedSince"] = if_unmodified_since
        return await self._client._request("POST", f"/api/posts/{post_id}/approve", json=body or None)

    async def reject(
        self,
        post_id: str,
        *,
        reason: Optional[str] = None,
        if_unmodified_since: Optional[str] = None,
    ) -> Post:
        """Reject a pending post — see :meth:`PostsResource.reject`."""
        body: Dict[str, Any] = {}
        if reason is not None:
            body["reason"] = reason
        if if_unmodified_since is not None:
            body["ifUnmodifiedSince"] = if_unmodified_since
        return await self._client._request("POST", f"/api/posts/{post_id}/reject", json=body)

    async def metrics(self, post_id: str) -> PostMetrics:
        """Get post metrics — see :meth:`PostsResource.metrics`."""
        return await self._client._request("GET", f"/api/posts/{post_id}/metrics")

    async def publish_as_story(
        self, post_id: str, *, platform: Literal["facebook", "instagram"]
    ) -> Post:
        """Publish as story — see :meth:`PostsResource.publish_as_story`."""
        return await self._client._request(
            "POST", f"/api/posts/{post_id}/story", json={"platform": platform}
        )

    async def bulk(self, *, action: str, post_ids: List[str], scheduled_at: Optional[str] = None) -> BulkOperationResult:
        """Bulk operation (at most 100 ``post_ids``) — see :meth:`PostsResource.bulk`."""
        body: Dict[str, Any] = {"action": action, "postIds": post_ids}
        if scheduled_at is not None:
            body["scheduledAt"] = scheduled_at
        return await self._client._request("POST", "/api/posts/bulk", json=body)

    async def share(self, post_id: str, *, regenerate: bool = False) -> Dict[str, Any]:
        """Review link — see :meth:`PostsResource.share`."""
        return await self._client._request("POST", f"/api/posts/{post_id}/share", json={"regenerate": regenerate})

    async def unshare(self, post_id: str) -> Dict[str, Any]:
        """Revoke review link — see :meth:`PostsResource.unshare`."""
        return await self._client._request("DELETE", f"/api/posts/{post_id}/share")

    async def engagement(self, post_id: str, *, comments_limit: Optional[int] = None, reactions_limit: Optional[int] = None) -> Dict[str, Any]:
        """Engagement — see :meth:`PostsResource.engagement`."""
        params: Dict[str, Any] = {}
        if comments_limit is not None:
            params["commentsLimit"] = comments_limit
        if reactions_limit is not None:
            params["reactionsLimit"] = reactions_limit
        return await self._client._request("GET", f"/api/posts/{post_id}/engagement", params=params)

    async def reply_to_comment(self, post_id: str, *, post_platform_id: int, comment_id: str, text: str, root_comment_id: Optional[str] = None) -> Dict[str, Any]:
        """Reply to a comment — see :meth:`PostsResource.reply_to_comment`."""
        body: Dict[str, Any] = {"postPlatformId": post_platform_id, "commentId": comment_id, "text": text}
        if root_comment_id is not None:
            body["rootCommentId"] = root_comment_id
        return await self._client._request("POST", f"/api/posts/{post_id}/comments/reply", json=body)

    async def moderate_comment(self, post_id: str, *, post_platform_id: int, comment_id: str, action: str) -> Dict[str, Any]:
        """Moderate a comment — see :meth:`PostsResource.moderate_comment`."""
        body = {"postPlatformId": post_platform_id, "commentId": comment_id, "action": action}
        return await self._client._request("POST", f"/api/posts/{post_id}/comments/moderate", json=body)

    async def queue_slot(self, *, timezone: Optional[str] = None, position: Optional[str] = None, exclude_post_id: Optional[int] = None) -> QueueSlot:
        """Queue slot — see :meth:`PostsResource.queue_slot`."""
        params: Dict[str, Any] = {}
        if timezone is not None:
            params["timezone"] = timezone
        if position is not None:
            params["position"] = position
        if exclude_post_id is not None:
            params["excludePostId"] = exclude_post_id
        return await self._client._request("GET", "/api/posts/queue-slot", params=params)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_SNAKE_TO_CAMEL = {
    "scheduled_at": "scheduledAt",
    "media_files": "mediaFiles",
    "label_ids": "labels",
    "post_format": "postFormat",
    "platform_specific": "platformSpecific",
    "platform_content": "platformContent",
    "platform_media_file_ids": "platformMediaFileIds",
    "delete_media_after_publish": "deleteMediaAfterPublish",
    "thread_parts": "threadParts",
    "post_type_overrides": "postTypeOverrides",
    "channel_id": "channelId",
    "label_id": "labelId",
    "label_mode": "labelMode",
    "from_date": "from",
    "to_date": "to",
    "sort_order": "order",
    "post_ids": "postIds",
    "request_approval": "requestApproval",
    "publish_when_approved": "publishWhenApproved",
    "approval_status": "approvalStatus",
    "link_tracking_override": "linkTrackingOverride",
    "if_unmodified_since": "ifUnmodifiedSince",
    "platform_thread_parts": "platformThreadParts",
    "repeat_schedule": "repeatSchedule",
    "auto_plug_enabled": "autoPlugEnabled",
    "auto_plug_text": "autoPlugText",
    "auto_plug_threshold": "autoPlugThreshold",
    "auto_repost_enabled": "autoRepostEnabled",
    "auto_repost_threshold": "autoRepostThreshold",
    "scheduled_from": "scheduledFrom",
    "scheduled_to": "scheduledTo",
    "assigned_to": "assignedTo",
}


def _snake_to_camel_dict(d: Dict[str, Any]) -> Dict[str, Any]:
    """Convert a dict with snake_case keys to camelCase using the known mapping."""
    return {_SNAKE_TO_CAMEL.get(k, k): v for k, v in d.items() if v is not None}


# Query-string spellings that differ from the request-BODY spelling of the same
# concept. `_SNAKE_TO_CAMEL` is shared with the create/update body builders,
# where `label_ids` really is `labels` — but the filter on GET /api/posts is
# `labelIds`, and sending `labels` there filtered nothing at all, silently. The
# sync `list()` always spelled it correctly; only the async client went through
# this helper, so async callers lost their label filter with no error.
_LIST_PARAM_OVERRIDES: Dict[str, str] = {
    "label_ids": "labelIds",
}

# Accepted for backwards compatibility and then dropped: there is no server
# parameter behind `sort_by`, and never was. The synchronous `list()` drops it
# too — without this the async client would put a junk `sort_by=` on the wire
# and the two clients would disagree about what they send.
_LIST_PARAMS_DROPPED = frozenset({"sort_by"})


def _build_list_params(kwargs: Dict[str, Any]) -> Dict[str, Any]:
    """Build query params dict from list() kwargs."""
    params: Dict[str, Any] = {}
    for k, v in kwargs.items():
        if v is None or k in _LIST_PARAMS_DROPPED:
            continue
        camel = _LIST_PARAM_OVERRIDES.get(k) or _SNAKE_TO_CAMEL.get(k, k)
        if k == "label_ids" and isinstance(v, list):
            params[camel] = ",".join(v)
        elif k == "recurring":
            # The server matches the literal string "true"; a Python bool
            # would go out as "True" and filter nothing.
            if v:
                params[camel] = "true"
        else:
            params[camel] = v
    return params


def _build_patch_body(
    assigned_user_id: Any, recurring_schedule_id: Any, if_unmodified_since: Optional[str]
) -> Dict[str, Any]:
    """Build the PATCH body, keeping an explicit ``None`` (it clears the field)."""
    body: Dict[str, Any] = {}
    if assigned_user_id is not _UNSET:
        body["assignedUserId"] = assigned_user_id
    if recurring_schedule_id is not _UNSET:
        body["recurringScheduleId"] = recurring_schedule_id
    if if_unmodified_since is not None:
        body["ifUnmodifiedSince"] = if_unmodified_since
    return body


def _build_create_body(kwargs: Dict[str, Any]) -> Dict[str, Any]:
    """Build JSON body from create() kwargs."""
    return _snake_to_camel_dict(kwargs)
