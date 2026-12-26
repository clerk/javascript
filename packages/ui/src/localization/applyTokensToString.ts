import { useClerk } from '@clerk/shared/react';

import { useEnvironment } from '../contexts';
import { MODIFIERS } from './localizationModifiers';

export type GlobalTokens = {
  applicationName: string;
  'signIn.identifier': string;
  'user.firstName': string;
  'user.lastName': string;
  'user.username': string;
  'user.primaryEmailAddress': string;
  'user.primaryPhoneNumber': string;
};

// TODO: This type can be narrowed down when we know all
// global and local tokens used throughout the codebase
export type Tokens = GlobalTokens & Record<string, string>;

export const applyTokensToString = (s: string | undefined, tokens: Tokens): string => {
  if (!s) {
    return '';
  }
  return s.replace(/{{(.+?)}}/g, (match, expression: string) => {
    const [token, ...modifiers] = expression.split('|').map(part => part.trim());
    if (!Object.prototype.hasOwnProperty.call(tokens, token)) {
      return match;
    }

    return modifiers.reduce((value, modifier) => {
      const { modifierName, params } = getModifierWithParams(modifier);
      if (!assertKnownModifier(modifierName)) {
        return value;
      }
      try {
        return MODIFIERS[modifierName](value, ...params);
      } catch (e) {
        console.warn(e);
        return '';
      }
    }, tokens[token]);
  });
};

export const useGlobalTokens = (): GlobalTokens => {
  const { applicationName } = useEnvironment().displayConfig;
  const { client, user } = useClerk();
  // TODO: @nikos decouple captcha from component loading
  const { signIn } = client || {};

  return {
    applicationName,
    'signIn.identifier': signIn?.identifier || '',
    'user.username': user?.username || '',
    'user.firstName': user?.firstName || '',
    'user.lastName': user?.lastName || '',
    'user.primaryEmailAddress': user?.primaryEmailAddress?.emailAddress || '',
    'user.primaryPhoneNumber': user?.primaryPhoneNumber?.phoneNumber || '',
  };
};

const assertKnownModifier = (name: string): name is keyof typeof MODIFIERS =>
  Object.prototype.hasOwnProperty.call(MODIFIERS, name);

const PARAM_REGEX = /\s*(?:"([^"]*)"|'([^']*)'|([^,]+))\s*(?=,|$)/g;

const getModifierWithParams = (modifierExpression: string) => {
  const open = modifierExpression.indexOf('(');
  if (open === -1) {
    return { modifierName: modifierExpression.trim(), params: [] };
  }
  const close = modifierExpression.lastIndexOf(')');
  const paramsExpression = modifierExpression.slice(open + 1, close > open ? close : undefined);
  const params = [...paramsExpression.matchAll(PARAM_REGEX)].flatMap(
    ([, doubleQuoted, singleQuoted, unquoted = '']) => {
      const quoted = doubleQuoted ?? singleQuoted;
      if (quoted !== undefined) {
        return [quoted];
      }
      const value = unquoted.trim().replace(/^['"]+|['"]+$/g, '');
      return value ? [value] : [];
    },
  );
  return { modifierName: modifierExpression.slice(0, open).trim(), params };
};
