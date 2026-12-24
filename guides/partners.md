# Partners

> **Not open yet.** The partner program has not launched: joining, the `/api/partner` and `/api/webhook-endpoints` routes, `returnUrl` and the `BulkPublish-Workspace` header do not work today. This describes how they will work, so you can plan for them.

The partner API is for products that publish to social networks for their own customers: a website builder, a booking system, a CRM, an agency tool. You keep one BulkPublish account. Each of your customers gets a workspace of their own inside it, connects their own social accounts there, and you publish for them with your own API key.

In short:

1. Join the partner program in the app.
2. Create a customer workspace for each customer.
3. Send the customer a client connect link so they can connect their accounts, and bring them back to your app with `returnUrl`.
4. Act in their workspace by adding the `BulkPublish-Workspace` header to any request.
5. Hear about results through signed webhooks instead of polling.
6. Optionally, register your own Meta and Google apps so customers see your name on those networks' permission screens.

All of this uses API keys. OAuth tokens cannot use the partner routes, and the `BulkPublish-Workspace` header is ignored for them.

## 1. Join the partner program

1. Sign in at [app.bulkpublish.com](https://app.bulkpublish.com) as the **owner** of the workspace that will be your partner workspace. Only the owner can start the partner plan.
2. Open the **API** page and find **Partner program**.
3. Read and accept the partner terms (tick the box).
4. Click **Start partner plan** and complete checkout.

The same section then shows your customer workspaces, how many were active this billing period, and the return addresses for connect links. Pricing and limits are shown there and in the terms; this guide does not repeat them.

Create an API key on the same **API** page (see [Authentication](authentication.md)). A key acts as the member who created it. Your workspace's owner owns every customer workspace, and the member whose key creates one is added to it as an admin, so a key made by either can act in them.

Check the partnership from the API:

```bash
curl https://app.bulkpublish.com/api/partner \
  -H "Authorization: Bearer bp_your_key"
```

```json
{
  "partner": {
    "workspaceId": 123,
    "workspaceLimit": null,
    "workspaceCount": 0,
    "connectReturnOrigins": []
  }
}
```

`workspaceLimit` is how many customer workspaces you may hold (`null` is no cap). Ask us if you need it raised. A workspace that is not a partner gets 403 `NOT_A_PARTNER` from every `/api/partner` route.

## 2. Create customer workspaces

One workspace per customer. Give it your own id for the customer in `externalId`, so you never have to store ours:

```bash
curl -X POST https://app.bulkpublish.com/api/partner/workspaces \
  -H "Authorization: Bearer bp_your_key" \
  -H "Content-Type: application/json" \
  -d '{"name": "Salon 42", "externalId": "salon-42"}'
```

```json
{
  "workspace": {
    "id": 456,
    "name": "Salon 42",
    "externalId": "salon-42",
    "plan": "partner",
    "createdAt": "2026-12-13T10:00:00.000Z"
  }
}
```

- `name` is up to 100 characters. `externalId` is up to 255 characters of letters, digits and `. _ : @ / -`, and must be unique among your customer workspaces (409 `CONFLICT` otherwise).
- The workspace is on the `partner` plan: its limits come with your partner plan, and it cannot buy a plan of its own.
- Your workspace's owner owns it, and the key's owner is added as an admin.
- Once you hold as many as your partnership allows, creating another answers 403 `LIMIT_REACHED`.

Manage them with:

| Call | What it does |
|---|---|
| `GET /api/partner/workspaces` | Newest first. `externalId` finds one by your id; `limit` is 1 to 100 (default 50); pass the response's `nextBefore` as `before` for the next page. |
| `GET /api/partner/workspaces/{id}` | One workspace. 404 if it is not one of yours. |
| `PATCH /api/partner/workspaces/{id}` | Change `name` or `externalId`. `"externalId": null` clears it. |
| `DELETE /api/partner/workspaces/{id}` | Deletes the workspace and everything in it: its connected accounts, posts, media and schedules. Cannot be undone. |

## 3. Let the customer connect their accounts

Your customer connects their own social accounts through a client connect link: a one-time page they open without a BulkPublish account. Create it **in their workspace** (see step 4 for the header) and add `returnUrl` so they come back to your app when they finish.

First, tell us which origins a link may return to. Exact https origins with no path, up to 10:

```bash
curl -X PATCH https://app.bulkpublish.com/api/partner \
  -H "Authorization: Bearer bp_your_key" \
  -H "Content-Type: application/json" \
  -d '{"connectReturnOrigins": ["https://app.example.com"]}'
```

You can also set them in the app, under **Partner program** on the API page. Removing an origin also stops links already handed out from returning there.

Then create the link:

```bash
curl -X POST https://app.bulkpublish.com/api/client-connect-links \
  -H "Authorization: Bearer bp_your_key" \
  -H "BulkPublish-Workspace: ext:salon-42" \
  -H "Content-Type: application/json" \
  -d '{"name": "Salon 42", "returnUrl": "https://app.example.com/social/connected"}'
```

The response holds the link's `url`. It is shown only once: send it to the customer or redirect them to it. It expires after 7 days, or as soon as an account is connected through it.

When the customer finishes, we send them to your `returnUrl` with these query parameters added:

| Parameter | Value |
|---|---|
| `bp_link_id` | The link's id |
| `bp_status` | `connected` or `failed` |
| `bp_platform` | The network they connected |
| `bp_channel_id` | The connected account's channel id |
| `bp_error` | On failure only: `cancelled` or `failed` |

Use these to show the right message on your page, not as proof. Confirm the connection with the link's `connectedChannelId` (`GET /api/client-connect-links`) or the `channel.connected` webhook.

## 4. Act in a customer workspace

Add the `BulkPublish-Workspace` header to any request outside `/api/partner` and your key acts in that customer's workspace: list their channels, upload media, create and schedule posts, read analytics, manage their webhooks.

The value is either our workspace id or `ext:` followed by your own id:

```
BulkPublish-Workspace: 456
BulkPublish-Workspace: ext:salon-42
```

```bash
curl https://app.bulkpublish.com/api/channels \
  -H "Authorization: Bearer bp_your_key" \
  -H "BulkPublish-Workspace: ext:salon-42"
```

- Your key's owner must be a member of that workspace. The member who created it and your workspace's owner are.
- A workspace that is not one of your customers, or a partnership that is not active, answers 403 `WORKSPACE_NOT_ACCESSIBLE`.
- The `/api/partner` routes act on your partner workspace and refuse the header with 400 `PARTNER_ROUTE_IN_CHILD`.
- Without the header, the key acts in your partner workspace as usual.

**Node.js**

```typescript
import { BulkPublish } from 'bulkpublish';

const bp = new BulkPublish({ apiKey: process.env.BULKPUBLISH_API_KEY! });

await bp.partner.update({ connectReturnOrigins: ['https://app.example.com'] });
await bp.partner.workspaces.create({ name: 'Salon 42', externalId: 'salon-42' });

// A client scoped to the customer: every call sends BulkPublish-Workspace.
const salon = bp.forWorkspace('ext:salon-42');

const { url } = await salon.clientConnectLinks.create({
  name: 'Salon 42',
  returnUrl: 'https://app.example.com/social/connected',
});

const { channels } = await salon.channels.list();
await salon.posts.create({
  content: 'Open this Saturday, 9 to 5.',
  channels: channels.map((c) => ({ channelId: c.id, platform: c.platform })),
  status: 'scheduled',
  scheduledAt: '2026-12-19T08:00:00Z',
  timezone: 'Europe/London',
});
```

You can also pass `workspace` to the constructor: `new BulkPublish({ apiKey, workspace: 'ext:salon-42' })`. The `bp.partner` methods never send the header, whichever client you call them on.

**Python**

```python
from bulkpublish import BulkPublish

bp = BulkPublish("bp_your_key")

bp.partner.update(connect_return_origins=["https://app.example.com"])
bp.partner.workspaces.create(name="Salon 42", external_id="salon-42")

with bp.for_workspace("ext:salon-42") as salon:
    link = salon.client_connect_links.create(
        name="Salon 42", return_url="https://app.example.com/social/connected"
    )
    channels = salon.channels.list()
```

Or pass `workspace="ext:salon-42"` to `BulkPublish(...)`. `AsyncBulkPublish` has the same `for_workspace`.

## 5. Webhooks

Instead of polling for results, register an https endpoint and we call it when something happens. Webhooks are available to partner workspaces and their customer workspaces; other workspaces get 403 `FEATURE_DISABLED` for now.

### Events

| Type | When |
|---|---|
| `post.published` | A post finished publishing everywhere it was going |
| `post.partial` | A post finished with at least one destination published and at least one failed |
| `post.failed` | A post finished with no destination published |
| `channel.connected` | An account was connected, or reconnected after losing access |
| `channel.disconnected` | An account lost access and must be reconnected before it can publish |
| `webhook.test` | Sent only by the test call below |

### Create an endpoint

```bash
curl -X POST https://app.bulkpublish.com/api/webhook-endpoints \
  -H "Authorization: Bearer bp_your_key" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://app.example.com/webhooks/bulkpublish",
    "events": ["post.published", "post.partial", "post.failed", "channel.connected", "channel.disconnected"],
    "includeChildWorkspaces": true
  }'
```

The response holds the endpoint and its signing `secret` (`whsec_…`). The secret is shown only here and when you rotate it, so store it.

- `url` must be a public https address; private and local addresses are refused.
- `events`: leave it out or send `[]` for every type.
- `includeChildWorkspaces: true` (partners only) sends you the events of every customer workspace as well, while the partnership is active. One endpoint on your partner workspace then covers all your customers; each event's `workspace.externalId` says whose it is. You can also create an endpoint inside one customer workspace with the `BulkPublish-Workspace` header.
- Up to 10 endpoints per workspace.

Other calls:

| Call | What it does |
|---|---|
| `GET /api/webhook-endpoints` | List endpoints |
| `GET /api/webhook-endpoints/{id}` | One endpoint |
| `PATCH /api/webhook-endpoints/{id}` | Change `url`, `events`, `description`, `includeChildWorkspaces` or `isActive`. `"rotateSecret": true` issues a new secret (returned as `secret`); the old one stops signing at once. |
| `DELETE /api/webhook-endpoints/{id}` | Delete it |
| `GET /api/webhook-endpoints/{id}/deliveries` | Deliveries from the last 30 days, newest first. `limit` 1 to 100; `before` = `nextBefore` for the next page. |
| `POST /api/webhook-endpoints/{id}/test` | Queue a signed `webhook.test` event to the endpoint |
| `POST /api/webhook-endpoints/{id}/deliveries/{deliveryId}/redeliver` | Send a failed delivery again, with the same event id |

### What we send

Each delivery is a `POST` with a JSON body and three headers:

| Header | Value |
|---|---|
| `BulkPublish-Event` | The event type |
| `BulkPublish-Delivery` | The delivery id |
| `BulkPublish-Signature` | `t=<unix seconds>,v1=<hex>` |

```json
{
  "id": "evt_123",
  "type": "post.published",
  "createdAt": "2026-12-19T08:00:04.000Z",
  "workspace": { "id": 456, "externalId": "salon-42" },
  "data": {
    "post": {
      "id": 9876,
      "status": "published",
      "platforms": [
        { "channelId": 11, "platform": "instagram", "status": "published", "url": "https://www.instagram.com/p/...", "error": null }
      ]
    }
  }
}
```

Post events carry `data.post` (`id`, `status`, `platforms[]` with `channelId`, `platform`, `status`, `url`, `error`). Channel events carry `data.channel` (`id`, `platform`, `accountName`, `accountType`).

- Answer with any 2xx within 10 seconds. Anything else is retried 8 times over about four hours.
- After 20 failed deliveries in a row we stop sending to that endpoint and set its `disabledAt`. Fix the endpoint, then `PATCH` it with `"isActive": true`.
- A retried or redelivered event keeps its `id`. Use it to ignore duplicates.
- Events and deliveries are kept for 30 days.

### Verify the signature

`v1` is the hex HMAC-SHA256 of `<t>.<raw body>`, keyed with the endpoint's secret. Check it against the body **exactly as received**, before you parse it (parsing and re-serialising changes the bytes), compare in constant time, and reject a `t` more than five minutes from now.

**curl / shell** (to check a captured delivery by hand):

```bash
SECRET='whsec_...'
HEADER='t=1797143456,v1=5f2b...'
T=${HEADER#t=}; T=${T%%,*}
SIG=${HEADER#*v1=}
EXPECTED=$(printf '%s.%s' "$T" "$(cat body.json)" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
[ "$EXPECTED" = "$SIG" ] && echo "valid" || echo "invalid"
```

`body.json` must hold the raw body byte for byte. Note that `$(cat …)` drops trailing newlines, so this is for checking by hand; use the SDK helpers in code.

**Node.js** (Express)

```typescript
import express from 'express';
import { verifyWebhookSignature } from 'bulkpublish';

const app = express();

app.post('/webhooks/bulkpublish', express.raw({ type: 'application/json' }), (req, res) => {
  const ok = verifyWebhookSignature(
    req.body,                               // the raw Buffer
    req.get('BulkPublish-Signature'),
    process.env.BULKPUBLISH_WEBHOOK_SECRET!,
    300,                                    // seconds of clock tolerance (the default)
  );
  if (!ok) return res.sendStatus(400);

  const event = JSON.parse(req.body.toString('utf8'));
  // Ignore an event id you have already handled, then queue your own work.
  res.sendStatus(200);
});
```

Without the SDK:

```typescript
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  const parts = Object.fromEntries((header ?? '').split(',').map((p) => p.split('=', 2)));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) return false;
  const expected = createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest('hex');
  return parts.v1.length === expected.length && timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));
}
```

**Python** (Flask)

```python
import os
from flask import Flask, abort, request
from bulkpublish import verify_webhook_signature

app = Flask(__name__)

@app.post("/webhooks/bulkpublish")
def bulkpublish_webhook():
    if not verify_webhook_signature(
        request.get_data(),                       # raw bytes
        request.headers.get("BulkPublish-Signature"),
        os.environ["BULKPUBLISH_WEBHOOK_SECRET"],
        tolerance_seconds=300,
    ):
        abort(400)
    event = request.get_json()
    # Ignore an event id you have already handled, then queue your own work.
    return "", 200
```

Without the SDK:

```python
import hashlib, hmac, time

def verify(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.split("=", 1) for p in (header or "").split(",") if "=" in p)
    t, sig = parts.get("t", ""), parts.get("v1", "")
    if not t.isdigit() or abs(time.time() - int(t)) > 300:
        return False
    expected = hmac.new(secret.encode(), t.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)
```

Send yourself a test event once the endpoint is live:

```bash
curl -X POST https://app.bulkpublish.com/api/webhook-endpoints/7/test \
  -H "Authorization: Bearer bp_your_key"
```

## 6. Use your own Meta and Google apps

By default your customers see BulkPublish on Facebook's, Instagram's and Google's permission screens. To show your product's name instead, register your own app for those networks:

- `meta` covers Facebook Pages and Instagram.
- `google` covers Google Business Profile and YouTube.

Every other network keeps using ours.

```bash
curl -X PUT https://app.bulkpublish.com/api/partner/app-credentials/meta \
  -H "Authorization: Bearer bp_your_key" \
  -H "Content-Type: application/json" \
  -d '{"clientId": "1234567890", "clientSecret": "...", "configId": "..."}'
```

- `clientId` and `clientSecret` are required. For Meta you can also send `configId` (a Facebook Login for Business configuration), `messagingConfigId`, `instagramConfigId`, and `instagramAppId` with `instagramAppSecret` (an Instagram app for Instagram sign-in).
- The response's `appCredential.setup` lists what to enter in your app's settings with that network: the redirect addresses and, for Meta, the event callback address and its verify token.
- New connections in your customer workspaces go through your app from then on. Accounts already connected keep the app they connected with until they are reconnected.
- You keep the app approved with the network.
- Sending a different `clientId` replaces the app; the previous one keeps refreshing the accounts it connected.
- Secrets are never returned. `GET /api/partner/app-credentials` lists what you registered.
- `DELETE /api/partner/app-credentials/{provider}` goes back to ours for new connections. Accounts connected through yours keep working until reconnected.

In the SDKs: `bp.partner.appCredentials.put('meta', {...})` (Node) and `bp.partner.app_credentials.put("meta", client_id=..., client_secret=...)` (Python).

## Errors you may see

| Status | Code | Meaning |
|---|---|---|
| 400 | `PARTNER_ROUTE_IN_CHILD` | You sent `BulkPublish-Workspace` to an `/api/partner` route. Leave it off there. |
| 403 | `NOT_A_PARTNER` | The workspace is not a partner workspace. |
| 403 | `WORKSPACE_NOT_ACCESSIBLE` | The workspace in the header is not one of your customers, the key's owner is not a member of it, or the partnership is not active. |
| 403 | `LIMIT_REACHED` | You hold as many customer workspaces as your partnership allows. |
| 403 | `FEATURE_DISABLED` | Webhooks are not available to this workspace. |
| 409 | `CONFLICT` | The `externalId` is already used by another of your customer workspaces. |

The full request and response shapes are in the [API reference](https://app.bulkpublish.com/docs) under **Partners** and **Webhooks**.
