import { createHmac, timingSafeEqual } from 'node:crypto';
import type { HttpClient } from './client.js';
import type {
  CreateWebhookEndpointParams,
  CreateWebhookEndpointResponse,
  ListWebhookDeliveriesParams,
  ListWebhookDeliveriesResponse,
  UpdateWebhookEndpointParams,
  UpdateWebhookEndpointResponse,
  WebhookEndpoint,
} from './types.js';

/** Header carrying the delivery's signature: `t=<unix seconds>,v1=<hex>`. */
export const WEBHOOK_SIGNATURE_HEADER = 'BulkPublish-Signature';
/** Header carrying the event type. */
export const WEBHOOK_EVENT_HEADER = 'BulkPublish-Event';
/** Header carrying the delivery id. */
export const WEBHOOK_DELIVERY_HEADER = 'BulkPublish-Delivery';

/**
 * Check a webhook delivery's `BulkPublish-Signature` header.
 *
 * The header is `t=<unix seconds>,v1=<hex>`, where `v1` is the hex
 * HMAC-SHA256 of `"<t>.<raw body>"` keyed with the endpoint's secret. Returns
 * true only when a `v1` matches (compared in constant time) and `t` is within
 * `toleranceSeconds` of now. Pass `toleranceSeconds = 0` to skip the age check.
 *
 * Verify the body exactly as received, before parsing it: re-serialising
 * parsed JSON changes the bytes and the signature will not match.
 *
 * @example
 * ```ts
 * app.post('/webhooks/bulkpublish', express.raw({ type: 'application/json' }), (req, res) => {
 *   if (!verifyWebhookSignature(req.body, req.get('BulkPublish-Signature'), process.env.BP_WEBHOOK_SECRET!)) {
 *     return res.sendStatus(400);
 *   }
 *   const event = JSON.parse(req.body.toString('utf8'));
 *   res.sendStatus(200);
 * });
 * ```
 */
export function verifyWebhookSignature(
  rawBody: string | Uint8Array,
  header: string | null | undefined,
  secret: string,
  toleranceSeconds = 300,
): boolean {
  if (!header || !secret) return false;

  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === 't') timestamp = value;
    else if (key === 'v1') signatures.push(value);
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;

  if (toleranceSeconds > 0) {
    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (age > toleranceSeconds) return false;
  }

  const body = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : Buffer.from(rawBody);
  const expected = createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${timestamp}.`, 'utf8'), body]))
    .digest();

  return signatures.some((sig) => {
    if (!/^[0-9a-fA-F]+$/.test(sig) || sig.length !== expected.length * 2) return false;
    return timingSafeEqual(Buffer.from(sig, 'hex'), expected);
  });
}

/**
 * Webhook endpoints: signed calls to your own URL when a post finishes or an
 * account connects or loses access.
 *
 * Available to partner workspaces and their customer workspaces; other
 * workspaces get 403 `FEATURE_DISABLED` for now. Up to 10 endpoints per
 * workspace. Check each delivery with `verifyWebhookSignature()`.
 */
export class WebhooksResource {
  constructor(private readonly http: HttpClient) {}

  /** The workspace's webhook endpoints. */
  list(): Promise<{ webhookEndpoints: WebhookEndpoint[] }> {
    return this.http.get('/api/webhook-endpoints');
  }

  /**
   * Create an endpoint. The response's `secret` (`whsec_…`) is shown only here
   * and when rotated: store it.
   */
  create(params: CreateWebhookEndpointParams): Promise<CreateWebhookEndpointResponse> {
    return this.http.post('/api/webhook-endpoints', params);
  }

  /** One endpoint. */
  get(id: number): Promise<{ webhookEndpoint: WebhookEndpoint }> {
    return this.http.get(`/api/webhook-endpoints/${id}`);
  }

  /**
   * Change an endpoint. `isActive: true` also turns back on an endpoint we
   * stopped after repeated failures; `rotateSecret: true` issues a new secret
   * (returned as `secret`) and the old one stops signing at once.
   */
  update(id: number, params: UpdateWebhookEndpointParams): Promise<UpdateWebhookEndpointResponse> {
    return this.http.patch(`/api/webhook-endpoints/${id}`, params);
  }

  /** Delete an endpoint. */
  delete(id: number): Promise<{ success: boolean }> {
    return this.http.delete(`/api/webhook-endpoints/${id}`);
  }

  /** Deliveries to an endpoint, newest first, from the last 30 days. Page with `before: res.nextBefore`. */
  deliveries(id: number, params: ListWebhookDeliveriesParams = {}): Promise<ListWebhookDeliveriesResponse> {
    return this.http.get(`/api/webhook-endpoints/${id}/deliveries`, { ...params });
  }

  /** Queue a `webhook.test` event to this endpoint, signed like any other. 409 when the endpoint is off. */
  test(id: number): Promise<{ deliveryId: number; eventId: string }> {
    return this.http.post(`/api/webhook-endpoints/${id}/test`);
  }

  /** Send a failed delivery again, with the same event id. 409 for a delivery that has not failed. */
  redeliver(id: number, deliveryId: number): Promise<{ deliveryId: number; status: 'pending' }> {
    return this.http.post(`/api/webhook-endpoints/${id}/deliveries/${deliveryId}/redeliver`);
  }
}
