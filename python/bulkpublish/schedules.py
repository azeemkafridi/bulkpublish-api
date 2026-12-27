"""
Schedules resource for the BulkPublish SDK.

Provides methods to create, list, get, update, and delete recurring publishing
schedules.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Dict, List, Optional

if TYPE_CHECKING:
    from .client import _BaseClient

from .types import Schedule


class SchedulesResource:
    """Operations on recurring publishing schedules.

    Access via ``client.schedules``:

    Example::

        bp = BulkPublish("bp_key")
        schedules = bp.schedules.list()
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    def list(self) -> List[Schedule]:
        """List recurring schedules, newest first.

        Capped at 500: a workspace with more gets the 500 most recently
        created. Read any one by id with :meth:`get`.

        Returns:
            List of schedule objects.

        Example::

            schedules = bp.schedules.list()
            for s in schedules:
                print(f"{s['name']} — {s['frequency']} at {s['timeOfDay']} ({s['timezone']})")
        """
        return self._client._request("GET", "/api/schedules")

    def get(self, schedule_id: int) -> Schedule:
        """Get one recurring schedule by id.

        Args:
            schedule_id: The schedule's numeric id.

        Returns:
            The schedule, in the same shape as an item of :meth:`list`.

        Raises:
            NotFoundError: If the schedule does not exist or belongs to
                another workspace.

        Example::

            schedule = bp.schedules.get(123)
            print(schedule["nextRunAt"])
        """
        return self._client._request("GET", f"/api/schedules/{schedule_id}")

    def create(self, **fields: Any) -> Schedule:
        """Create a new recurring schedule.

        Args:
            **fields: Schedule fields.  Required: ``name``, ``frequency``
                (daily|weekly|biweekly|monthly), ``timeOfDay`` (24h "HH:MM"),
                ``channelIds``.  Optional: ``dayOfWeek`` (0=Sunday..6=Saturday,
                for weekly/biweekly), ``dayOfMonth`` (1-31, for monthly),
                ``timezone`` (default UTC), ``contentTemplate``,
                ``platformContent`` (a platform's own caption for every post,
                e.g. ``{"x": "Short version"}``; a platform not listed gets
                ``contentTemplate``; not used by a thread; lengths are checked
                when the post publishes), ``labelIds`` (IDs of post labels put
                on every post; an ID that is not a post label of your
                organization is refused with 403, and a label deleted later is
                left off), ``linkTrackingOverride``, ``autoPlugEnabled``,
                ``autoPlugText``, ``autoPlugThreshold``, ``autoRepostEnabled``
                and ``autoRepostThreshold`` (as on posts, applied to every post
                the schedule creates),
                ``mediaFileIds``, ``platformMediaFileIds`` (which of
                ``mediaFileIds`` each platform gets on every run, e.g.
                ``{"instagram": [12], "linkedin": []}``; a platform not listed
                gets all of them, an empty list posts it without media, and
                every id must also be in ``mediaFileIds`` or the request is
                a 400), ``postFormat`` (``"post"``, the default, or
                ``"thread"``), ``threadParts`` (required for a thread, at least
                2: ``[{"content": "...", "mediaFileIds": [12]}, ...]``; every
                part is checked against the character limit of every platform
                the schedule posts to), ``postTypeOverrides`` (per-platform post
                type, as on posts), ``platformSpecific`` (per-platform options,
                as on posts; replayed on every run), ``isActive`` (default True),
                ``requireApproval`` (default False — when True, every
                occurrence this schedule generates lands with
                ``approvalStatus: "pending"`` and does not publish until
                an approver releases it via
                ``bp.posts.approve(post_id)``; forced to True for API keys
                whose role cannot publish, on create and on every update).

        Returns:
            The newly created schedule object.

        Example::

            schedule = bp.schedules.create(
                name="Daily motivation",
                frequency="daily",
                timeOfDay="09:00",
                timezone="America/New_York",
                channelIds=[1],
                contentTemplate="Stay focused! #motivation",
                requireApproval=True,  # hold each occurrence for team approval
            )
            print(schedule["id"])
        """
        return self._client._request("POST", "/api/schedules", json=fields)

    def update(self, schedule_id: str, **fields: Any) -> Schedule:
        """Update an existing recurring schedule.

        Args:
            schedule_id: The schedule's unique identifier.
            **fields: Fields to update (same keys as :meth:`create`,
                including ``requireApproval``). Toggling ``requireApproval``
                affects future occurrences only. Sending
                ``platformMediaFileIds`` replaces the stored choice; when it
                is omitted but ``mediaFileIds`` changes, files no longer
                attached are dropped from each list, and a platform left with
                none of the files it named goes back to all of them.
                Sending ``platformContent`` replaces the stored object (not
                merged; ``{}`` removes every caption) and sending ``labelIds``
                replaces the stored list (``[]`` removes every label); omit
                either to keep it.

        Returns:
            The updated schedule object.

        Raises:
            NotFoundError: If the schedule does not exist.

        Example::

            bp.schedules.update(123, isActive=False)
        """
        return self._client._request(
            "PUT", f"/api/schedules/{schedule_id}", json=fields
        )

    def delete(self, schedule_id: str) -> Dict[str, Any]:
        """Delete a recurring schedule.

        Args:
            schedule_id: The schedule's unique identifier.

        Returns:
            Confirmation dict.

        Raises:
            NotFoundError: If the schedule does not exist.

        Example::

            bp.schedules.delete("sched_abc123")
        """
        return self._client._request("DELETE", f"/api/schedules/{schedule_id}")


class AsyncSchedulesResource:
    """Async version of :class:`SchedulesResource`.

    Every method is an ``async`` coroutine with the same signature and
    behaviour as its synchronous counterpart.

    Example::

        async with AsyncBulkPublish("bp_key") as bp:
            schedules = await bp.schedules.list()
    """

    def __init__(self, client: _BaseClient) -> None:
        self._client = client

    async def list(self) -> List[Schedule]:
        """List schedules — see :meth:`SchedulesResource.list`."""
        return await self._client._request("GET", "/api/schedules")

    async def get(self, schedule_id: int) -> Schedule:
        """Get a schedule — see :meth:`SchedulesResource.get`."""
        return await self._client._request("GET", f"/api/schedules/{schedule_id}")

    async def create(self, **fields: Any) -> Schedule:
        """Create a schedule — see :meth:`SchedulesResource.create`."""
        return await self._client._request("POST", "/api/schedules", json=fields)

    async def update(self, schedule_id: str, **fields: Any) -> Schedule:
        """Update a schedule — see :meth:`SchedulesResource.update`."""
        return await self._client._request(
            "PUT", f"/api/schedules/{schedule_id}", json=fields
        )

    async def delete(self, schedule_id: str) -> Dict[str, Any]:
        """Delete a schedule — see :meth:`SchedulesResource.delete`."""
        return await self._client._request("DELETE", f"/api/schedules/{schedule_id}")
