'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { FileUploadContext } from './file-upload-context';
import { useRequiredContext } from '../../utils/context';

export type FileUploadTriggerProps = ComponentProps<'button'>;

export const FileUploadTrigger = React.forwardRef<HTMLButtonElement, FileUploadTriggerProps>(
  function FileUploadTrigger(props, ref) {
    const { render, ...otherProps } = props;
    const { disabled, openFilePicker } = useRequiredContext(FileUploadContext, 'FileUpload.Root');

    const state = { disabled };

    const defaultProps = {
      type: 'button' as const,
      disabled,
      onClick: () => openFilePicker(),
    } satisfies DefaultProps<'button'>;

    return useRender({
      defaultTagName: 'button',
      ref,
      render,
      state,
      stateAttributesMapping: {
        disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
      },
      props: mergeProps<'button'>(defaultProps, otherProps),
    });
  },
);
