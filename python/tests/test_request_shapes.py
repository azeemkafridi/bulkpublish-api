"""What the SDK puts on the wire for the calls whose shape is easy to get wrong."""

import json

import httpx
import pytest
import respx

from bulkpublish import AsyncBulkPublish, BulkPublish

BASE = "https://api.test"


def _body(route: respx.Route) -> dict:
    return json.loads(route.calls.last.request.content)


@respx.mock
def test_update_sends_if_unmodified_since_in_camel_case() -> None:
    route = respx.put(f"{BASE}/api/posts/7").mock(return_value=httpx.Response(200, json={}))
    BulkPublish("bp_test", base_url=BASE).posts.update(
        "7", content="x", if_unmodified_since="2026-12-01T10:00:00.123Z", platform_thread_parts={"x": []}
    )
    assert _body(route) == {
        "content": "x",
        "ifUnmodifiedSince": "2026-12-01T10:00:00.123Z",
        "platformThreadParts": {"x": []},
    }


@respx.mock
async def test_async_update_sends_if_unmodified_since_in_camel_case() -> None:
    route = respx.put(f"{BASE}/api/posts/7").mock(return_value=httpx.Response(200, json={}))
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.posts.update("7", if_unmodified_since="2026-12-01T10:00:00.123Z")
    assert _body(route) == {"ifUnmodifiedSince": "2026-12-01T10:00:00.123Z"}


CREATE_KWARGS = dict(
    content="hi",
    channels=[{"channelId": "1", "platform": "x"}],
    platform_thread_parts={"x": [{"content": "a"}, {"content": "b"}]},
    repeat_schedule={"frequency": "daily", "timeOfDay": "09:00"},
    auto_plug_enabled=True,
    auto_plug_text="Link in bio",
    auto_plug_threshold=10,
    auto_repost_enabled=True,
    auto_repost_threshold=20,
)
CREATE_EXPECTED = {
    "platformThreadParts": {"x": [{"content": "a"}, {"content": "b"}]},
    "repeatSchedule": {"frequency": "daily", "timeOfDay": "09:00"},
    "autoPlugEnabled": True,
    "autoPlugText": "Link in bio",
    "autoPlugThreshold": 10,
    "autoRepostEnabled": True,
    "autoRepostThreshold": 20,
}


@respx.mock
def test_create_forwards_new_fields() -> None:
    route = respx.post(f"{BASE}/api/posts").mock(return_value=httpx.Response(201, json={}))
    BulkPublish("bp_test", base_url=BASE).posts.create(**CREATE_KWARGS)
    body = _body(route)
    for key, value in CREATE_EXPECTED.items():
        assert body[key] == value


@respx.mock
async def test_async_create_forwards_new_fields() -> None:
    route = respx.post(f"{BASE}/api/posts").mock(return_value=httpx.Response(201, json={}))
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.posts.create(**CREATE_KWARGS)
    body = _body(route)
    for key, value in CREATE_EXPECTED.items():
        assert body[key] == value


LIST_EXPECTED = {
    "scheduledFrom": "2026-12-01",
    "scheduledTo": "2026-12-31",
    "recurring": "true",
    "assignedTo": "unassigned",
}


@respx.mock
def test_list_sends_new_filters() -> None:
    route = respx.get(f"{BASE}/api/posts").mock(return_value=httpx.Response(200, json={}))
    BulkPublish("bp_test", base_url=BASE).posts.list(
        scheduled_from="2026-12-01", scheduled_to="2026-12-31", recurring=True, assigned_to="unassigned"
    )
    assert dict(route.calls.last.request.url.params) == LIST_EXPECTED


@respx.mock
async def test_async_list_sends_new_filters() -> None:
    route = respx.get(f"{BASE}/api/posts").mock(return_value=httpx.Response(200, json={}))
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.posts.list(
            scheduled_from="2026-12-01", scheduled_to="2026-12-31", recurring=True, assigned_to="unassigned"
        )
    assert dict(route.calls.last.request.url.params) == LIST_EXPECTED


@respx.mock
def test_patch_sends_explicit_null_and_omits_unset() -> None:
    route = respx.patch(f"{BASE}/api/posts/7").mock(return_value=httpx.Response(200, json={}))
    bp = BulkPublish("bp_test", base_url=BASE)
    bp.posts.patch("7", recurring_schedule_id=None)
    assert _body(route) == {"recurringScheduleId": None}
    bp.posts.patch("7", assigned_user_id="user_1", if_unmodified_since="2026-12-01T10:00:00.000Z")
    assert _body(route) == {"assignedUserId": "user_1", "ifUnmodifiedSince": "2026-12-01T10:00:00.000Z"}


@respx.mock
async def test_async_patch() -> None:
    route = respx.patch(f"{BASE}/api/posts/7").mock(return_value=httpx.Response(200, json={}))
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.posts.patch("7", assigned_user_id=None, recurring_schedule_id=3)
    assert _body(route) == {"assignedUserId": None, "recurringScheduleId": 3}


@respx.mock
def test_channel_mentions() -> None:
    route = respx.get(f"{BASE}/api/channels/12/mentions").mock(
        return_value=httpx.Response(200, json={"users": []})
    )
    assert BulkPublish("bp_test", base_url=BASE).channels.mentions("12", q="acme") == {"users": []}
    assert dict(route.calls.last.request.url.params) == {"q": "acme"}


@respx.mock
async def test_async_channel_mentions() -> None:
    route = respx.get(f"{BASE}/api/channels/12/mentions").mock(
        return_value=httpx.Response(200, json={"users": []})
    )
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.channels.mentions("12", q="acme")
    assert dict(route.calls.last.request.url.params) == {"q": "acme"}


@respx.mock
def test_options_reconnect_raises_conflict() -> None:
    from bulkpublish import ConflictError

    respx.get(f"{BASE}/api/channels/5/options").mock(
        return_value=httpx.Response(409, json={"error": "Pinterest needs to be reconnected", "code": "CHANNEL_NEEDS_RECONNECT"})
    )
    with pytest.raises(ConflictError):
        BulkPublish("bp_test", base_url=BASE).channels.options("5")


@respx.mock
def test_options_sends_type_taxonomy_and_post_type() -> None:
    route = respx.get(f"{BASE}/api/channels/12/options").mock(return_value=httpx.Response(200, json={"type": "terms", "items": []}))
    channels = BulkPublish("bp_test", base_url=BASE).channels
    channels.options("12", type="terms", taxonomy="category")
    assert dict(route.calls.last.request.url.params) == {"type": "terms", "taxonomy": "category"}
    channels.options("12", type="parents", post_type="docs")
    assert dict(route.calls.last.request.url.params) == {"type": "parents", "postType": "docs"}


@respx.mock
def test_channel_update_sends_default_blog_id_and_null_to_clear_it() -> None:
    route = respx.patch(f"{BASE}/api/channels/9").mock(return_value=httpx.Response(200, json={"success": True}))
    channels = BulkPublish("bp_test", base_url=BASE).channels
    channels.update("9", default_blog_id="123")
    assert _body(route) == {"defaultBlogId": "123"}
    channels.update("9", default_blog_id=None)
    assert _body(route) == {"defaultBlogId": None}
    channels.update("9", metrics_sync_enabled=True)
    assert _body(route) == {"metricsSyncEnabled": True}


@respx.mock
async def test_async_channel_update_and_options() -> None:
    update = respx.patch(f"{BASE}/api/channels/9").mock(return_value=httpx.Response(200, json={"success": True}))
    options = respx.get(f"{BASE}/api/channels/9/options").mock(return_value=httpx.Response(200, json={"type": "types", "items": []}))
    async with AsyncBulkPublish("bp_test", base_url=BASE) as bp:
        await bp.channels.update("9", default_blog_id=None)
        await bp.channels.options("9", type="types")
    assert _body(update) == {"defaultBlogId": None}
    assert dict(options.calls.last.request.url.params) == {"type": "types"}
