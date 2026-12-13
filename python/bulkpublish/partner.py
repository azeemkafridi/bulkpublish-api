"""The partner API (``client.partner``): customer workspaces and your own network apps.

Every call here acts on your partner workspace itself, whatever ``workspace``
the client was given: the ``BulkPublish-Workspace`` header is never sent to
these routes. A workspace that is not a partner gets 403 ``NOT_A_PARTNER``.
Join from the app (API page, Partner program). API keys only.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Dict, List, Optional

if TYPE_CHECKING:
    from .client import _BaseClient

from .types import AppCredential, CustomerWorkspace, ListCustomerWorkspacesResponse, PartnerSettings

#: ``meta`` covers Facebook Pages and Instagram; ``google`` covers Google
#: Business Profile and YouTube. Every other network keeps using ours.
APP_CREDENTIAL_PROVIDERS = ("meta", "google")

_UNSET: Any = object()


def _list_params(external_id: Optional[str], limit: Optional[int], before: Optional[int]) -> Dict[str, Any]:
    params: Dict[str, Any] = {}
    if external_id is not None:
        params["externalId"] = external_id
    if limit is not None:
        params["limit"] = limit
    if before is not None:
        params["before"] = before
    return params


def _create_body(name: str, external_id: Optional[str]) -> Dict[str, Any]:
    body: Dict[str, Any] = {"name": name}
    if external_id is not None:
        body["externalId"] = external_id
    return body


def _update_body(name: Any, external_id: Any) -> Dict[str, Any]:
    body: Dict[str, Any] = {}
    if name is not _UNSET:
        body["name"] = name
    if external_id is not _UNSET:
        body["externalId"] = external_id
    return body


def _credential_body(
    client_id: str,
    client_secret: str,
    instagram_app_id: Optional[str],
    instagram_app_secret: Optional[str],
    config_id: Optional[str],
    messaging_config_id: Optional[str],
    instagram_config_id: Optional[str],
) -> Dict[str, Any]:
    body: Dict[str, Any] = {"clientId": client_id, "clientSecret": client_secret}
    for key, value in (
        ("instagramAppId", instagram_app_id),
        ("instagramAppSecret", instagram_app_secret),
        ("configId", config_id),
        ("messagingConfigId", messaging_config_id),
        ("instagramConfigId", instagram_config_id),
    ):
        if value is not None:
            body[key] = value
    return body


class PartnerWorkspacesResource:
    """Customer workspaces (``client.partner.workspaces``): one per customer.

    To act in one, use ``client.for_workspace(workspace_id)`` or
    ``client.for_workspace("ext:" + your_id)``.
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    def list(
        self, *, external_id: Optional[str] = None, limit: Optional[int] = None, before: Optional[int] = None
    ) -> ListCustomerWorkspacesResponse:
        """Your customer workspaces, newest first.

        Args:
            external_id: Only the workspace with this id of yours.
            limit: 1 to 100 (default 50).
            before: The ``nextBefore`` of the previous page.

        Returns:
            ``{"workspaces": [...], "nextBefore": int | None}``.
        """
        return self._client._request("GET", "/api/partner/workspaces", params=_list_params(external_id, limit, before))

    def create(self, *, name: str, external_id: Optional[str] = None) -> Dict[str, CustomerWorkspace]:
        """Create a workspace for one customer, on the ``partner`` plan, with its own usage limits.

        Your workspace's owner owns it and the key's owner is added as an
        admin. Refused with 403 ``LIMIT_REACHED`` once you hold as many as your
        partnership allows, and 409 ``CONFLICT`` for an ``external_id`` you
        already use.

        Args:
            name: Up to 100 characters.
            external_id: Your own id for this customer: up to 255 of
                ``A-Z a-z 0-9 . _ : @ / -``.

        Returns:
            ``{"workspace": {...}}``.
        """
        return self._client._request("POST", "/api/partner/workspaces", json=_create_body(name, external_id))

    def get(self, workspace_id: int) -> Dict[str, CustomerWorkspace]:
        """One customer workspace (404 when it is not one of yours). Returns ``{"workspace": {...}}``."""
        return self._client._request("GET", f"/api/partner/workspaces/{workspace_id}")

    def update(self, workspace_id: int, *, name: Any = _UNSET, external_id: Any = _UNSET) -> Dict[str, CustomerWorkspace]:
        """Rename it or change your id for it. ``external_id=None`` clears it.

        Only the arguments you pass are sent. 409 ``CONFLICT`` for an
        ``external_id`` you already use.
        """
        return self._client._request(
            "PATCH", f"/api/partner/workspaces/{workspace_id}", json=_update_body(name, external_id)
        )

    def delete(self, workspace_id: int) -> Dict[str, Any]:
        """Delete the workspace and everything in it: its connected accounts,
        posts, media and schedules. Cannot be undone."""
        return self._client._request("DELETE", f"/api/partner/workspaces/{workspace_id}")


class PartnerAppCredentialsResource:
    """Your own Meta and Google apps (``client.partner.app_credentials``), so
    your customers see your product's name on the network's permission screen."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    def list(self) -> Dict[str, List[AppCredential]]:
        """The apps you registered. Secrets are never returned. Returns ``{"appCredentials": [...]}``."""
        return self._client._request("GET", "/api/partner/app-credentials")

    def put(
        self,
        provider: str,
        *,
        client_id: str,
        client_secret: str,
        instagram_app_id: Optional[str] = None,
        instagram_app_secret: Optional[str] = None,
        config_id: Optional[str] = None,
        messaging_config_id: Optional[str] = None,
        instagram_config_id: Optional[str] = None,
    ) -> Dict[str, AppCredential]:
        """Register (or replace) your app for ``meta`` or ``google``.

        New connections in your customer workspaces go through it from then
        on; accounts already connected keep the app they connected with until
        reconnected. You keep the app approved with the network. Sending a
        different ``client_id`` replaces the app; the previous one keeps
        refreshing the accounts it connected. The response's
        ``appCredential["setup"]`` lists what to enter in your app's settings
        with that network.

        Args:
            provider: ``meta`` (Facebook Pages and Instagram) or ``google``
                (Google Business Profile and YouTube).
            instagram_app_id: Meta only, with ``instagram_app_secret``: an
                Instagram app for Instagram sign-in.
            config_id: Meta only: a Facebook Login for Business configuration.
        """
        body = _credential_body(
            client_id, client_secret, instagram_app_id, instagram_app_secret,
            config_id, messaging_config_id, instagram_config_id,
        )
        return self._client._request("PUT", f"/api/partner/app-credentials/{provider}", json=body)

    def delete(self, provider: str) -> Dict[str, Any]:
        """Stop using your app: new connections go through ours again.
        Accounts connected through yours keep working until reconnected."""
        return self._client._request("DELETE", f"/api/partner/app-credentials/{provider}")


class PartnerResource:
    """The partner API (``client.partner``), for products that publish for their own customers.

    Example::

        ws = bp.partner.workspaces.create(name="Salon 42", external_id="salon-42")["workspace"]
        customer = bp.for_workspace("ext:salon-42")
        link = customer.client_connect_links.create(
            name="Salon 42", return_url="https://app.example.com/social/connected"
        )
        print(link["url"])
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client
        self.workspaces = PartnerWorkspacesResource(client)
        self.app_credentials = PartnerAppCredentialsResource(client)

    def get(self) -> Dict[str, PartnerSettings]:
        """Your partnership: how many customer workspaces you hold and may
        hold, and the return origins for connect links. Returns ``{"partner": {...}}``."""
        return self._client._request("GET", "/api/partner")

    def update(self, *, connect_return_origins: List[str]) -> Dict[str, Any]:
        """Set the origins a client connect link may send your customer back to
        when they finish (``return_url``): exact https origins with no path, up
        to 10. Removing an origin also stops links already handed out from
        returning there."""
        return self._client._request("PATCH", "/api/partner", json={"connectReturnOrigins": connect_return_origins})


class AsyncPartnerWorkspacesResource:
    """Async variant of :class:`PartnerWorkspacesResource`."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    async def list(
        self, *, external_id: Optional[str] = None, limit: Optional[int] = None, before: Optional[int] = None
    ) -> ListCustomerWorkspacesResponse:
        return await self._client._request(
            "GET", "/api/partner/workspaces", params=_list_params(external_id, limit, before)
        )

    async def create(self, *, name: str, external_id: Optional[str] = None) -> Dict[str, CustomerWorkspace]:
        return await self._client._request("POST", "/api/partner/workspaces", json=_create_body(name, external_id))

    async def get(self, workspace_id: int) -> Dict[str, CustomerWorkspace]:
        return await self._client._request("GET", f"/api/partner/workspaces/{workspace_id}")

    async def update(
        self, workspace_id: int, *, name: Any = _UNSET, external_id: Any = _UNSET
    ) -> Dict[str, CustomerWorkspace]:
        return await self._client._request(
            "PATCH", f"/api/partner/workspaces/{workspace_id}", json=_update_body(name, external_id)
        )

    async def delete(self, workspace_id: int) -> Dict[str, Any]:
        return await self._client._request("DELETE", f"/api/partner/workspaces/{workspace_id}")


class AsyncPartnerAppCredentialsResource:
    """Async variant of :class:`PartnerAppCredentialsResource`."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    async def list(self) -> Dict[str, List[AppCredential]]:
        return await self._client._request("GET", "/api/partner/app-credentials")

    async def put(
        self,
        provider: str,
        *,
        client_id: str,
        client_secret: str,
        instagram_app_id: Optional[str] = None,
        instagram_app_secret: Optional[str] = None,
        config_id: Optional[str] = None,
        messaging_config_id: Optional[str] = None,
        instagram_config_id: Optional[str] = None,
    ) -> Dict[str, AppCredential]:
        body = _credential_body(
            client_id, client_secret, instagram_app_id, instagram_app_secret,
            config_id, messaging_config_id, instagram_config_id,
        )
        return await self._client._request("PUT", f"/api/partner/app-credentials/{provider}", json=body)

    async def delete(self, provider: str) -> Dict[str, Any]:
        return await self._client._request("DELETE", f"/api/partner/app-credentials/{provider}")


class AsyncPartnerResource:
    """Async variant of :class:`PartnerResource`."""

    def __init__(self, client: _BaseClient) -> None:
        self._client = client
        self.workspaces = AsyncPartnerWorkspacesResource(client)
        self.app_credentials = AsyncPartnerAppCredentialsResource(client)

    async def get(self) -> Dict[str, PartnerSettings]:
        return await self._client._request("GET", "/api/partner")

    async def update(self, *, connect_return_origins: List[str]) -> Dict[str, Any]:
        return await self._client._request(
            "PATCH", "/api/partner", json={"connectReturnOrigins": connect_return_origins}
        )
