"""Webhook endpoints (``client.webhooks``) and delivery signature checks.

Signed calls to your own URL when a post finishes or an account connects or
loses access. Available to partner workspaces and their customer workspaces;
other workspaces get 403 ``FEATURE_DISABLED`` for now. Up to 10 endpoints per
workspace. Check each delivery with :func:`verify_webhook_signature`.
"""

from __future__ import annotations

import hashlib
import hmac
import re
import time
from typing import TYPE_CHECKING, Any, Dict, List, Optional, Union

if TYPE_CHECKING:
    from .client import _BaseClient

from .types import ListWebhookDeliveriesResponse, WebhookEndpoint

#: Header carrying the delivery's signature: ``t=<unix seconds>,v1=<hex>``.
WEBHOOK_SIGNATURE_HEADER = "BulkPublish-Signature"
#: Header carrying the event type.
WEBHOOK_EVENT_HEADER = "BulkPublish-Event"
#: Header carrying the delivery id.
WEBHOOK_DELIVERY_HEADER = "BulkPublish-Delivery"

_HEX = re.compile(r"[0-9a-fA-F]+")


def verify_webhook_signature(
    raw_body: Union[bytes, bytearray, str],
    header: Optional[str],
    secret: str,
    tolerance_seconds: int = 300,
) -> bool:
    """Check a webhook delivery's ``BulkPublish-Signature`` header.

    The header is ``t=<unix seconds>,v1=<hex>``, where ``v1`` is the hex
    HMAC-SHA256 of ``"<t>.<raw body>"`` keyed with the endpoint's secret.
    Returns ``True`` only when a ``v1`` matches (compared with
    :func:`hmac.compare_digest`) and ``t`` is within ``tolerance_seconds`` of
    now. Pass ``tolerance_seconds=0`` to skip the age check.

    Verify the body exactly as received, before parsing it: re-serialising
    parsed JSON changes the bytes and the signature will not match.

    Example (Flask)::

        @app.post("/webhooks/bulkpublish")
        def bulkpublish_webhook():
            if not verify_webhook_signature(
                request.get_data(), request.headers.get("BulkPublish-Signature"), WEBHOOK_SECRET
            ):
                abort(400)
            event = request.get_json()
            return "", 200
    """
    if not header or not secret:
        return False

    timestamp: Optional[str] = None
    signatures: List[str] = []
    for part in header.split(","):
        key, sep, value = part.partition("=")
        if not sep:
            continue
        key, value = key.strip(), value.strip()
        if key == "t":
            timestamp = value
        elif key == "v1":
            signatures.append(value)
    if not timestamp or not timestamp.isdigit() or not signatures:
        return False

    if tolerance_seconds > 0 and abs(int(time.time()) - int(timestamp)) > tolerance_seconds:
        return False

    body = raw_body.encode("utf-8") if isinstance(raw_body, str) else bytes(raw_body)
    expected = hmac.new(secret.encode("utf-8"), timestamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()

    return any(
        bool(_HEX.fullmatch(sig)) and hmac.compare_digest(sig.lower(), expected) for sig in signatures
    )


def _endpoint_body(**fields: Any) -> Dict[str, Any]:
    names = {
        "url": "url",
        "events": "events",
        "description": "description",
        "include_child_workspaces": "includeChildWorkspaces",
        "is_active": "isActive",
    }
    return {names[k]: v for k, v in fields.items() if v is not None}


def _deliveries_params(limit: Optional[int], before: Optional[int]) -> Dict[str, Any]:
    params: Dict[str, Any] = {}
    if limit is not None:
        params["limit"] = limit
    if before is not None:
        params["before"] = before
    return params


class WebhooksResource:
    """Operations on webhook endpoints (``client.webhooks``)."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    def list(self) -> Dict[str, List[WebhookEndpoint]]:
        """The workspace's endpoints. Returns ``{"webhookEndpoints": [...]}``."""
        return self._client._request("GET", "/api/webhook-endpoints")

    def create(
        self,
        *,
        url: str,
        events: Optional[List[str]] = None,
        description: Optional[str] = None,
        include_child_workspaces: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """Create an endpoint.

        Args:
            url: Public https address. Private and local addresses are refused.
            events: Event types to send (see ``WEBHOOK_EVENT_TYPES``); omit or
                pass ``[]`` for every type.
            description: Up to 200 characters.
            include_child_workspaces: Partners only: also receive every
                customer workspace's events, while the partnership is active.

        Returns:
            ``{"webhookEndpoint": {...}, "secret": "whsec_..."}``. The secret
            is shown only here and when rotated: store it.
        """
        body = _endpoint_body(
            url=url, events=events, description=description, include_child_workspaces=include_child_workspaces
        )
        return self._client._request("POST", "/api/webhook-endpoints", json=body)

    def get(self, endpoint_id: int) -> Dict[str, WebhookEndpoint]:
        """One endpoint. Returns ``{"webhookEndpoint": {...}}``."""
        return self._client._request("GET", f"/api/webhook-endpoints/{endpoint_id}")

    def update(
        self,
        endpoint_id: int,
        *,
        url: Optional[str] = None,
        events: Optional[List[str]] = None,
        description: Optional[str] = None,
        include_child_workspaces: Optional[bool] = None,
        is_active: Optional[bool] = None,
        rotate_secret: bool = False,
    ) -> Dict[str, Any]:
        """Change an endpoint. Only the arguments you pass are sent.

        ``is_active=True`` also turns back on an endpoint we stopped after
        repeated failures. ``rotate_secret=True`` issues a new secret, returned
        as ``secret``; the old one stops signing at once.
        """
        body = _endpoint_body(
            url=url, events=events, description=description,
            include_child_workspaces=include_child_workspaces, is_active=is_active,
        )
        if rotate_secret:
            body["rotateSecret"] = True
        return self._client._request("PATCH", f"/api/webhook-endpoints/{endpoint_id}", json=body)

    def delete(self, endpoint_id: int) -> Dict[str, Any]:
        """Delete an endpoint."""
        return self._client._request("DELETE", f"/api/webhook-endpoints/{endpoint_id}")

    def deliveries(
        self, endpoint_id: int, *, limit: Optional[int] = None, before: Optional[int] = None
    ) -> ListWebhookDeliveriesResponse:
        """Deliveries to an endpoint, newest first, from the last 30 days.

        Args:
            limit: 1 to 100 (default 50).
            before: The ``nextBefore`` of the previous page.
        """
        return self._client._request(
            "GET", f"/api/webhook-endpoints/{endpoint_id}/deliveries", params=_deliveries_params(limit, before)
        )

    def test(self, endpoint_id: int) -> Dict[str, Any]:
        """Queue a ``webhook.test`` event to this endpoint, signed like any other.
        Returns ``{"deliveryId", "eventId"}``. 409 when the endpoint is off."""
        return self._client._request("POST", f"/api/webhook-endpoints/{endpoint_id}/test")

    def redeliver(self, endpoint_id: int, delivery_id: int) -> Dict[str, Any]:
        """Send a failed delivery again, with the same event id. 409 for a delivery that has not failed."""
        return self._client._request(
            "POST", f"/api/webhook-endpoints/{endpoint_id}/deliveries/{delivery_id}/redeliver"
        )


class AsyncWebhooksResource:
    """Async variant of :class:`WebhooksResource`."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    async def list(self) -> Dict[str, List[WebhookEndpoint]]:
        return await self._client._request("GET", "/api/webhook-endpoints")

    async def create(
        self,
        *,
        url: str,
        events: Optional[List[str]] = None,
        description: Optional[str] = None,
        include_child_workspaces: Optional[bool] = None,
    ) -> Dict[str, Any]:
        body = _endpoint_body(
            url=url, events=events, description=description, include_child_workspaces=include_child_workspaces
        )
        return await self._client._request("POST", "/api/webhook-endpoints", json=body)

    async def get(self, endpoint_id: int) -> Dict[str, WebhookEndpoint]:
        return await self._client._request("GET", f"/api/webhook-endpoints/{endpoint_id}")

    async def update(
        self,
        endpoint_id: int,
        *,
        url: Optional[str] = None,
        events: Optional[List[str]] = None,
        description: Optional[str] = None,
        include_child_workspaces: Optional[bool] = None,
        is_active: Optional[bool] = None,
        rotate_secret: bool = False,
    ) -> Dict[str, Any]:
        body = _endpoint_body(
            url=url, events=events, description=description,
            include_child_workspaces=include_child_workspaces, is_active=is_active,
        )
        if rotate_secret:
            body["rotateSecret"] = True
        return await self._client._request("PATCH", f"/api/webhook-endpoints/{endpoint_id}", json=body)

    async def delete(self, endpoint_id: int) -> Dict[str, Any]:
        return await self._client._request("DELETE", f"/api/webhook-endpoints/{endpoint_id}")

    async def deliveries(
        self, endpoint_id: int, *, limit: Optional[int] = None, before: Optional[int] = None
    ) -> ListWebhookDeliveriesResponse:
        return await self._client._request(
            "GET", f"/api/webhook-endpoints/{endpoint_id}/deliveries", params=_deliveries_params(limit, before)
        )

    async def test(self, endpoint_id: int) -> Dict[str, Any]:
        return await self._client._request("POST", f"/api/webhook-endpoints/{endpoint_id}/test")

    async def redeliver(self, endpoint_id: int, delivery_id: int) -> Dict[str, Any]:
        return await self._client._request(
            "POST", f"/api/webhook-endpoints/{endpoint_id}/deliveries/{delivery_id}/redeliver"
        )
