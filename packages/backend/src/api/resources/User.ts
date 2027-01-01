import type { CreateEmailOptions, SendUserEmailParams } from '../endpoints/EmailApi';
import type { Email } from './Email';
import { EmailAddress } from './EmailAddress';
import { EnterpriseAccount } from './EnterpriseAccount';
import { ExternalAccount } from './ExternalAccount';
import type { EnterpriseAccountJSON, ExternalAccountJSON, UserJSON } from './JSON';
import { PhoneNumber } from './PhoneNumber';
import { getUserEmailSender } from './userEmailSender';
import { Web3Wallet } from './Web3Wallet';

/**
 * The Backend `User` object is similar to the `User` object as it holds information about a user of your application, such as their unique identifier, name, email addresses, phone numbers, and more. However, the Backend `User` object is different from the `User` object in that it is used in the [Backend API](https://clerk.com/docs/reference/backend-api/model/User){{ target: '_blank' }} and is not directly accessible from the Frontend API.
 */
export class User {
  private _raw: UserJSON | null = null;

  public get raw(): UserJSON | null {
    return this._raw;
  }

  constructor(
    /** The unique identifier for the user. */
    readonly id: string,
    /** Whether the user has a password on their account. */
    readonly passwordEnabled: boolean,
    /** Whether the user has enabled TOTP by generating a TOTP secret and verifying it via an authenticator app. */
    readonly totpEnabled: boolean,
    /** Whether the user has enabled Backup codes. */
    readonly backupCodeEnabled: boolean,
    /** Whether the user has enabled two-factor authentication. */
    readonly twoFactorEnabled: boolean,
    /** Whether the user is banned or not. */
    readonly banned: boolean,
    /** Whether the user is [locked](https://clerk.com/docs/guides/protect/user-lockout) or not. */
    readonly locked: boolean,
    /** The Unix timestamp when the user was first created. */
    readonly createdAt: number,
    /** The Unix timestamp when the user was last updated. */
    readonly updatedAt: number,
    /** The URL of the user's profile image. */
    readonly imageUrl: string,
    /** Whether the user has uploaded an image or one was copied from OAuth. Returns `false` if Clerk is displaying an avatar for the user. */
    readonly hasImage: boolean,
    /** The ID for the `EmailAddress` that the user has set as primary. */
    readonly primaryEmailAddressId: string | null,
    /** The ID for the `PhoneNumber` that the user has set as primary. */
    readonly primaryPhoneNumberId: string | null,
    /** The ID for the [`Web3Wallet`](https://clerk.com/docs/reference/backend/types/backend-web3-wallet) that the user signed up with. */
    readonly primaryWeb3WalletId: string | null,
    /** The Unix timestamp when the user last signed in. May be empty if the user has never signed in. */
    readonly lastSignInAt: number | null,
    /** The ID of the user as used in your external systems. Must be unique across your instance. */
    readonly externalId: string | null,
    /** The user's username. */
    readonly username: string | null,
    /** The user's first name. */
    readonly firstName: string | null,
    /** The user's last name. */
    readonly lastName: string | null,
    /** Metadata that can be read from the Frontend API and [Backend API](https://clerk.com/docs/reference/backend-api){{ target: '_blank' }} and can be set only from the Backend API. */
    readonly publicMetadata: UserPublicMetadata = {},
    /** Metadata that can be read and set only from the [Backend API](https://clerk.com/docs/reference/backend-api){{ target: '_blank' }}. */
    readonly privateMetadata: UserPrivateMetadata = {},
    /** Metadata that can be read and set from the Frontend API. It's considered unsafe because it can be modified from the frontend. */
    readonly unsafeMetadata: UserUnsafeMetadata = {},
    /** An array of all the `EmailAddress` objects associated with the user. Includes the primary. */
    readonly emailAddresses: EmailAddress[] = [],
    /** An array of all the `PhoneNumber` objects associated with the user. Includes the primary. */
    readonly phoneNumbers: PhoneNumber[] = [],
    /** An array of all the `Web3Wallet` objects associated with the user. Includes the primary. */
    readonly web3Wallets: Web3Wallet[] = [],
    /** An array of all the `ExternalAccount` objects associated with the user via OAuth. **Note**: This includes both verified & unverified external accounts. */
    readonly externalAccounts: ExternalAccount[] = [],
    /** An array of all the `EnterpriseAccount` objects associated with the user via enterprise SSO. */
    readonly enterpriseAccounts: EnterpriseAccount[] = [],
    /** The Unix timestamp when the user was last active. */
    readonly lastActiveAt: number | null,
    /** Whether the Organization creation is enabled for the user or not. */
    readonly createOrganizationEnabled: boolean,
    /** The number of Organizations that can be created by the user. If the value is `0`, then the user can create unlimited Organizations. Default is `null`. */
    readonly createOrganizationsLimit: number | null = null,
    /** Whether the user can delete their own account. */
    readonly deleteSelfEnabled: boolean,
    /** The Unix timestamp when the user accepted the legal requirements. `null` if [**Require express consent to legal documents**](https://clerk.com/docs/guides/secure/legal-compliance) is not enabled. */
    readonly legalAcceptedAt: number | null,

    /** The locale of the user in BCP-47 format. */
    readonly locale: string | null,
    /** The timezone of the user. */
    readonly timezone: string | null = null,
    /** Whether the user has been [deprovisioned through Directory Sync](https://clerk.com/docs/guides/configure/auth-strategies/enterprise-connections/directory-sync) and is restricted from signing in. Unlike `banned`, it's set and cleared by Directory Sync, not through the Backend API. */
    readonly deprovisioned: boolean = false,
  ) {}

  static fromJSON(data: UserJSON): User {
    const res = new User(
      data.id,
      data.password_enabled,
      data.totp_enabled,
      data.backup_code_enabled,
      data.two_factor_enabled,
      data.banned,
      data.locked,
      data.created_at,
      data.updated_at,
      data.image_url,
      data.has_image,
      data.primary_email_address_id,
      data.primary_phone_number_id,
      data.primary_web3_wallet_id,
      data.last_sign_in_at,
      data.external_id,
      data.username,
      data.first_name,
      data.last_name,
      data.public_metadata,
      data.private_metadata,
      data.unsafe_metadata,
      (data.email_addresses || []).map(x => EmailAddress.fromJSON(x)),
      (data.phone_numbers || []).map(x => PhoneNumber.fromJSON(x)),
      (data.web3_wallets || []).map(x => Web3Wallet.fromJSON(x)),
      (data.external_accounts || []).map((x: ExternalAccountJSON) => ExternalAccount.fromJSON(x)),
      (data.enterprise_accounts || []).map((x: EnterpriseAccountJSON) => EnterpriseAccount.fromJSON(x)),
      data.last_active_at,
      data.create_organization_enabled,
      data.create_organizations_limit,
      data.delete_self_enabled,
      data.legal_accepted_at,
      data.locale,
      data.timezone,
      data.deprovisioned,
    );
    res._raw = data;
    return res;
  }

  /**
   * The primary email address of the user.
   */
  get primaryEmailAddress() {
    return this.emailAddresses.find(({ id }) => id === this.primaryEmailAddressId) ?? null;
  }

  /**
   * The primary phone number of the user.
   */
  get primaryPhoneNumber() {
    return this.phoneNumbers.find(({ id }) => id === this.primaryPhoneNumberId) ?? null;
  }

  /**
   * The primary web3 wallet of the user.
   */
  get primaryWeb3Wallet() {
    return this.web3Wallets.find(({ id }) => id === this.primaryWeb3WalletId) ?? null;
  }

  /**
   * The full name of the user.
   */
  get fullName() {
    return [this.firstName, this.lastName].join(' ').trim() || null;
  }

  /**
   * Sends a transactional email to the user's primary email address. The same as `clerkClient.users.sendEmail(user.id, params, options)`.
   *
   * Only works on the `User` object the Backend API client returned, such as from `currentUser()` or `clerkClient.users.getUser()`. Copies (spread, `structuredClone`) and users read from a cache can't send; use `clerkClient.users.sendEmail(user.id, ...)` for those.
   *
   * @param params - The sender, subject, and content of the email.
   * @param options - Optional request settings, including an idempotency key.
   * @returns The stored email and its current send status.
   * @throws If the user didn't come from a Backend API client, `params` has a `to`, or the idempotency key does not match the supported format.
   * @example
   * ```ts
   * // In the server action that completes an order
   * const user = await currentUser();
   * await user?.sendEmail(
   *   {
   *     from: { address: 'billing@example.com' },
   *     subject: 'Your receipt',
   *     html: '<p>Thanks for your order.</p>',
   *   },
   *   { idempotencyKey: `receipt_${order.id}` },
   * );
   * ```
   * @experimental This method calls an internal, not-yet-public endpoint and is
   * subject to change. It is advised to [pin](https://clerk.com/docs/pinning)
   * the SDK version to avoid breaking changes.
   * @hidden
   */
  sendEmail(params: SendUserEmailParams, options?: CreateEmailOptions): Promise<Email> {
    const send = getUserEmailSender(this);
    if (!send) {
      return Promise.reject(
        new Error(
          'user.sendEmail() works on users returned by the Backend API client, such as currentUser() or clerkClient.users.getUser(). Use clerkClient.users.sendEmail(user.id, ...) instead.',
        ),
      );
    }
    return send(params, options);
  }
}
