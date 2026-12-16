import type * as Shared from '@clerk/shared/types';

export type VerificationJSON = Omit<Shared.VerificationJSON, 'id' | 'error' | 'verified_at_client' | 'attempts'> & {
  id?: string;
  attempts: number | null;
  error?: Shared.ClerkAPIErrorJSON;
  verified_at_client?: string;
};

export type SignUpVerificationJSON = VerificationJSON & {
  next_action: string;
  supported_strategies: string[];
};

export type SignUpJSON = Omit<Shared.SignUpJSON, 'verifications' | 'has_password'> & {
  password_enabled: boolean;
  verifications: {
    email_address: SignUpVerificationJSON | null;
    phone_number: SignUpVerificationJSON | null;
    web3_wallet: SignUpVerificationJSON | null;
    external_account: VerificationJSON | null;
  };
};

export type SignInJSON = Omit<
  Shared.SignInJSON,
  'supported_first_factors' | 'first_factor_verification' | 'second_factor_verification'
> & {
  supported_first_factors: Shared.SignInFirstFactorJSON[] | null;
  first_factor_verification: VerificationJSON | null;
  second_factor_verification: VerificationJSON | null;
};

export type EmailAddressJSON = Omit<Shared.EmailAddressJSON, 'verification'> & {
  verification: VerificationJSON | null;
};
export type PhoneNumberJSON = Omit<Shared.PhoneNumberJSON, 'verification'> & { verification: VerificationJSON | null };
export type Web3WalletJSON = Omit<Shared.Web3WalletJSON, 'verification'> & { verification: VerificationJSON | null };
export type PasskeyJSON = Omit<Shared.PasskeyJSON, 'verification'> & { verification: VerificationJSON | null };
export type ExternalAccountJSON = Omit<Shared.ExternalAccountJSON, 'verification'> & {
  verification: VerificationJSON | null;
};
export type EnterpriseAccountJSON = Omit<Shared.EnterpriseAccountJSON, 'verification'> & {
  verification: VerificationJSON | null;
};
export type UserJSON = Omit<
  Shared.UserJSON,
  'email_addresses' | 'phone_numbers' | 'web3_wallets' | 'passkeys' | 'external_accounts' | 'enterprise_accounts'
> & {
  email_addresses: EmailAddressJSON[];
  phone_numbers: PhoneNumberJSON[];
  web3_wallets: Web3WalletJSON[];
  passkeys: PasskeyJSON[];
  external_accounts: ExternalAccountJSON[];
  enterprise_accounts: EnterpriseAccountJSON[];
};
export type SessionJSON = Omit<Shared.SessionJSON, 'user'> & { user: UserJSON };
export type ClientJSON = Omit<Shared.ClientJSON, 'sessions' | 'sign_up' | 'sign_in'> & {
  sessions: SessionJSON[];
  sign_up: SignUpJSON | null;
  sign_in: SignInJSON | null;
};
export type SessionVerificationJSON = Omit<
  Shared.SessionVerificationJSON,
  'object' | 'session' | 'first_factor_verification' | 'second_factor_verification'
> & {
  object: 'session_reverification';
  session: SessionJSON;
  first_factor_verification: VerificationJSON | null;
  second_factor_verification: VerificationJSON | null;
};

export type OrganizationMembershipRequestJSON = Omit<Shared.OrganizationMembershipRequestJSON, 'status'> & {
  status: 'pending' | 'accepted' | 'rejected';
};

export type SessionWithActivitiesJSON = Omit<Shared.SessionWithActivitiesJSON, 'status'> & {
  status: Shared.SessionStatus | 'pending_activation';
};
