import { getFullName } from '@clerk/shared/internal/clerk-js/user';
import { useClerk } from '@clerk/shared/react';
import type { SignedInSessionResource, UserResource } from '@clerk/shared/types';
import { useRef } from 'react';

import { descriptors, Flex, Icon, localizationKeys, SimpleButton, Spinner, Text } from '@/ui/customizables';
import { useCardState } from '@/ui/elements/contexts';
import { Menu, MenuItem, MenuList, MenuTrigger } from '@/ui/elements/Menu';
import { UserPreview } from '@/ui/elements/UserPreview';
import { Add, ArrowRight } from '@/ui/icons';
import type { ThemableCssProp } from '@/ui/styledSystem';
import { animations } from '@/ui/styledSystem';
import { handleError } from '@/ui/utils/errorHandler';

import { useMultisessionActions } from '../UserButton/useMultisessionActions';
import { getAccountIdentifier } from './utils';

type AccountSwitcherProps = {
  user: UserResource;
};

const MENU_EXTRA_WIDTH_PX = 24;

const rowSx: ThemableCssProp = t => ({
  padding: `${t.space.$4} ${t.space.$5}`,
  borderRadius: 0,
  flexShrink: 0,
  '&::after': { inset: 0 },
});

export function AccountSwitcher({ user }: AccountSwitcherProps) {
  const clerk = useClerk();
  const card = useCardState();
  const rowRef = useRef<HTMLDivElement>(null);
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
      <Flex
        ref={rowRef}
        align='center'
        justify='center'
        gap={1}
        sx={{ width: '100%', minWidth: 0 }}
      >
        <Text
          as='span'
          truncate
          colorScheme='secondary'
          sx={{ minWidth: 0 }}
        >
          {getAccountIdentifier(user)}
        </Text>
        <Menu
          popoverPlacement='top'
          adjustToReferenceWidth={MENU_EXTRA_WIDTH_PX}
          referenceElement={rowRef}
        >
          <MenuTrigger>
            <SimpleButton
              elementDescriptor={descriptors.oauthConsentAccountSwitcherButton}
              variant='link'
              colorScheme='primary'
              textVariant='buttonLarge'
              isDisabled={card.isLoading}
              sx={t => ({ gap: t.space.$1, flexShrink: 0, whiteSpace: 'nowrap' })}
            >
              <Text
                as='span'
                colorScheme='inherit'
                localizationKey={localizationKeys('oauthConsent.accountSwitcher.action__switchAccount')}
              />
              {card.isLoading && <Spinner size='sm' />}
            </SimpleButton>
          </MenuTrigger>
          <MenuList
            sx={t => ({
              maxHeight: t.sizes.$94,
              overflowY: 'auto',
              padding: 0,
              gap: 0,
              borderRadius: t.radii.$xl,
              animation: `${animations.modalSlideAndFade} ${t.transitionDuration.$slower} ${t.transitionTiming.$slowBezier}`,
              transformOrigin: 'bottom center',
              '>:not([hidden],:empty)~:not([hidden],:empty)': {
                borderTopWidth: t.borderWidths.$normal,
                borderTopStyle: t.borderStyles.$solid,
                borderTopColor: t.colors.$borderAlpha100,
              },
            })}
          >
            {otherSessions.map(session => {
              const name = getFullName(session.user);
              const identifier = getAccountIdentifier(session.user);

              return (
                <MenuItem
                  key={session.id}
                  onClick={() => void switchTo(session)}
                  sx={[rowSx, { justifyContent: 'space-between', ':hover > svg': { visibility: 'initial' } }]}
                >
                  <UserPreview
                    user={session.user}
                    title={name || identifier}
                    subtitle={name ? identifier : undefined}
                  />
                  <Icon
                    icon={ArrowRight}
                    sx={t => ({
                      color: t.colors.$colorMutedForeground,
                      marginInlineStart: t.space.$2,
                      visibility: 'hidden',
                    })}
                  />
                </MenuItem>
              );
            })}
            <MenuItem
              onClick={() => void handleAddAccountClicked()}
              sx={[rowSx, t => ({ gap: t.space.$4 })]}
            >
              <Flex
                as='span'
                center
                sx={t => ({ minHeight: t.sizes.$9, minWidth: t.sizes.$6 })}
              >
                <Icon
                  icon={Add}
                  sx={t => ({ width: t.sizes.$9, height: t.sizes.$6 })}
                />
              </Flex>
              <Text
                as='span'
                colorScheme='secondary'
                variant='buttonLarge'
                localizationKey={localizationKeys('oauthConsent.accountSwitcher.action__addAccount')}
              />
            </MenuItem>
          </MenuList>
        </Menu>
      </Flex>
    </Flex>
  );
}
