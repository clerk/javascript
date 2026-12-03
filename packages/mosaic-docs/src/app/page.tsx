import { AgentPrompt } from '@/components/agent-prompt';
import { BrandPicker } from '@/components/component-canvas/brand-picker';
import { ComponentCanvas } from '@/components/component-canvas/component-canvas';
import { LandingFooter, LandingFooterLinks } from '@/components/landing-footer';
import { site } from '@/lib/site';

export default function HomePage() {
  return (
    <>
      <div className='flex min-h-[calc(100dvh-6.25rem)] flex-col'>
        <main
          id='content'
          className='flex flex-1 flex-col'
        >
          <section className='relative isolate flex flex-1 flex-col overflow-hidden lg:min-h-[max(40rem,calc(100dvh-6.25rem))]'>
            <ComponentCanvas className='absolute inset-0 -z-20 hidden lg:block' />
            <div
              aria-hidden
              className='fade-eased pointer-events-none absolute inset-0 -z-10 hidden [--fade-direction:to_right] [--fade-from:25%] [--fade-to:75%] lg:block'
            />
            <div
              aria-hidden
              className='fade-eased pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-16 lg:block'
            />
            <div
              aria-hidden
              className='fade-eased pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-24 [--fade-direction:to_top] lg:block'
            />
            <div className='max-w-350 pointer-events-none mx-auto flex w-full flex-1 flex-col px-6 pb-16 pt-16 sm:pb-20 sm:pt-24'>
              <div className='pointer-events-auto w-fit max-w-xl'>
                <h1 className='mt-6 max-w-3xl text-balance text-4xl font-medium sm:text-5xl lg:text-6xl'>Mosaic</h1>
                <p className='text-muted-foreground mt-4 max-w-xl text-balance text-lg'>{site.description}</p>
                <p className='text-muted-foreground mt-2 max-w-xl text-balance text-sm'>{site.status}</p>
                <div className='mt-8'>
                  <AgentPrompt />
                </div>
              </div>
              <BrandPicker className='pointer-events-auto mt-auto hidden self-end lg:flex' />
            </div>
          </section>
        </main>
        <LandingFooterLinks />
      </div>
      <LandingFooter />
    </>
  );
}
