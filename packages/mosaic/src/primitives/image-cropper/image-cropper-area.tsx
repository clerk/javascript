'use client';

import React from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';
import { ImageCropperContext } from './image-cropper-context';
import { useRequiredContext } from '../../utils/context';

export type ImageCropperAreaProps = ComponentProps<'div'>;

export const ImageCropperArea = React.forwardRef<HTMLDivElement, ImageCropperAreaProps>(
  function ImageCropperArea(props, ref) {
    const { render, ...otherProps } = props;
    const { area } = useRequiredContext(ImageCropperContext, 'ImageCropper.Root');

    return useRender({
      defaultTagName: 'div',
      ref: [area, ref],
      render,
      props: mergeProps<'div'>({}, otherProps),
    });
  },
);
