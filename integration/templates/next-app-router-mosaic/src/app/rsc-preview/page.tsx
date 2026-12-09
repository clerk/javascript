import { UIProvider, UserAvatar, UserButton } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <main>
      <p>rsc-preview-page</p>
      <UIProvider experimental={{ newProfiles: true }}>
        <UserButton />
        <span data-testid='rsc-avatar'>
          <UserAvatar />
        </span>
      </UIProvider>
    </main>
  );
}
