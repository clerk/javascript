import { loadScript } from '../../loadScript';
import { clerkFailedToLoadThirdPartyScript } from './errors';

export interface GISCredentialResponse {
  credential: string;
}

export interface GISInitializeProps {
  client_id: string;
  callback: (params: GISCredentialResponse) => void;
  itp_support?: boolean;
  cancel_on_tap_outside?: boolean;
  auto_select?: boolean;
  use_fedcm_for_prompt?: boolean;
}

export interface GISPromptMomentNotification {
  getMomentType: () => 'display' | 'skipped' | 'dismissed';
}

export interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (params: GISInitializeProps) => void;
      prompt: (promptListener: (promptMomentNotification: GISPromptMomentNotification) => void) => void;
      cancel: () => void;
    };
  };
}

type WindowWithGoogle = Window & { google?: GoogleIdentityServices };

export async function loadGIS(): Promise<GoogleIdentityServices> {
  const win = window as WindowWithGoogle;
  if (!win.google) {
    try {
      await loadScript('https://accounts.google.com/gsi/client', { defer: true });
    } catch {
      clerkFailedToLoadThirdPartyScript('Google Identity Services');
    }
  }
  return win.google as GoogleIdentityServices;
}
