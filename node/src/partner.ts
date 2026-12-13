import type { HttpClient } from './client.js';
import type {
  AppCredential,
  AppCredentialProvider,
  CreateCustomerWorkspaceParams,
  CustomerWorkspace,
  ListCustomerWorkspacesParams,
  ListCustomerWorkspacesResponse,
  PartnerSettings,
  PutAppCredentialParams,
  UpdateCustomerWorkspaceParams,
  UpdatePartnerParams,
} from './types.js';

/**
 * Customer workspaces: one per customer of your product.
 *
 * To act in one, use `bp.forWorkspace(workspace.id)` or
 * `bp.forWorkspace('ext:' + yourId)`.
 */
export class PartnerWorkspacesResource {
  constructor(private readonly http: HttpClient) {}

  /** Your customer workspaces, newest first. Page with `before: res.nextBefore`. */
  list(params: ListCustomerWorkspacesParams = {}): Promise<ListCustomerWorkspacesResponse> {
    return this.http.get('/api/partner/workspaces', { ...params });
  }

  /**
   * Create a workspace for one customer, on the `partner` plan, with its own
   * usage limits. Your workspace's owner owns it and the key's owner is added
   * as an admin. Refused with 403 `LIMIT_REACHED` once you hold as many as your
   * partnership allows, and 409 `CONFLICT` for an `externalId` you already use.
   */
  create(params: CreateCustomerWorkspaceParams): Promise<{ workspace: CustomerWorkspace }> {
    return this.http.post('/api/partner/workspaces', params);
  }

  /** One customer workspace. 404 when it is not one of yours. */
  get(id: number): Promise<{ workspace: CustomerWorkspace }> {
    return this.http.get(`/api/partner/workspaces/${id}`);
  }

  /** Rename it or change your id for it. `externalId: null` clears it. 409 `CONFLICT` for an `externalId` you already use. */
  update(id: number, params: UpdateCustomerWorkspaceParams): Promise<{ workspace: CustomerWorkspace }> {
    return this.http.patch(`/api/partner/workspaces/${id}`, params);
  }

  /**
   * Delete the workspace and everything in it: its connected accounts, posts,
   * media and schedules. Cannot be undone.
   */
  delete(id: number): Promise<{ success: boolean }> {
    return this.http.delete(`/api/partner/workspaces/${id}`);
  }
}

/**
 * Your own Meta and Google apps, so your customers see your product's name on
 * the network's permission screen. Every other network keeps using ours.
 */
export class PartnerAppCredentialsResource {
  constructor(private readonly http: HttpClient) {}

  /** The apps you registered. Secrets are never returned. */
  list(): Promise<{ appCredentials: AppCredential[] }> {
    return this.http.get('/api/partner/app-credentials');
  }

  /**
   * Register (or replace) your app for `meta` (Facebook Pages and Instagram) or
   * `google` (Google Business Profile and YouTube). New connections in your
   * customer workspaces go through it from then on; accounts already connected
   * keep the app they connected with until reconnected. You keep the app
   * approved with the network. Sending a different `clientId` replaces the app;
   * the previous one keeps refreshing the accounts it connected.
   *
   * The response's `appCredential.setup` lists what to enter in your app's
   * settings with that network.
   */
  put(provider: AppCredentialProvider, params: PutAppCredentialParams): Promise<{ appCredential: AppCredential }> {
    return this.http.put(`/api/partner/app-credentials/${provider}`, params);
  }

  /** Stop using your app: new connections go through ours again. Accounts connected through yours keep working until reconnected. */
  delete(provider: AppCredentialProvider): Promise<{ success: boolean }> {
    return this.http.delete(`/api/partner/app-credentials/${provider}`);
  }
}

/**
 * The partner API, for products that publish for their own customers.
 *
 * Every call here acts on your partner workspace itself, whatever `workspace`
 * the client was given: the `BulkPublish-Workspace` header is never sent to
 * these routes. A workspace that is not a partner gets 403 `NOT_A_PARTNER`.
 * Join from the app (API page, Partner program). API keys only.
 *
 * @example
 * ```ts
 * const { workspace } = await bp.partner.workspaces.create({ name: 'Salon 42', externalId: 'salon-42' });
 * const customer = bp.forWorkspace('ext:salon-42');
 * const { url } = await customer.clientConnectLinks.create({
 *   name: 'Salon 42',
 *   returnUrl: 'https://app.example.com/social/connected',
 * });
 * ```
 */
export class PartnerResource {
  readonly workspaces: PartnerWorkspacesResource;
  readonly appCredentials: PartnerAppCredentialsResource;

  constructor(private readonly http: HttpClient) {
    this.workspaces = new PartnerWorkspacesResource(http);
    this.appCredentials = new PartnerAppCredentialsResource(http);
  }

  /** Your partnership: how many customer workspaces you hold and may hold, and the return origins for connect links. */
  get(): Promise<{ partner: PartnerSettings }> {
    return this.http.get('/api/partner');
  }

  /**
   * Set the origins a client connect link may send your customer back to when
   * they finish (`returnUrl`): exact https origins with no path, up to 10.
   * Removing an origin also stops links already handed out from returning there.
   */
  update(params: UpdatePartnerParams): Promise<{ partner: Pick<PartnerSettings, 'connectReturnOrigins'> }> {
    return this.http.patch('/api/partner', params);
  }
}
