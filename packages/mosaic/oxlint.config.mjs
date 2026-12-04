import path from 'node:path';
import { fileURLToPath } from 'node:url';

import noUnneededEffects from 'eslint-plugin-react-you-might-not-need-an-effect';
import { defineConfig } from 'oxlint';

const mosaicRoot = import.meta.dirname;
const SHARED = ['primitives', 'icons', 'machine', 'utils', 'hooks', 'styles', 'components', 'localization', 'root'];
const FLOW_UI = { file: { categories: { anyOf: ['view', 'controller'] } } };
const CLERK_DATA_HOOKS = [
  'useClerk',
  'useUser',
  'useSession',
  'useSessionList',
  'useOrganization',
  'useOrganizationList',
  'useAuth',
];
const noLeakedConditionalJsx = {
  selector: ":matches(JSXElement, JSXFragment) > JSXExpressionContainer > LogicalExpression[operator='&&']",
  message:
    'Use a ternary (`condition ? <Element /> : null`) for conditional JSX; `&&` renders a falsy left-hand value such as `0`.',
};

const jsxGuards = [
  noLeakedConditionalJsx,
  {
    selector: "JSXOpeningElement[name.name='form']",
    message:
      'Use `Form` from src/primitives/form, driven by `useForm` from src/components/form for values, validation and submit.',
  },
  {
    selector:
      "JSXOpeningElement[name.type='JSXIdentifier'][name.name=/^[A-Z]/] > JSXAttribute[name.name=/^(className|style)$/]",
    message:
      'Mosaic parts take `xstyle` instead of `className`/`style`. Define the atoms with `stylex.create` in the sibling `*.styles.ts` file and pass `xstyle={styles.root}`.',
  },
  {
    selector: "JSXOpeningElement[name.type='JSXMemberExpression'] > JSXAttribute[name.name=/^(className|style)$/]",
    message:
      'Mosaic parts take `xstyle` instead of `className`/`style`. Define the atoms with `stylex.create` in the sibling `*.styles.ts` file and pass `xstyle={styles.root}`.',
  },
  {
    selector:
      "JSXOpeningElement[name.type='JSXIdentifier'][name.name=/^[A-Z]/] > JSXSpreadAttribute > CallExpression[callee.object.name='stylex'][callee.property.name='props']",
    message:
      'Mosaic parts take the atoms as `xstyle`, not a `stylex.props(...)` spread. Define them with `stylex.create` in the sibling `*.styles.ts` file and pass `xstyle={styles.root}`.',
  },
  {
    selector:
      "JSXOpeningElement[name.type='JSXMemberExpression'] > JSXSpreadAttribute > CallExpression[callee.object.name='stylex'][callee.property.name='props']",
    message:
      'Mosaic parts take the atoms as `xstyle`, not a `stylex.props(...)` spread. Define them with `stylex.create` in the sibling `*.styles.ts` file and pass `xstyle={styles.root}`.',
  },
  {
    selector:
      "JSXElement[openingElement.name.object.name='Flow'] JSXElement > JSXOpeningElement[name.object.name='Card'][name.property.name='Root']",
    message: 'Put `Card.Root` on the surface outside `Flow`, never inside a step.',
  },
  {
    selector:
      "JSXElement[openingElement.name.object.name='Card'][openingElement.name.property.name='Root'] JSXElement > JSXOpeningElement[name.object.name='Card'][name.property.name='Root']",
    message: 'Do not nest `Card.Root` inside another `Card.Root`.',
  },
  {
    selector:
      "JSXElement[openingElement.name.object.name='Flow'][openingElement.name.property.name='Root'] JSXElement > JSXOpeningElement[name.object.name='Flow'][name.property.name='Root']",
    message: 'Use one `Flow.Root` per surface; do not nest `Flow.Root`.',
  },
  {
    selector:
      "JSXElement[openingElement.name.object.name='Card'][openingElement.name.property.name='Header'] JSXElement > JSXOpeningElement[name.name=/^(Field|Table|DataList)$/]",
    message: 'Put fields and lists in `Card.Content`, not `Card.Header`.',
  },
];
const renderProp = "JSXAttribute[name.name='render'] > JSXExpressionContainer";
const renderCallback = `${renderProp} > :matches(ArrowFunctionExpression, FunctionExpression)`;
const notInRenderProp = `:not(${renderProp} > JSXElement > JSXOpeningElement, ${renderCallback} > JSXElement > JSXOpeningElement, ${renderCallback} > BlockStatement > ReturnStatement > JSXElement > JSXOpeningElement)`;
const visibleInput = `JSXOpeningElement[name.name='input']${notInRenderProp}:not(:has(> JSXAttribute[name.name='hidden']:matches([value=null], [value.expression.value=true])))`;
const inputOfType = type => `${visibleInput}:has(> JSXAttribute[name.name='type'][value.value='${type}'])`;
const inputTypeGuards = [
  ['password', 'Use `PasswordInput` from src/components/password-input inside `Field` from src/components/field.'],
  ['tel', 'Use `PhoneInput` from src/components/phone-input inside `Field` from src/components/field.'],
  [
    'checkbox',
    'Use `Checkbox` from src/components/checkbox, or `Switch` from src/components/switch for an on/off setting.',
  ],
  ['radio', 'Use `Radio` from src/components/radio.'],
  [
    'file',
    'Use `FileUpload` from src/primitives/file-upload, or `AvatarUpload` from src/blocks/avatar-upload for an avatar or logo.',
  ],
];
const rawElementGuards = [
  {
    selector: `JSXOpeningElement[name.name='button']${notInRenderProp}`,
    message:
      'Use `Button` from src/components/button, or `SubmitButton` when the click runs an async action (it shows the pending state for you).',
  },
  {
    selector: `JSXOpeningElement[name.name='svg']${notInRenderProp}`,
    message:
      'Use an icon from src/icons through `Icon` from src/components/icon. If no icon fits, stop and ask the user; do not add a glyph or draw an `<svg>`.',
  },
  ...inputTypeGuards.map(([type, message]) => ({ selector: inputOfType(type), message })),
  {
    selector: `${visibleInput}:not(:has(> JSXAttribute[name.name='type'][value.value=/^(hidden|${inputTypeGuards.map(([type]) => type).join('|')})$/]))`,
    message: 'Use `Input` from src/components/input inside `Field` from src/components/field.',
  },
];

export default defineConfig({
  $schema: '../../node_modules/oxlint/configuration_schema.json',
  plugins: ['typescript', 'import', 'jsx-a11y', 'react', 'unicorn', 'vitest'],
  jsPlugins: [
    { name: 'turbo', specifier: fileURLToPath(new URL('../../scripts/oxlint-turbo.mjs', import.meta.url)) },
    {
      name: 'custom-rules',
      specifier: fileURLToPath(new URL('../../scripts/oxlint-custom-rules.mjs', import.meta.url)),
    },
    'eslint-plugin-simple-import-sort',
    'eslint-plugin-unused-imports',
    {
      name: 'eslint-compat',
      specifier: fileURLToPath(new URL('../../scripts/oxlint-eslint-rules.mjs', import.meta.url)),
    },
    { name: 'react-hooks-js', specifier: 'eslint-plugin-react-hooks' },
    { name: 'jsx-a11y-js', specifier: 'eslint-plugin-jsx-a11y' },
    { name: '@eslint-community/eslint-comments', specifier: '@eslint-community/eslint-plugin-eslint-comments' },
    { name: '@stylexjs', specifier: '@stylexjs/eslint-plugin' },
    'eslint-plugin-sonarjs',
    { name: 'mosaic', specifier: './lint/plugin.ts' },
    'eslint-plugin-boundaries',
    'eslint-plugin-react-you-might-not-need-an-effect',
  ],
  categories: {
    correctness: 'off',
  },
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: 'error',
  },
  env: {
    builtin: true,
    es2021: true,
    node: true,
    browser: true,
  },
  ignorePatterns: [
    '.cache',
    '.idea',
    '.turbo',
    '.vscode',
    '**/build/*',
    '**/coverage/*',
    '**/dist/*',
    '**/node_modules/**',
    '*.snap',
  ],
  rules: {
    'for-direction': 'error',
    'no-async-promise-executor': 'error',
    'no-case-declarations': 'error',
    'no-compare-neg-zero': 'error',
    'no-cond-assign': 'error',
    'no-constant-binary-expression': 'error',
    'no-constant-condition': 'error',
    'no-control-regex': 'error',
    'no-debugger': 'error',
    'no-delete-var': 'error',
    'no-dupe-else-if': 'error',
    'no-duplicate-case': 'error',
    'no-empty': 'error',
    'no-empty-character-class': 'error',
    'no-empty-pattern': 'error',
    'no-empty-static-block': 'error',
    'no-ex-assign': 'error',
    'no-extra-boolean-cast': 'error',
    'no-fallthrough': 'error',
    'no-invalid-regexp': 'error',
    'no-irregular-whitespace': 'error',
    'no-loss-of-precision': 'error',
    'no-misleading-character-class': 'error',
    'no-nonoctal-decimal-escape': 'error',
    'no-prototype-builtins': 'error',
    'no-regex-spaces': 'error',
    'no-self-assign': 'error',
    'no-shadow-restricted-names': 'error',
    'no-sparse-arrays': 'error',
    'no-unsafe-finally': 'error',
    'no-unsafe-optional-chaining': 'error',
    'no-unused-labels': 'error',
    'no-unused-private-class-members': 'error',
    'no-unused-vars': [
      'error',
      {
        args: 'after-used',
        argsIgnorePattern: '^_',
        ignoreRestSiblings: true,
        vars: 'all',
        varsIgnorePattern: '^_',
      },
    ],
    'no-useless-backreference': 'error',
    'no-useless-catch': 'error',
    'no-useless-escape': 'error',
    'no-var': 'error',
    'prefer-const': 'error',
    'prefer-rest-params': 'error',
    'prefer-spread': 'error',
    'require-yield': 'error',
    'use-isnan': 'error',
    'valid-typeof': 'error',
    'no-array-constructor': 'error',
    'no-unused-expressions': 'error',
    'turbo/no-undeclared-env-vars': 'error',
    'import/namespace': 'error',
    'import/default': 'error',
    'import/export': 'error',
    'import/no-duplicates': 'error',
    'jsx-a11y/alt-text': 'error',
    'jsx-a11y/anchor-has-content': 'error',
    'jsx-a11y/anchor-is-valid': 'error',
    'jsx-a11y/aria-activedescendant-has-tabindex': 'error',
    'jsx-a11y/aria-props': 'error',
    'jsx-a11y/aria-proptypes': 'error',
    'jsx-a11y/aria-role': 'error',
    'jsx-a11y/aria-unsupported-elements': 'error',
    'jsx-a11y/autocomplete-valid': 'error',
    'jsx-a11y/click-events-have-key-events': 'error',
    'jsx-a11y/html-has-lang': 'error',
    'jsx-a11y/iframe-has-title': 'error',
    'jsx-a11y/img-redundant-alt': 'error',
    'jsx-a11y/interactive-supports-focus': [
      'error',
      {
        tabbable: ['button', 'checkbox', 'link', 'searchbox', 'spinbutton', 'switch', 'textbox'],
      },
    ],
    'jsx-a11y/media-has-caption': 'error',
    'jsx-a11y/mouse-events-have-key-events': 'error',
    'jsx-a11y/no-access-key': 'error',
    'jsx-a11y/no-distracting-elements': 'error',
    'jsx-a11y/no-interactive-element-to-noninteractive-role': [
      'error',
      {
        tr: ['none', 'presentation'],
        canvas: ['img'],
      },
    ],
    'jsx-a11y/no-noninteractive-element-interactions': [
      'error',
      {
        handlers: ['onClick', 'onError', 'onLoad', 'onMouseDown', 'onMouseUp', 'onKeyPress', 'onKeyDown', 'onKeyUp'],
        alert: ['onKeyUp', 'onKeyDown', 'onKeyPress'],
        body: ['onError', 'onLoad'],
        dialog: ['onKeyUp', 'onKeyDown', 'onKeyPress'],
        iframe: ['onError', 'onLoad'],
        img: ['onError', 'onLoad'],
      },
    ],
    'jsx-a11y/no-noninteractive-element-to-interactive-role': [
      'error',
      {
        ul: ['listbox', 'menu', 'menubar', 'radiogroup', 'tablist', 'tree', 'treegrid'],
        ol: ['listbox', 'menu', 'menubar', 'radiogroup', 'tablist', 'tree', 'treegrid'],
        li: ['menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'row', 'tab', 'treeitem'],
        table: ['grid'],
        td: ['gridcell'],
        fieldset: ['radiogroup', 'presentation'],
      },
    ],
    'jsx-a11y/no-noninteractive-tabindex': [
      'error',
      {
        tags: [],
        roles: ['tabpanel'],
        allowExpressionValues: true,
      },
    ],
    'jsx-a11y/no-redundant-roles': 'error',
    'jsx-a11y/no-static-element-interactions': [
      'error',
      {
        allowExpressionValues: true,
        handlers: ['onClick', 'onMouseDown', 'onMouseUp', 'onKeyPress', 'onKeyDown', 'onKeyUp'],
      },
    ],
    'jsx-a11y/role-has-required-aria-props': 'error',
    'jsx-a11y/role-supports-aria-props': 'error',
    'jsx-a11y/scope': 'error',
    'jsx-a11y/tabindex-no-positive': 'error',
    'react/jsx-key': 'error',
    'react/jsx-no-comment-textnodes': 'error',
    'react/jsx-no-duplicate-props': 'error',
    'react/jsx-no-target-blank': [
      'error',
      {
        allowReferrer: true,
      },
    ],
    'react/jsx-no-undef': 'error',
    'react/no-children-prop': 'error',
    'react/no-danger-with-children': 'error',
    'react/no-direct-mutation-state': 'error',
    'react/no-find-dom-node': 'error',
    'react/no-is-mounted': 'error',
    'react/no-render-return-value': 'error',
    'react/no-string-refs': 'error',
    'react/no-unescaped-entities': 'error',
    'react/no-unknown-property': [
      'error',
      {
        ignore: ['css'],
      },
    ],
    'react/require-render-return': 'error',
    'custom-rules/no-unstable-methods': 'error',
    'custom-rules/no-raw-inert': 'error',
    'no-label-var': 'error',
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            message: "Please always import from '@clerk/shared/<module>' instead of '@clerk/shared'.",
            name: '@clerk/shared',
          },
          {
            message: "Import types from '@clerk/shared/types' instead of the removed '@clerk/types' package.",
            name: '@clerk/types',
          },
        ],
        patterns: [
          {
            group: ['!@clerk/shared/*'],
            message: 'ignore this line -- eslint matching workaround to allow all imports except @clerk/shared',
          },
          {
            group: ['@emotion/*'],
            message:
              'Please do not import emotion directly. Import helpers from ./design-system or ./primitives instead.',
          },
        ],
      },
    ],
    'react/button-has-type': 'error',
    'react/jsx-boolean-value': 'error',
    'react/jsx-fragments': 'error',
    'react/jsx-no-useless-fragment': [
      'error',
      {
        allowExpressions: true,
      },
    ],
    'react/jsx-pascal-case': 'error',
    'react/no-array-index-key': 'error',
    'react/no-unstable-nested-components': 'error',
    'react/self-closing-comp': 'error',
    'simple-import-sort/imports': 'error',
    'unused-imports/no-unused-imports': 'error',
    curly: ['error', 'all'],
    'react/rules-of-hooks': 'error',
    'react/exhaustive-deps': 'error',
    'react/static-components': 'error',
    'react/use-memo': 'error',
    'react/preserve-manual-memoization': 'error',
    'react/incompatible-library': 'error',
    'react/immutability': 'error',
    'react/globals': 'error',
    'react/refs': 'error',
    'react/set-state-in-effect': 'error',
    'react/error-boundaries': 'error',
    'react/purity': 'error',
    'react/set-state-in-render': 'error',
    'react/unsupported-syntax': 'error',
    'typescript/await-thenable': 'error',
    'typescript/ban-ts-comment': [
      'error',
      {
        'ts-ignore': 'allow-with-description',
        'ts-expect-error': 'allow-with-description',
        'ts-check': 'allow-with-description',
      },
    ],
    'typescript/no-array-delete': 'error',
    'typescript/no-base-to-string': 'error',
    'typescript/no-duplicate-enum-values': 'error',
    'typescript/no-empty-object-type': 'error',
    'typescript/no-extra-non-null-assertion': 'error',
    'typescript/no-floating-promises': [
      'error',
      {
        ignoreVoid: true,
      },
    ],
    'typescript/no-for-in-array': 'error',
    'typescript/no-implied-eval': 'error',
    'typescript/no-misused-new': 'error',
    'typescript/no-misused-promises': 'error',
    'typescript/no-namespace': 'error',
    'typescript/no-non-null-asserted-optional-chain': 'error',
    'typescript/no-non-null-assertion': 'error',
    'typescript/no-redundant-type-constituents': 'error',
    'typescript/no-require-imports': 'error',
    'typescript/no-this-alias': 'error',
    'typescript/no-unnecessary-type-assertion': 'error',
    'typescript/no-unnecessary-type-constraint': 'error',
    'typescript/no-unsafe-enum-comparison': 'error',
    'typescript/no-unsafe-function-type': 'error',
    'typescript/no-unsafe-unary-minus': 'error',
    'typescript/no-wrapper-object-types': 'error',
    'typescript/only-throw-error': 'error',
    'typescript/prefer-as-const': 'error',
    'typescript/prefer-namespace-keyword': 'error',
    'typescript/prefer-promise-reject-errors': 'error',
    'typescript/require-await': 'error',
    'typescript/restrict-plus-operands': 'error',
    'typescript/triple-slash-reference': 'error',
    'typescript/unbound-method': 'error',
    'typescript/consistent-type-imports': [
      'error',
      {
        prefer: 'type-imports',
        disallowTypeAnnotations: true,
        fixStyle: 'separate-type-imports',
      },
    ],
    'typescript/no-deprecated': 'error',
  },
  settings: {
    react: {
      version: '18.3.1',
    },
    'boundaries/root-path': mosaicRoot,
    'boundaries/flag-as-external': { outsideRootPath: true },
    'boundaries/elements': [
      ...['primitives', 'icons', 'machine', 'utils', 'hooks', 'styles', 'components', 'localization'].map(type => ({
        type,
        pattern: `src/${type}`,
        partialMatch: false,
      })),
      { type: 'queries', pattern: 'src/queries', partialMatch: false },
      { type: 'modals', pattern: 'src/modals', partialMatch: false },
      { type: 'routing', pattern: 'src/routing', partialMatch: false },
      { type: 'blocks', pattern: 'src/blocks', partialMatch: false },
      { type: 'features', pattern: 'src/features/*', partialMatch: false, capture: ['feature'] },
      { type: 'root', pattern: 'src', partialMatch: false },
    ],
    'boundaries/files': [
      { category: 'view', pattern: '**/*.view.{ts,tsx}' },
      { category: 'controller', pattern: '**/*.controller.{ts,tsx}' },
      { category: 'model', pattern: '**/*.model.{ts,tsx}' },
      { category: 'messages', pattern: '**/*.messages.ts' },
      { category: 'css-entry', pattern: 'src/styles/index.ts' },
      { category: 'doc', pattern: '**/*.doc.ts' },
      { category: 'pure', pattern: '**/*.{layout,utils}.ts' },
      { category: 'icon-registry', pattern: 'src/icons/registry.ts' },
    ],
    'import/resolver': {
      node: true,
      typescript: {
        alwaysTryTypes: true,
        project: [
          path.join(import.meta.dirname, 'tsconfig.json'),
          path.join(import.meta.dirname, 'tsconfig.test.json'),
        ],
      },
    },
  },
  overrides: [
    {
      files: ['**/*.test.{ts,tsx}', '**/test/**', '**/__tests__/**'],
      rules: {
        'react/button-has-type': 'off',
        'react/globals': 'off',
        'typescript/await-thenable': 'off',
        'typescript/consistent-type-imports': [
          'error',
          {
            prefer: 'type-imports',
            disallowTypeAnnotations: false,
            fixStyle: 'separate-type-imports',
          },
        ],
        'typescript/no-non-null-assertion': 'off',
        'typescript/require-await': 'off',
        'typescript/unbound-method': 'off',
      },
      env: {
        vitest: true,
      },
    },
    {
      files: ['**/*.test-d.ts'],
      rules: {
        'no-unused-vars': 'off',
      },
    },
    {
      files: [
        'src/primitives/file-upload/file-upload-dropzone.tsx',
        'src/primitives/tag-input/tag-input-root.tsx',
        'src/primitives/menu/menu-positioner.tsx',
        'src/primitives/toast/toast-viewport.tsx',
        'src/primitives/toast/toast-positioner.tsx',
        'src/primitives/select/select-positioner.tsx',
        'src/primitives/select/select-trigger.tsx',
        'src/primitives/combobox/combobox-input.tsx',
        'src/primitives/table/table-row.tsx',
        'src/primitives/autocomplete/autocomplete-input.tsx',
        'src/features/switcher/switcher.view.tsx',
      ],
      rules: { 'react/refs': 'off', 'react-hooks-js/refs': 'error' },
    },
    {
      files: ['src/components/switch/switch.tsx'],
      rules: { 'jsx-a11y/role-has-required-aria-props': 'off', 'jsx-a11y-js/role-has-required-aria-props': 'error' },
    },
    {
      files: ['src/**/*'],
      excludeFiles: ['src/__tests__/**', 'src/**/*.test.{ts,tsx}'],
      rules: {
        '@eslint-community/eslint-comments/require-description': ['error', { ignore: ['eslint-enable'] }],
        'sonarjs/cognitive-complexity': ['error', 15],
        'sonarjs/no-collapsible-if': 'error',
        'sonarjs/no-identical-functions': 'error',
        'sonarjs/no-redundant-jump': 'error',
        'sonarjs/prefer-single-boolean-return': 'error',
        'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
        'typescript/switch-exhaustiveness-check': 'error',
        'typescript/ban-ts-comment': 'error',
        'typescript/no-explicit-any': 'error',
        'typescript/no-floating-promises': 'error',
        'typescript/no-unsafe-argument': 'error',
        'typescript/no-unsafe-assignment': 'error',
        'typescript/no-unsafe-call': 'error',
        'typescript/no-unsafe-member-access': 'error',
        'typescript/no-unsafe-return': 'error',
        'typescript/use-unknown-in-catch-callback-variable': 'error',
        'max-lines': ['error', { max: 1000, skipBlankLines: true, skipComments: true }],
        'no-restricted-properties': [
          'error',
          { object: 'Reflect', property: 'get', message: 'Use typed property access or parse at the boundary.' },
          { object: 'Reflect', property: 'apply', message: 'Call the function directly.' },
          { object: 'stylex', property: 'attrs', message: 'Use `stylex.props` fused through `mergeStyleProps`.' },
        ],
        '@stylexjs/enforce-extension': 'error',
        '@stylexjs/no-legacy-contextual-styles': 'error',
        '@stylexjs/no-lookahead-selectors': 'error',
        '@stylexjs/no-nonstandard-styles': 'error',
        '@stylexjs/no-conflicting-props': 'error',
        '@stylexjs/no-unused': 'error',
        '@stylexjs/sort-keys': 'error',
        '@stylexjs/valid-shorthands': 'error',
        '@stylexjs/valid-styles': 'error',
        'eslint-compat/no-restricted-syntax': ['error', ...jsxGuards],
      },
    },
    {
      files: ['src/features/**/*', 'src/blocks/**/*'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          ...jsxGuards,
          ...rawElementGuards,
          {
            selector:
              "JSXExpressionContainer MemberExpression[property.name='message'][object.name=/err|error|cause/i]",
            message: 'Never render `error.message` directly; resolve localized copy through `useErrorText`.',
          },
          {
            selector: "CallExpression[callee.name='setTimeout']",
            message:
              'Use `useDebouncedAsync`, `useSpinDelay`, or machine timers instead of raw `setTimeout` in features.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/*.styles.ts', 'src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/no-stylex-create-outside-styles': 'error',
      },
    },
    {
      files: ['src/**/*.styles.ts'],
      rules: {
        'mosaic/hover-not-active': 'error',
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "Property[key.value=/:hover/]:not(Property[key.value='@media (hover: hover)'] Property)",
            message: "Put :hover inside '@media (hover: hover)' so it does not stick after a tap on touch devices.",
          },
          {
            selector: 'Property[key.value=/:hover/]:not([key.value=/:not\\([^)]*disabled/])',
            message:
              'Skip disabled controls in a :hover key, e.g. \':hover:not(:disabled, [data-disabled], [aria-disabled="true"])\'. Browsers still match :hover on disabled elements.',
          },
          {
            selector: 'Property[key.value=/prefers-color-scheme/]',
            message: 'Use `light-dark()` in tokens instead of `@media (prefers-color-scheme: ...)`.',
          },
          {
            selector: 'Property[key.name=/^outline(Width|Style|Color|Offset)?$/] Property[key.value=/:focus-within/]',
            message:
              'Use `focusOutline.within` (`:has(:focus-visible)`) from `src/styles/focus-outline.styles.ts` instead of `:focus-within` for focus rings.',
          },
          {
            selector: 'Property[key.value=/^@(layer|property)\\b/]',
            message: 'Do not write manual `@layer` or `@property` rules inside `*.styles.ts`.',
          },
          {
            selector: "Property[key.name='transitionTimingFunction'] Literal[value=/cubic-bezier/]",
            message: 'Stay on `easingVars` from `src/tokens.stylex.ts` instead of raw `cubic-bezier(...)`.',
          },
          {
            selector:
              'Property[key.name=/^(transitionDuration|transitionDelay|--cl-layout-duration)$/] Literal[value=/^(?!0s$)\\d+(\\.\\d+)?m?s$/]',
            message:
              'Stay on `durationVars` from `src/tokens.stylex.ts` instead of raw durations (only `0s` is allowed).',
          },
          {
            selector:
              "Property[key.name='transitionTimingFunction'] Property[key.value=/data-ending-style/] MemberExpression[property.value=/--cl-ease-(enter|default)/]",
            message:
              'Exits must use `--cl-ease-exit` (or `--cl-ease-in-out` for layout collapse), never enter/default easing.',
          },
          {
            selector: "Property[key.value='--cl-transform-origin']",
            message: 'Never redefine `--cl-transform-origin`; read it from the positioner.',
          },
          {
            selector:
              "Property[key.name='transitionProperty'] Literal[value=/\\b(mask-size|text-decoration-thickness|text-underline-offset)\\b/]",
            message: 'Do not animate `mask-size`, `text-decoration-thickness`, or `text-underline-offset`.',
          },
          {
            selector:
              "Property[key.name='transitionProperty']:not(:has(Property[key.value=/prefers-reduced-motion: reduce/])) Literal[value=/(^|,)\\s*(transform|translate|scale|rotate|all)\\s*(,|$)/]:not(Property[key.value=/prefers-reduced-motion: no-preference/] Literal)",
            message:
              "A transition that moves something must drop the moving property under '@media (prefers-reduced-motion: reduce)'.",
          },
          {
            selector:
              "Property[key.name='transitionProperty'] Property[key.value=/prefers-reduced-motion: reduce/] Literal[value=/(^|,)\\s*(transform|translate|scale|rotate|all)\\s*(,|$)/]",
            message:
              "A transition that moves something must drop the moving property under '@media (prefers-reduced-motion: reduce)'.",
          },
          {
            selector:
              'Property[key.name=/^(transform|translate|scale|rotate)$/]:not(:has(Property[key.value=/prefers-reduced-motion: reduce/])) Property[key.value=/data-(starting|ending)-style/]:not(Property[key.value=/prefers-reduced-motion: no-preference/] Property)',
            message:
              "An enter or exit offset must restate the enter and exit values inside '@media (prefers-reduced-motion: reduce)', or it snaps there instead.",
          },
          {
            selector:
              'Property[key.name=/^(transform|translate|scale|rotate)$/] Property[key.value=/prefers-reduced-motion: reduce/][value.value=null]',
            message:
              "Under '@media (prefers-reduced-motion: reduce)', set an explicit neutral value (e.g. 'none') instead of `null` so sibling pseudo-state motion is overridden.",
          },
        ],
      },
    },
    {
      files: ['src/primitives/**/*'],
      excludeFiles: ['src/**/*.test.{ts,tsx}'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          noLeakedConditionalJsx,
          {
            selector: "CallExpression[callee.property.name='getAttribute'][arguments.0.value='dir']",
            message: 'Read text direction with `useDirection()`, never from the DOM.',
          },
          {
            selector:
              "JSXOpeningElement[name.name='Freeze'] > JSXAttribute[name.name='frozen'] UnaryExpression[operator='!'][argument.name='mounted']",
            message: 'Gate `<Freeze frozen={...}>` on `!open`, never `!mounted`.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.doc.ts'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "ImportDeclaration[importKind!='type']",
            message: 'Doc files must use `import type` only so Node can load them without JSX or StyleX.',
          },
          {
            selector: 'ExportDefaultDeclaration > :not(TSSatisfiesExpression)',
            message: 'End the default export with `satisfies ComponentDoc<...>` or `satisfies HookDoc<...>`.',
          },
          {
            selector: "TSSatisfiesExpression TSTypeReference[typeName.name='Record']",
            message: 'Type docs against real exported props types, never `Record<...>`.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.view.tsx'],
      rules: {
        'mosaic/no-manual-message-interpolation': 'error',
      },
    },
    {
      files: ['src/components/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/public-visibility-props': 'error',
      },
    },
    {
      files: ['src/**/*.controller.{ts,tsx}'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          ...jsxGuards,
          ...rawElementGuards,
          {
            selector:
              "CallExpression[callee.name='assign'] :matches(AwaitExpression, FunctionExpression[async=true], ArrowFunctionExpression[async=true])",
            message: 'Keep machine `assign` pure; run async work in `invoke: fromPromise(...)`.',
          },
          {
            selector: 'ReturnStatement > ObjectExpression > Property[key.name=/^(snapshot|send|actor)$/]',
            message:
              'Expose plain data and callbacks from a controller, never a machine `snapshot`, `send`, or `actor`.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.feature.test.tsx'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock)$/]",
            message: 'Feature tests drive real Clerk through fake FAPI; do not mock hooks or modules with `vi.mock`.',
          },
        ],
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'typescript/no-import-type-side-effects': 'error',
      },
    },
    {
      files: ['src/**/*.{view,controller}.{ts,tsx}'],
      rules: {
        'mosaic/no-dynamic-message-catalogs': 'error',
      },
    },
    {
      files: ['src/**/*.model.{ts,tsx}'],
      rules: {
        'mosaic/no-model-react-state': 'error',
      },
    },
    {
      files: ['src/primitives/**/*.tsx', 'src/components/**/*.tsx'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}'],
      rules: {
        'mosaic/forward-ref-parts': 'error',
        'mosaic/no-context-merge-provide': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/no-raw-invoke': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: [
        'src/hooks/use-now.ts',
        'src/mosaic-provider.tsx',
        'src/**/__tests__/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.test-d.{ts,tsx}',
      ],
      rules: {
        'mosaic/no-render-clock': 'error',
      },
    },
    {
      files: ['src/features/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: noUnneededEffects.configs.strict.rules,
    },
    {
      files: ['src/**/__tests__/**/*.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
      excludeFiles: ['src/**/*.test-d.{ts,tsx}'],
      rules: {
        'vitest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*', 'assert*'] }],
        'vitest/no-focused-tests': 'error',
        'vitest/no-identical-title': 'error',
      },
    },
    {
      files: ['src/**/*'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.ts'],
      rules: {
        'boundaries/dependencies': [
          'error',
          {
            default: 'disallow',
            checkAllOrigins: true,
            checkUnknownLocals: true,
            checkInternals: true,
            message:
              'Mosaic layers import down: features, then blocks, modals, queries and routing, then components, hooks, utils and styles, then primitives. Move the shared piece down a layer, or pass it in as a prop.',
            policies: [
              { allow: { to: { module: { origin: ['external', 'core'] } } } },
              { allow: { to: { element: { type: '{{ from.element.type }}' } } } },
              { from: { element: { type: 'root' } }, allow: { to: { element: { type: '*' } } } },
              { from: { file: { categories: 'css-entry' } }, allow: { to: { element: { type: '*' } } } },
              { from: { file: { categories: 'doc' } }, allow: { to: { element: { type: 'root' } } } },
              {
                from: { element: { type: ['utils', 'hooks', 'styles', 'components', 'localization', 'modals'] } },
                allow: { to: { element: { type: SHARED } } },
              },
              { from: { element: { type: 'modals' } }, allow: { to: { element: { type: 'routing' } } } },
              {
                from: { element: { type: 'localization' } },
                allow: { to: { file: { categories: 'messages' } } },
              },
              {
                from: { element: { type: 'blocks' } },
                allow: [
                  { to: { element: { type: SHARED } } },
                  { to: { element: { type: 'features', captured: { feature: 'reverification' } } } },
                ],
              },
              {
                from: { element: { type: 'features' } },
                allow: { to: { element: { type: [...SHARED, 'queries', 'modals', 'blocks', 'routing'] } } },
              },
              {
                from: FLOW_UI,
                disallow: {
                  dependency: { source: '@clerk/shared/react', kind: 'value', specifiers: CLERK_DATA_HOOKS },
                },
                message:
                  'Clerk data hooks can only be imported in models. Pass plain data and callbacks to controllers and views.',
              },
              {
                from: FLOW_UI,
                disallow: {
                  to: { file: { categories: 'messages' } },
                  dependency: { kind: 'value', nodeKind: ['import', 'export'] },
                },
                message:
                  "Read copy with `useMessages('<namespace>')` from src/localization, so the customer's locale and overrides apply. Do not import a `*.messages.ts` value.",
              },
              {
                from: FLOW_UI,
                disallow: { to: { element: { type: 'queries' } }, dependency: { kind: 'value' } },
                message: 'Read Clerk queries in the model and pass plain data to the controller or view.',
              },
              {
                from: FLOW_UI,
                disallow: {
                  to: { element: { type: 'hooks' } },
                  dependency: { kind: 'value', specifiers: 'useMosaicEnvironment' },
                },
                message: 'Read the Mosaic environment in the model and pass plain data to the controller or view.',
              },
              {
                from: FLOW_UI,
                disallow: {
                  to: { element: { type: 'hooks' } },
                  dependency: { kind: 'value', specifiers: 'useMosaicRouter' },
                },
                message: 'Read the Mosaic router in the model and pass plain callbacks to the controller or view.',
              },
              {
                from: FLOW_UI,
                disallow: {
                  to: { element: { type: 'hooks' } },
                  dependency: { kind: 'value', specifiers: 'useMosaicSupportEmail' },
                },
                message: 'Read the support email in the model and pass plain data to the controller or view.',
              },
              {
                from: { file: { categories: 'model' } },
                disallow: { dependency: { source: 'react', kind: 'value', specifiers: ['useState', 'useReducer'] } },
                message: 'Put interaction state in the controller and pass its results to the view.',
              },
              {
                from: { file: { categories: 'model' } },
                disallow: { to: { file: { categories: ['view', 'controller'] } }, dependency: { kind: 'value' } },
                message:
                  'A model answers with plain data and callbacks. Import only types from the controller or view.',
              },
              {
                from: { file: { categories: 'controller' } },
                disallow: { to: { file: { categories: 'view' } }, dependency: { kind: 'value' } },
                message: 'A controller hands props to the view. Import only types from the view.',
              },
              {
                from: { file: { categories: 'view' } },
                disallow: { to: { file: { categories: 'model' } }, dependency: { kind: 'value' } },
                message: 'A view never calls a model hook directly; compose them in the wrapper or controller.',
              },
              {
                from: { file: { categories: ['view', 'model'] } },
                disallow: { to: { element: { type: 'machine' } }, dependency: { kind: 'value' } },
                message: 'Only controllers run state machines; keep machine imports out of views and models.',
              },
              {
                from: { file: { categories: 'view' } },
                disallow: {
                  dependency: {
                    kind: 'value',
                    specifiers: ['useConfirmController', 'useForm', 'toLocalizableError', 'toLocalizableErrors'],
                  },
                },
                message: 'Controllers own forms, confirms, and error mapping; pass plain props to views.',
              },
              {
                from: { element: { type: 'primitives' } },
                disallow: { dependency: { source: '@stylexjs/stylex' } },
                message: 'Headless primitives emit no styles; put StyleX atoms in `src/components/`.',
              },
              {
                from: { file: { categories: 'pure' } },
                disallow: { dependency: { source: 'react', kind: 'value' } },
                message: 'Pure `*.layout.ts` and `*.utils.ts` files must not import React at runtime.',
              },
              {
                from: { element: { type: '*' } },
                disallow: { to: { file: { categories: 'icon-registry' } }, dependency: { kind: 'value' } },
                message: 'Never import `src/icons/registry.ts` in shipped code; import individual glyphs.',
              },
              {
                from: { element: { type: '*' } },
                disallow: { dependency: { source: '@clerk/mosaic/*' } },
                message: 'Import Mosaic modules by relative path inside `packages/mosaic`.',
              },
            ],
          },
        ],
      },
    },
  ],
});
