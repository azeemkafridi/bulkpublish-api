"""Partner API, webhook endpoints, the workspace header and signature checks."""

import hashlib
import hmac
import json
import time

import httpx
import pytest
import respx

from bulkpublish import AsyncBulkPublish, BulkPublish, verify_webhook_signature

BASE = "https://api.test"
WS = "BulkPublish-Workspace"


def _ok(body=None):
    return httpx.Response(200, json=body if body is not None else {})


# -- workspace header --------------------------------------------------------


@respx.mock
def test_no_workspace_header_by_default() -> None:
    route = respx.get(f"{BASE}/api/channels").mock(return_value=_ok({"channels": []}))
    BulkPublish("bp_test", base_url=BASE).channels.list()
    assert WS not in route.calls.last.request.headers


@respx.mock
def test_workspace_option_sends_header() -> None:
    route = respx.get(f"{BASE}/api/channels").mock(return_value=_ok({"channels": []}))
    BulkPublish("bp_test", base_url=BASE, workspace=456).channels.list()
    assert route.calls.last.request.headers[WS] == "456"


@respx.mock
def test_for_workspace_scopes_a_new_client_and_leaves_the_original() -> None:
    route = respx.get(f"{BASE}/api/webhook-endpoints").mock(return_value=_ok({"webhookEndpoints": []}))
    root = BulkPublish("bp_test", base_url=BASE)
    customer = root.for_workspace("ext:salon-42")
    assert customer.workspace == "ext:salon-42" and root.workspace is None
    customer.webhooks.list()
    root.webhooks.list()
    assert route.calls[0].request.headers[WS] == "ext:salon-42"
    assert WS not in route.calls[1].request.headers


@respx.mock
def test_partner_routes_never_get_the_header() -> None:
    r1 = respx.get(f"{BASE}/api/partner").mock(return_value=_ok({"partner": {}}))
    r2 = respx.get(f"{BASE}/api/partner/workspaces").mock(return_value=_ok({"workspaces": [], "nextBefore": None}))
    r3 = respx.get(f"{BASE}/api/partner/app-credentials").mock(return_value=_ok({"appCredentials": []}))
    customer = BulkPublish("bp_test", base_url=BASE, workspace=456)
    customer.partner.get()
    customer.partner.workspaces.list()
    customer.partner.app_credentials.list()
    for r in (r1, r2, r3):
        assert WS not in r.calls.last.request.headers


@pytest.mark.parametrize("bad", ["salon-42", 0, "ext:", "-3", True])
def test_malformed_workspace_is_refused(bad) -> None:
    with pytest.raises(ValueError):
        BulkPublish("bp_test", base_url=BASE, workspace=bad)


@respx.mock
async def test_async_client_sends_header_except_to_partner_routes() -> None:
    posts = respx.get(f"{BASE}/api/posts/1").mock(return_value=_ok())
    partner = respx.get(f"{BASE}/api/partner").mock(return_value=_ok())
    async with AsyncBulkPublish("bp_test", base_url=BASE).for_workspace(456) as bp:
        await bp.posts.get(1)
        await bp.partner.get()
    assert posts.calls.last.request.headers[WS] == "456"
    assert WS not in partner.calls.last.request.headers


# -- partner resource --------------------------------------------------------


@respx.mock
def test_customer_workspaces_crud() -> None:
    lst = respx.get(f"{BASE}/api/partner/workspaces").mock(return_value=_ok({"workspaces": [], "nextBefore": None}))
    create = respx.post(f"{BASE}/api/partner/workspaces").mock(return_value=httpx.Response(201, json={"workspace": {}}))
    patch = respx.patch(f"{BASE}/api/partner/workspaces/7").mock(return_value=_ok({"workspace": {}}))
    delete = respx.delete(f"{BASE}/api/partner/workspaces/7").mock(return_value=_ok({"success": True}))
    bp = BulkPublish("bp_test", base_url=BASE)
    bp.partner.workspaces.list(external_id="salon-42", limit=10, before=99)
    bp.partner.workspaces.create(name="Salon 42", external_id="salon-42")
    bp.partner.workspaces.update(7, external_id=None)
    bp.partner.workspaces.delete(7)
    assert dict(lst.calls.last.request.url.params) == {"externalId": "salon-42", "limit": "10", "before": "99"}
    assert json.loads(create.calls.last.request.content) == {"name": "Salon 42", "externalId": "salon-42"}
    assert json.loads(patch.calls.last.request.content) == {"externalId": None}
    assert delete.called


@respx.mock
def test_partner_update_and_app_credentials() -> None:
    patch = respx.patch(f"{BASE}/api/partner").mock(return_value=_ok())
    put = respx.put(f"{BASE}/api/partner/app-credentials/meta").mock(return_value=_ok({"appCredential": {}}))
    delete = respx.delete(f"{BASE}/api/partner/app-credentials/google").mock(return_value=_ok({"success": True}))
    bp = BulkPublish("bp_test", base_url=BASE)
    bp.partner.update(connect_return_origins=["https://app.example.com"])
    bp.partner.app_credentials.put("meta", client_id="a", client_secret="b", config_id="c")
    bp.partner.app_credentials.delete("google")
    assert json.loads(patch.calls.last.request.content) == {"connectReturnOrigins": ["https://app.example.com"]}
    assert json.loads(put.calls.last.request.content) == {"clientId": "a", "clientSecret": "b", "configId": "c"}
    assert delete.called


@respx.mock
def test_client_connect_link_return_url() -> None:
    route = respx.post(f"{BASE}/api/client-connect-links").mock(return_value=httpx.Response(201, json={}))
    bp = BulkPublish("bp_test", base_url=BASE)
    bp.client_connect_links.create(name="Salon", return_url="https://app.example.com/done")
    assert json.loads(route.calls.last.request.content) == {"name": "Salon", "returnUrl": "https://app.example.com/done"}
    bp.client_connect_links.create(name="Salon")
    assert json.loads(route.calls.last.request.content) == {"name": "Salon"}


# -- webhooks resource -------------------------------------------------------


@respx.mock
def test_webhook_endpoints_methods_and_bodies() -> None:
    create = respx.post(f"{BASE}/api/webhook-endpoints").mock(return_value=httpx.Response(201, json={}))
    get = respx.get(f"{BASE}/api/webhook-endpoints/3").mock(return_value=_ok())
    patch = respx.patch(f"{BASE}/api/webhook-endpoints/3").mock(return_value=_ok())
    deliveries = respx.get(f"{BASE}/api/webhook-endpoints/3/deliveries").mock(return_value=_ok())
    test = respx.post(f"{BASE}/api/webhook-endpoints/3/test").mock(return_value=httpx.Response(202, json={}))
    redeliver = respx.post(f"{BASE}/api/webhook-endpoints/3/deliveries/11/redeliver").mock(
        return_value=httpx.Response(202, json={})
    )
    delete = respx.delete(f"{BASE}/api/webhook-endpoints/3").mock(return_value=_ok())
    w = BulkPublish("bp_test", base_url=BASE).webhooks
    w.create(url="https://hooks.example.com/bp", events=["post.published"], include_child_workspaces=True)
    w.get(3)
    w.update(3, is_active=True, rotate_secret=True)
    w.deliveries(3, limit=20, before=50)
    w.test(3)
    w.redeliver(3, 11)
    w.delete(3)
    assert json.loads(create.calls.last.request.content) == {
        "url": "https://hooks.example.com/bp", "events": ["post.published"], "includeChildWorkspaces": True,
    }
    assert json.loads(patch.calls.last.request.content) == {"isActive": True, "rotateSecret": True}
    assert dict(deliveries.calls.last.request.url.params) == {"limit": "20", "before": "50"}
    assert all(r.called for r in (get, test, redeliver, delete))


# -- signature ---------------------------------------------------------------

SECRET = "whsec_test"
BODY = b'{"id":"evt_1","type":"webhook.test"}'
NOW = 1_797_143_456


def _sign(t: int, body: bytes = BODY, secret: str = SECRET) -> str:
    mac = hmac.new(secret.encode(), str(t).encode() + b"." + body, hashlib.sha256).hexdigest()
    return f"t={t},v1={mac}"


@pytest.fixture
def frozen_now(monkeypatch):
    monkeypatch.setattr(time, "time", lambda: NOW)


def test_signature_accepts_bytes_and_str(frozen_now) -> None:
    assert verify_webhook_signature(BODY, _sign(NOW), SECRET)
    assert verify_webhook_signature(BODY.decode(), _sign(NOW - 10), SECRET)


def test_signature_rejects_tampering_and_garbage(frozen_now) -> None:
    assert not verify_webhook_signature(BODY + b" ", _sign(NOW), SECRET)
    assert not verify_webhook_signature(BODY, _sign(NOW, secret="whsec_other"), SECRET)
    assert not verify_webhook_signature(BODY, None, SECRET)
    assert not verify_webhook_signature(BODY, "", SECRET)
    assert not verify_webhook_signature(BODY, f"t={NOW}", SECRET)
    assert not verify_webhook_signature(BODY, f"t={NOW},v1=zz", SECRET)


def test_signature_tolerance(frozen_now) -> None:
    assert not verify_webhook_signature(BODY, _sign(NOW - 301), SECRET)
    assert not verify_webhook_signature(BODY, _sign(NOW + 301), SECRET)
    assert verify_webhook_signature(BODY, _sign(NOW - 301), SECRET, tolerance_seconds=600)
    assert verify_webhook_signature(BODY, _sign(NOW - 100_000), SECRET, tolerance_seconds=0)


def test_signature_any_v1_may_match(frozen_now) -> None:
    header = f"t={NOW},v1={'0' * 64},{_sign(NOW).split(',')[1]}"
    assert verify_webhook_signature(BODY, header, SECRET)
