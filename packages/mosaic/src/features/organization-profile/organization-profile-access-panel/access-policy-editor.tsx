import type { PolicyEditorControllerOptions } from './access-policy-editor.controller';
import { usePolicyEditorController } from './access-policy-editor.controller';
import { AccessPolicyEditorView } from './access-policy-editor.view';

export function AccessPolicyEditor(options: PolicyEditorControllerOptions) {
  const controller = usePolicyEditorController(options);
  return <AccessPolicyEditorView {...controller} />;
}
