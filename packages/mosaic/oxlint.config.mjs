import path from 'node:path';
import { fileURLToPath } from 'node:url';

import noUnneededEffects from 'eslint-plugin-react-you-might-not-need-an-effect';
import { defineConfig } from 'oxlint';

const mosaicRoot = import.meta.dirname;
const restrictedImports = {
  paths: [
    {
      message: "Please always import from '@clerk/shared/<module>' instead of '@clerk/shared'.",
      name: '@clerk/shared',
    },
  ],
  patterns: [
    {
      group: ['!@clerk/shared/*'],
      message: 'ignore this line -- eslint matching workaround to allow all imports except @clerk/shared',
    },
    {
      group: ['@emotion/*'],
      message: 'Please do not import emotion directly. Import helpers from ./design-system or ./primitives instead.',
    },
  ],
};
const testImportRestrictions = {
  paths: [
    {
      name: '@clerk/shared',
      message: "Please always import from '@clerk/shared/<module>' instead of '@clerk/shared'.",
    },
    {
      name: '@testing-library/user-event',
      message:
        'Use the actions from src/__tests__/testing. They wait for the DOM to settle after each action. See docs/testing.md.',
    },
    {
      name: '@testing-library/react',
      importNames: ['fireEvent'],
      message:
        'Use the actions from src/__tests__/testing. They fire the full event sequence a user would and wait for the DOM to settle. For one event no action models, such as a pointer gesture or a drop, use `dispatch`. See docs/testing.md.',
    },
  ],
  patterns: [
    {
      group: ['@emotion/*'],
      message: 'Please do not import emotion directly. Import helpers from ./design-system or ./primitives instead.',
    },
  ],
};

const chartInternalMessage =
  'The chart selection engine is for chart-type hooks. Import it only from a chart-type folder under src/primitives/chart/, such as chart/bars/.';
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
    'no-restricted-imports': ['error', restrictedImports],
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
      files: ['src/**/*.{ts,tsx}'],
      rules: { 'mosaic/no-classname-clobber': 'error' },
    },
    {
      files: ['src/**/*'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/stylex-create-file': 'error',
      },
    },
    {
      files: ['src/**/*.styles.ts'],
      excludeFiles: ['src/styles/focus-outline.styles.ts'],
      rules: { 'mosaic/shared-focus-ring': 'error' },
    },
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
      files: ['src/**/*'],
      excludeFiles: ['src/primitives/chart/**', 'src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            ...restrictedImports,
            patterns: [
              ...restrictedImports.patterns,
              {
                group: ['**/chart/internal', '**/chart/internal/*'],
                message: chartInternalMessage,
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/primitives/chart/*'],
      excludeFiles: ['src/**/*.test.{ts,tsx}', 'src/**/*.test-d.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            ...restrictedImports,
            patterns: [
              ...restrictedImports.patterns,
              { group: ['./internal', './internal/*'], message: chartInternalMessage },
            ],
          },
        ],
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
        'mosaic/use-style-tokens': 'error',
        'eslint-compat/no-restricted-syntax': ['error', ...jsxGuards],
      },
    },
    {
      files: ['src/features/**/*', 'src/blocks/**/*'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}'],
      rules: {
        'eslint-compat/no-restricted-syntax': ['error', ...jsxGuards, ...rawElementGuards],
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/no-physical-properties': 'error',
      },
    },
    {
      files: ['src/**/*.styles.ts'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "Property[key.value=/:hover/]:not(Property[key.value='@media (hover: hover)'] Property)",
            message:
              "Put :hover inside '@media (hover: hover)' so it does not stick after a tap on touch devices (docs/stylex.md).",
          },
          {
            selector: 'Property[key.value=/:hover/]:not([key.value=/:not\\([^)]*disabled/])',
            message:
              'Skip disabled controls in a :hover key, e.g. \':hover:not(:disabled, [data-disabled], [aria-disabled="true"])\'. Browsers still match :hover on disabled elements (docs/stylex.md).',
          },
          {
            selector:
              "Property[key.name='transitionProperty']:not(:has(Property[key.value=/prefers-reduced-motion: reduce/])) Literal[value=/(^|,)\\s*(transform|translate|scale|rotate|all)\\s*(,|$)/]:not(Property[key.value=/prefers-reduced-motion: no-preference/] Literal)",
            message:
              "A transition that moves something must drop the moving property under '@media (prefers-reduced-motion: reduce)' (docs/motion.md).",
          },
          {
            selector:
              "Property[key.name='transitionProperty'] Property[key.value=/prefers-reduced-motion: reduce/] Literal[value=/(^|,)\\s*(transform|translate|scale|rotate|all)\\s*(,|$)/]",
            message:
              "A transition that moves something must drop the moving property under '@media (prefers-reduced-motion: reduce)' (docs/motion.md).",
          },
          {
            selector:
              'Property[key.name=/^(transform|translate|scale|rotate)$/]:not(:has(Property[key.value=/prefers-reduced-motion: reduce/])) Property[key.value=/data-(starting|ending)-style/]:not(Property[key.value=/prefers-reduced-motion: no-preference/] Property)',
            message:
              "An enter or exit offset must restate the enter and exit values inside '@media (prefers-reduced-motion: reduce)', or it snaps there instead (docs/motion.md).",
          },
        ],
      },
    },
    {
      files: ['src/primitives/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.ts'],
      rules: { 'mosaic/no-dom-direction': 'error' },
    },
    {
      files: ['src/primitives/**/*'],
      excludeFiles: ['src/**/*.test.{ts,tsx}'],
      rules: {
        'eslint-compat/no-restricted-syntax': ['error', noLeakedConditionalJsx],
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'typescript/no-import-type-side-effects': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: [
        'src/**/__tests__/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.test-d.{ts,tsx}',
        'src/**/*.stories.{ts,tsx}',
        'src/**/*.messages.ts',
        'src/**/*.doc.ts',
        'src/**/*.styles.ts',
        'src/**/*.stylex.ts',
      ],
      rules: {
        'mosaic/no-unlocalized-jsx': 'error',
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
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/no-raw-invoke': 'error',
        'mosaic/xstyle-last': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'mosaic/no-provider-alias': 'error',
        'mosaic/default-context-ownership': 'error',
      },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.test-d.{ts,tsx}'],
      rules: {
        'mosaic/stable-context-values': 'error',
      },
    },
    {
      files: ['src/**/index.ts', 'src/**/*.parts.ts', 'src/**/parts.ts', 'src/ui.ts'],
      rules: {
        'mosaic/context-exports': 'error',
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
      files: ['src/**/__tests__/**/*.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
      excludeFiles: ['src/__tests__/testing/**'],
      rules: {
        'no-restricted-imports': ['error', testImportRestrictions],
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "NewExpression[callee.name='Promise'] Identifier[name='requestAnimationFrame']",
            message:
              'The actions and `render` from src/__tests__/testing already wait for animation frames. Use `sleep()` from there for a bare wait, `nextFrame()` to measure frame by frame, or `query.<role>.wait(...)` and `waitFor` for later changes.',
          },
        ],
        'no-restricted-globals': [
          'error',
          { name: 'focus', message: 'This is `window.focus`. Import `focus` from src/__tests__/testing.' },
          {
            name: 'blur',
            message: 'This is `window.blur`. Use `focus` on another element from src/__tests__/testing.',
          },
        ],
      },
    },
    {
      files: [
        'src/features/**/__tests__/**/*.{ts,tsx}',
        'src/__tests__/feature/**/*.{ts,tsx}',
        'src/**/*.feature.test.tsx',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            ...testImportRestrictions,
            paths: [
              ...testImportRestrictions.paths,
              {
                name: 'vitest/browser',
                importNames: ['userEvent'],
                message:
                  'Use the actions from src/__tests__/testing. They wait for the DOM to settle after each action. See docs/testing.md.',
              },
            ],
          },
        ],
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
            ],
          },
        ],
      },
    },
  ],
});
