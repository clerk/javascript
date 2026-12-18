import { getFullName } from '@clerk/shared/internal/clerk-js/user';
import { useClerk } from '@clerk/shared/react';
import type { SignedInSessionResource, UserResource } from '@clerk/shared/types';

import { descriptors, Flex, Icon, localizationKeys, SimpleButton, Spinner, Text } from '@/ui/customizables';
import { useCardState } from '@/ui/elements/contexts';
import { Menu, MenuItem, MenuList, MenuTrigger } from '@/ui/elements/Menu';
import { UserPreview } from '@/ui/elements/UserPreview';
import { Add, ChevronUpDown } from '@/ui/icons';
import { handleError } from '@/ui/utils/errorHandler';

import { useMultisessionActions } from '../UserButton/useMultisessionActions';
import { getAccountIdentifier } from './utils';

type AccountSwitcherProps = {
  user: UserResource;
};

export function AccountSwitcher({ user }: AccountSwitcherProps) {
  const clerk = useClerk();
  const card = useCardState();
  const { handleAddAccountClicked, handleSessionClicked, otherSessions } = useMultisessionActions({
    user,
    signInUrl: clerk.buildSignInUrl(),
  });

  const switchTo = async (session: SignedInSessionResource) => {
    card.setError(undefined);
    try {
      await handleSessionClicked(session)();
    } catch (err) {
      handleError(err as Error, [], card.setError);
    }
  };

  return (
    <Flex
      elementDescriptor={descriptors.oauthConsentAccountSwitcher}
      sx={{ width: '100%' }}
    >
      <Menu
        popoverPlacement='bottom'
        adjustToReferenceWidth={4}
      >
        <MenuTrigger>
          <SimpleButton
            elementDescriptor={descriptors.oauthConsentAccountSwitcherButton}
            variant='ghost'
            colorScheme='neutral'
            hoverAsFocus
            isDisabled={card.isLoading}
            sx={t => ({
              flex: 1,
              minWidth: 0,
              justifyContent: 'space-between',
              gap: t.space.$4,
              margin: `calc(${t.space.$2} * -1) calc(${t.space.$3} * -1)`,
              padding: `${t.space.$2} ${t.space.$3}`,
              borderRadius: t.radii.$md,
            })}
          >
            <UserPreview
              user={user}
              size='sm'
              title={localizationKeys('oauthConsent.accountSwitcher.title')}
              subtitle={getAccountIdentifier(user)}
              mainIdentifierSx={t => ({ color: t.colors.$colorMutedForeground })}
              subtitleProps={{ colorScheme: 'body' }}
            />
            <Flex
              as='span'
              align='center'
              gap={1}
              sx={t => ({ flexShrink: 0, color: t.colors.$colorMutedForeground })}
            >
              <Text
                as='span'
                colorScheme='inherit'
                localizationKey={localizationKeys('oauthConsent.accountSwitcher.action__switchAccount')}
              />
              {card.isLoading ? <Spinner size='sm' /> : <Icon icon={ChevronUpDown} />}
            </Flex>
          </SimpleButton>
        </MenuTrigger>
        <MenuList sx={t => ({ maxHeight: t.sizes.$60, overflowY: 'auto' })}>
          {otherSessions.map(session => {
            const name = getFullName(session.user);
            const identifier = getAccountIdentifier(session.user);

            return (
              <MenuItem
                key={session.id}
                onClick={() => void switchTo(session)}
                sx={t => ({ padding: `${t.space.$2} ${t.space.$3}`, flexShrink: 0 })}
              >
                <UserPreview
                  user={session.user}
                  size='sm'
                  title={name || identifier}
                  subtitle={name ? identifier : undefined}
                />
              </MenuItem>
            );
          })}
          <MenuItem
            onClick={() => void handleAddAccountClicked()}
            sx={t => ({ padding: `${t.space.$2} ${t.space.$3}`, gap: t.space.$4, flexShrink: 0 })}
          >
            <Flex
              as='span'
              center
              sx={t => ({ width: t.sizes.$8 })}
            >
              <Icon
                icon={Add}
                sx={t => ({ width: t.sizes.$6, height: t.sizes.$6 })}
              />
            </Flex>
            <Text
              as='span'
              colorScheme='secondary'
              localizationKey={localizationKeys('oauthConsent.accountSwitcher.action__addAccount')}
            />
          </MenuItem>
        </MenuList>
      </Menu>
    </Flex>
  );
}
