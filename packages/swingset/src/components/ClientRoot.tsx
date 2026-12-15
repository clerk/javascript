'use client';

import { Popover } from '@base-ui/react/popover';
import { SlidersHorizontalIcon } from 'lucide-react';
import { usePathname } from 'next/navigation';
import * as React from 'react';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { getModule } from '@/lib/registry';

import { AppSidebar } from './app-sidebar';
import { ChaosProvider } from './ChaosProvider';
import { ChaosToggle } from './ChaosToggle';
import { CommandPalette } from './CommandPalette';
import { DirectionProvider } from './DirectionProvider';
import { DirectionToggle } from './DirectionToggle';
import { ThemeStyleToggle } from './ThemeStyleToggle';
import { ThemeToggle } from './ThemeToggle';

function useBreadcrumb() {
  const pathname = usePathname();
  // /components/button → ["Button"]
  // /styles/scroll-area → ["Scroll Area"]
  // The first segment is the group; drop it and surface the entry (plus any sub-path).
  const [groupSlug, ...parts] = pathname.split('/').filter(Boolean);

  // Prefer the registry's own `meta.title`, which is the only source that round-trips a slug back
  // to how the entry is actually written — `scroll-area` → `Scroll Area`, `use-form` →
  // `useForm`. Fall back to title-casing the slug for any path the registry doesn't cover.
  return parts.map((part, index) => {
    const title = index === 0 ? getModule(groupSlug, part)?.meta.title : undefined;
    return title ?? part.replace(/(^|-)([a-z])/g, (_, sep: string, ch: string) => (sep ? ' ' : '') + ch.toUpperCase());
  });
}

export function ClientRoot({ children }: { children: React.ReactNode }) {
  const crumbs = useBreadcrumb();
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSearchOpen(open => !open);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <DirectionProvider>
      <ChaosProvider>
        <SidebarProvider>
          <CommandPalette
            open={searchOpen}
            onOpenChange={setSearchOpen}
          />
          <AppSidebar onSearchOpen={() => setSearchOpen(true)} />
          <SidebarInset>
            <header className='bg-background sticky top-0 z-10 flex min-h-12 shrink-0 items-center gap-2 border-b px-2 py-1 sm:px-4'>
              <SidebarTrigger className='-ml-1' />
              <Separator
                orientation='vertical'
                className='data-vertical:h-4 data-vertical:self-auto mr-2'
              />
              {crumbs.length > 0 && (
                <Breadcrumb className='min-w-0'>
                  <BreadcrumbList className='flex-nowrap'>
                    {crumbs.map((crumb, i) => (
                      <React.Fragment key={crumb}>
                        {i > 0 && <BreadcrumbSeparator className='hidden lg:block' />}
                        <BreadcrumbItem className={i < crumbs.length - 1 ? 'hidden lg:block' : 'min-w-0'}>
                          {i < crumbs.length - 1 ? (
                            <BreadcrumbLink href='#'>{crumb}</BreadcrumbLink>
                          ) : (
                            <BreadcrumbPage className='truncate'>{crumb}</BreadcrumbPage>
                          )}
                        </BreadcrumbItem>
                      </React.Fragment>
                    ))}
                  </BreadcrumbList>
                </Breadcrumb>
              )}
              <PreviewSettings />
            </header>
            {children}
          </SidebarInset>
        </SidebarProvider>
      </ChaosProvider>
    </DirectionProvider>
  );
}

function PreviewSettings() {
  const { isMobile } = useSidebar();
  const controls = (
    <>
      <ChaosToggle />
      <DirectionToggle />
      <ThemeStyleToggle />
      <ThemeToggle />
    </>
  );

  if (!isMobile) {
    return <div className='ms-auto hidden items-center gap-4 md:flex'>{controls}</div>;
  }

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label='Preview settings'
        render={
          <Button
            variant='ghost'
            size='icon-lg'
            className='ms-auto'
          />
        }
      >
        <SlidersHorizontalIcon />
      </Popover.Trigger>
      <Popover.Portal keepMounted>
        <Popover.Positioner
          align='end'
          sideOffset={6}
          className='z-50'
        >
          <Popover.Popup
            aria-label='Preview settings'
            className='bg-popover text-popover-foreground w-56 rounded-xl border p-2 shadow-lg outline-none [&>div]:min-h-11 [&>div]:justify-between [&>div]:px-2 [&_label]:order-first [&_label]:flex-1 [&_label]:self-stretch'
          >
            {controls}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
