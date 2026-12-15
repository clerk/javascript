import { useContext } from 'react';

import { Captcha } from '../../components/captcha';
import { FlowStepContext } from '../../primitives/flow/flow-step-context';
import { styles } from './auth.styles';

interface AuthCaptchaProps {
  onInteractiveChange?: (interactive: boolean) => void;
}

export function AuthCaptcha({ onInteractiveChange }: AuthCaptchaProps) {
  const isActive = useContext(FlowStepContext).active;
  if (!isActive) {
    return null;
  }
  return (
    <Captcha
      xstyle={styles.captcha}
      onInteractiveChange={onInteractiveChange}
    />
  );
}
