'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { FileUploadContext, FileUploadItemContext } from './file-upload-context';
import { useRequiredContext } from '../../utils/context';

export type FileUploadItemDeleteProps = ComponentProps<'button'>;

export const FileUploadItemDelete = React.forwardRef<HTMLButtonElement, FileUploadItemDeleteProps>(
  function FileUploadItemDelete(props, ref) {
    const { render, ...otherProps } = props;
    const { disabled } = useRequiredContext(FileUploadContext, 'FileUpload.Root');
    const { remove } = useRequiredContext(FileUploadItemContext, 'FileUpload.Item');

    const state = { disabled };

    const defaultProps = {
      type: 'button' as const,
      disabled,
      onClick: () => {
        if (!disabled) {
          remove();
        }
      },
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
