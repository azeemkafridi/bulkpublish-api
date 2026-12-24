import type { HttpClient } from './client.js';

export type ClientConnectLinkStatus = 'pending' | 'used' | 'revoked' | 'expired';

export interface ClientConnectLink {
  id: number;
  /** Your own label for the client. Never shown to the client themselves. */
  name: string;
  status: ClientConnectLinkStatus;
  expiresAt: string;
  usedAt: string | null;
  connectedChannelId: number | null;
  connectedPlatform: string | null;
  createdAt: string;
}

/**
 * Platforms a client can connect through an anonymous client-connect link.
 * For `bluesky`, the client enters their handle and approves access on
 * Bluesky (never a password). For `facebook`, they sign in to Facebook and
 * then pick which one of their Pages to connect. For `mastodon`, they first
 * enter the address of the server their account is on.
 */
export const CLIENT_CONNECT_PLATFORMS = [
  'bluesky', 'facebook', 'instagram', 'x', 'tiktok', 'youtube', 'threads', 'pinterest',
  'gmb', 'linkedin', 'mastodon', 'discord', 'tumblr', 'snapchat',
] as const;

/**
 * One-time links a client opens, with no BulkPublish account of their own,
 * to connect one of their platform accounts into your organization — the
 * multi-step counterpart of `posts.share()`, for account access instead of
 * content review.
 *
 * The raw connect URL is returned once, on create — it cannot be recovered
 * afterward (the server stores only its hash), so save it when you get it.
 *
 * Pro, Business and Agency only: the single-seat plans (Free, Lifetime) have no
 * client collaboration, and every method here answers 403 FEATURE_DISABLED
 * with `plan` and `upgrade: true` for them.
 *
 * @example
 * ```ts
 * const { clientConnectLink, url } = await bp.clientConnectLinks.create({ name: 'Acme Corp' });
 * // Send `url` to the client. It expires in 7 days or the moment they connect an account.
 * ```
 */
export class ClientConnectLinksResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * The organization's client-connect links, newest first. Paged: 50 per page
   * by default (`limit` up to 100). `total` counts every link, so keep
   * requesting `page + 1` while `page * limit < total`.
   */
  async list(params: { page?: number; limit?: number } = {}): Promise<{ clientConnectLinks: ClientConnectLink[]; page: number; limit: number; total: number }> {
    return this.http.get('/api/client-connect-links', params);
  }

  /**
   * Create a link. Expires in 7 days or on first use, whichever comes first.
   *
   * `name` (up to 150 characters) is your own label for the client, never
   * shown to them.
   *
   * `returnUrl` is for partners and their customer workspaces: where to send
   * the client when they finish. It must be https on one of your
   * `connectReturnOrigins` (`bp.partner.update()`). We add `bp_link_id`,
   * `bp_status` (`connected` or `failed`), `bp_platform`, `bp_channel_id` and,
   * on failure, `bp_error` (`cancelled` or `failed`) to it. These are for your
   * page to show the right message; confirm the connection with the link's
   * `connectedChannelId` or the `channel.connected` webhook.
   */
  async create(params: { name: string; returnUrl?: string }): Promise<{ clientConnectLink: ClientConnectLink; url: string }> {
    return this.http.post('/api/client-connect-links', params);
  }

  /** Revoke a link. Idempotent; the channel it already connected (if any) is untouched. */
  async delete(id: number): Promise<{ success: boolean; deletedId: number }> {
    return this.http.delete(`/api/client-connect-links/${id}`);
  }
}
