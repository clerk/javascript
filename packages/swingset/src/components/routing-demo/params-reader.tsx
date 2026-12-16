'use client';

import { Button } from '@clerk/mosaic/components/button';
import { useRemoveQueryParams } from '@clerk/mosaic/routing/use-router';
import { useSearchParams, useUrlReady } from '@clerk/mosaic/routing/use-url';
import { useState } from 'react';

const shown = ['email_address', 'redirect_url'] as const;

function ParamsContent() {
  const params = useSearchParams();
  const removeQueryParams = useRemoveQueryParams();
  const [first] = useState(() => params.get('email_address'));

  return (
    <div className='flex flex-col gap-3'>
      <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs'>
        {shown.map(name => (
          <div
            key={name}
            className='contents'
          >
            <dt className='text-muted-foreground'>{name}</dt>
            <dd data-param={name}>{params.get(name) ?? 'none'}</dd>
          </div>
        ))}
        <dt className='text-muted-foreground'>email_address in the first render</dt>
        <dd data-param='first'>{first ?? 'none'}</dd>
      </dl>
      <div>
        <Button
          variant='outline'
          onClick={() => removeQueryParams(shown)}
        >
          Take them out of the URL
        </Button>
      </div>
    </div>
  );
}

/** A component with no routes that reads params from the URL, as `Waitlist` does. */
export function ParamsReader() {
  const isUrlReady = useUrlReady();

  return (
    <section className='flex flex-col gap-3 rounded-lg border p-4'>
      <h2 className='text-sm font-medium'>Reads the URL</h2>
      {isUrlReady ? <ParamsContent /> : <p className='text-muted-foreground text-sm'>Waiting for the URL…</p>}
    </section>
  );
}
