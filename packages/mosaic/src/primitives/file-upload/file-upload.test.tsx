import { cleanup, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, dispatch, expectAccessible, query, render, upload } from '../../__tests__/testing';
import { FileUpload } from './index';

afterEach(() => cleanup());

function makeFile(name: string, type: string) {
  return new File(['content'], name, { type });
}

/** A default composition exercising every part, driven by the live file list. */
function Harness(props: Partial<React.ComponentProps<typeof FileUpload.Root>> = {}) {
  return (
    <FileUpload.Root
      {...props}
      data-testid='file-upload-root'
    >
      <FileUpload.Dropzone data-testid='file-upload-dropzone'>
        <FileUpload.Trigger data-testid='file-upload-trigger'>Choose files</FileUpload.Trigger>
        Drag files here
      </FileUpload.Dropzone>
      <Previews />
    </FileUpload.Root>
  );
}

function Previews() {
  const { files } = FileUpload.useFileUpload();
  return (
    <ul>
      {files.map(file => (
        <li key={file.name}>
          <FileUpload.Item file={file}>
            <FileUpload.ItemPreview data-testid='file-upload-item-preview' />
            <span>{file.name}</span>
            <FileUpload.ItemDelete>Remove {file.name}</FileUpload.ItemDelete>
          </FileUpload.Item>
        </li>
      ))}
    </ul>
  );
}

describe('FileUpload', () => {
  describe('trigger', () => {
    it('opens the native picker by clicking the hidden input', async () => {
      await render(<Harness />);
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const clickSpy = vi.spyOn(input, 'click');

      await click(query.button('Choose files'));

      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('adds files chosen through the input', async () => {
      const onValueChange = vi.fn();
      await render(<Harness onValueChange={onValueChange} />);
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;

      await upload(input, makeFile('photo.png', 'image/png'));

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0][0]).toHaveLength(1);
      expect(query.text('photo.png')).toBeInTheDocument();
    });
  });

  describe('drag and drop', () => {
    it('toggles data-dragging across enter/leave', async () => {
      await render(<Harness />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.dragEnter(dropzone, { dataTransfer: { types: ['Files'], files: [] } });
      expect(dropzone).toHaveAttribute('data-dragging', '');

      await dispatch.dragLeave(dropzone, { dataTransfer: { types: ['Files'], files: [] } });
      expect(dropzone).not.toHaveAttribute('data-dragging');
    });

    it.each([
      { name: 'a type outside accept', types: ['text/plain'], multiple: false, rejected: true },
      { name: 'a type inside accept', types: ['image/png'], multiple: false, rejected: false },
      { name: 'a type the browser leaves blank', types: [''], multiple: false, rejected: false },
      {
        name: 'a first file outside accept in single mode',
        types: ['text/plain', 'image/png'],
        multiple: false,
        rejected: true,
      },
      {
        name: 'one file inside accept in multiple mode',
        types: ['text/plain', 'image/png'],
        multiple: true,
        rejected: false,
      },
    ])('marks the drag rejected for $name: $rejected', async ({ types, multiple, rejected }) => {
      await render(
        <Harness
          accept='image/*'
          multiple={multiple}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;
      const items = types.map(type => ({ kind: 'file', type }));

      await dispatch.dragEnter(dropzone, { dataTransfer: { types: ['Files'], items, files: [] } });

      expect(dropzone).toHaveAttribute('data-dragging', '');
      expect(dropzone.hasAttribute('data-drag-rejected')).toBe(rejected);
    });

    it('keeps an extension-only accept open until the drop, since names are hidden while dragging', async () => {
      await render(<Harness accept='.png' />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.dragEnter(dropzone, {
        dataTransfer: { types: ['Files'], items: [{ kind: 'file', type: 'text/plain' }], files: [] },
      });

      expect(dropzone).not.toHaveAttribute('data-drag-rejected');
    });

    it('clears the rejected state when the drag leaves', async () => {
      await render(<Harness accept='image/*' />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;
      const dataTransfer = { types: ['Files'], items: [{ kind: 'file', type: 'text/plain' }], files: [] };

      await dispatch.dragEnter(dropzone, { dataTransfer });
      await dispatch.dragLeave(dropzone, { dataTransfer });

      expect(dropzone).not.toHaveAttribute('data-drag-rejected');
    });

    it('ignores drags that carry no files', async () => {
      await render(<Harness />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.dragEnter(dropzone, { dataTransfer: { types: ['text/plain'], files: [] } });
      const dragOver = await dispatch.dragOver(dropzone, { dataTransfer: { types: ['text/plain'], files: [] } });

      expect(dropzone).not.toHaveAttribute('data-dragging');
      expect(dragOver).toBe(true);
    });

    it('adds dropped files and clears the dragging state', async () => {
      await render(<Harness multiple />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.dragEnter(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeFile('a.png', 'image/png')] },
      });
      await dispatch.drop(dropzone, { dataTransfer: { types: ['Files'], files: [makeFile('a.png', 'image/png')] } });

      expect(query.text('a.png')).toBeInTheDocument();
      expect(dropzone).not.toHaveAttribute('data-dragging');
    });

    it('filters dropped files by accept', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          accept='image/*'
          multiple
          onValueChange={onValueChange}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.drop(dropzone, {
        dataTransfer: {
          types: ['Files'],
          files: [makeFile('a.png', 'image/png'), makeFile('doc.pdf', 'application/pdf')],
        },
      });

      expect(onValueChange).toHaveBeenCalledTimes(1);
      const accepted: File[] = onValueChange.mock.calls[0][0];
      expect(accepted.map(f => f.name)).toEqual(['a.png']);
    });
  });

  describe('validation (onReject / maxSize)', () => {
    function makeSizedFile(name: string, type: string, bytes: number) {
      return new File([new Uint8Array(bytes)], name, { type });
    }

    it('reports accept mismatches to onReject with reason "accept"', async () => {
      const onReject = vi.fn();
      await render(
        <Harness
          accept='image/*'
          multiple
          onReject={onReject}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.drop(dropzone, {
        dataTransfer: {
          types: ['Files'],
          files: [makeFile('a.png', 'image/png'), makeFile('doc.pdf', 'application/pdf')],
        },
      });

      expect(onReject).toHaveBeenCalledTimes(1);
      const rejections = onReject.mock.calls[0][0];
      expect(rejections).toEqual([{ file: expect.objectContaining({ name: 'doc.pdf' }), reason: 'accept' }]);
    });

    it('rejects files larger than maxSize with reason "size" and keeps the rest', async () => {
      const onReject = vi.fn();
      const onValueChange = vi.fn();
      await render(
        <Harness
          multiple
          maxSize={100}
          onReject={onReject}
          onValueChange={onValueChange}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;
      const small = makeSizedFile('small.png', 'image/png', 50);
      const big = makeSizedFile('big.png', 'image/png', 500);

      await dispatch.drop(dropzone, { dataTransfer: { types: ['Files'], files: [small, big] } });

      expect(onReject).toHaveBeenCalledTimes(1);
      expect(onReject.mock.calls[0][0]).toEqual([{ file: big, reason: 'size' }]);
      // The under-limit file is still accepted.
      expect(onValueChange.mock.calls[0][0].map((f: File) => f.name)).toEqual(['small.png']);
      expect(query.text('small.png')).toBeInTheDocument();
      expect(query.text.maybe('big.png')).toBeNull();
    });

    it('does not call onReject when every file is valid', async () => {
      const onReject = vi.fn();
      await render(
        <Harness
          accept='image/*'
          maxSize={1000}
          onReject={onReject}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.drop(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeSizedFile('ok.png', 'image/png', 100)] },
      });

      expect(onReject).not.toHaveBeenCalled();
    });

    it('reports extra files as "overflow" in single mode and keeps the first', async () => {
      const onReject = vi.fn();
      const onValueChange = vi.fn();
      // No `multiple` → single mode.
      await render(
        <Harness
          onReject={onReject}
          onValueChange={onValueChange}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;
      const first = makeFile('first.png', 'image/png');
      const second = makeFile('second.png', 'image/png');

      await dispatch.drop(dropzone, { dataTransfer: { types: ['Files'], files: [first, second] } });

      expect(onValueChange.mock.calls[0][0].map((f: File) => f.name)).toEqual(['first.png']);
      expect(onReject).toHaveBeenCalledTimes(1);
      expect(onReject.mock.calls[0][0]).toEqual([{ file: second, reason: 'overflow' }]);
    });

    it('checks accept before size (type mismatch wins)', async () => {
      const onReject = vi.fn();
      await render(
        <Harness
          accept='image/*'
          maxSize={100}
          onReject={onReject}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;
      // A PDF that is also oversized should be rejected for the type, not the size.
      await dispatch.drop(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeSizedFile('big.pdf', 'application/pdf', 500)] },
      });

      expect(onReject.mock.calls[0][0]).toEqual([
        { file: expect.objectContaining({ name: 'big.pdf' }), reason: 'accept' },
      ]);
    });
  });

  describe('single vs multiple', () => {
    it('replaces the file in single mode', async () => {
      await render(<Harness defaultValue={[makeFile('first.png', 'image/png')]} />);
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.drop(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeFile('second.png', 'image/png')] },
      });

      expect(query.text.maybe('first.png')).toBeNull();
      expect(query.text('second.png')).toBeInTheDocument();
    });

    it('appends files in multiple mode', async () => {
      await render(
        <Harness
          multiple
          defaultValue={[makeFile('first.png', 'image/png')]}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.drop(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeFile('second.png', 'image/png')] },
      });

      expect(query.text('first.png')).toBeInTheDocument();
      expect(query.text('second.png')).toBeInTheDocument();
    });
  });

  describe('items', () => {
    it('renders an <img> preview for image files', async () => {
      await render(<Harness defaultValue={[makeFile('a.png', 'image/png')]} />);
      const img = document.querySelector('[data-testid="file-upload-item-preview"]');
      expect(img?.tagName).toBe('IMG');
      expect(img).toHaveAttribute('alt', 'a.png');
      expect(img?.getAttribute('src')).toBeTruthy();
    });

    it('renders no preview for non-image files', async () => {
      await render(<Harness defaultValue={[makeFile('doc.pdf', 'application/pdf')]} />);
      expect(document.querySelector('[data-testid="file-upload-item-preview"]')).not.toBeInTheDocument();
    });

    it('removes a file via ItemDelete', async () => {
      await render(
        <Harness
          multiple
          defaultValue={[makeFile('a.png', 'image/png'), makeFile('b.png', 'image/png')]}
        />,
      );

      await click(query.button('Remove a.png'));

      expect(query.text.maybe('a.png')).toBeNull();
      expect(query.text('b.png')).toBeInTheDocument();
    });
  });

  describe('controlled value', () => {
    it('renders the controlled files and does not mutate them internally', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          value={[makeFile('locked.png', 'image/png')]}
          onValueChange={onValueChange}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      expect(query.text('locked.png')).toBeInTheDocument();

      await dispatch.drop(dropzone, { dataTransfer: { types: ['Files'], files: [makeFile('new.png', 'image/png')] } });

      // Controlled: the callback fires but the rendered list stays as provided.
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(query.text.maybe('new.png')).toBeNull();
      expect(query.text('locked.png')).toBeInTheDocument();
    });
  });

  describe('disabled', () => {
    it('disables trigger and hidden input', async () => {
      await render(<Harness disabled />);
      expect(query.button('Choose files')).toBeDisabled();
      expect(document.querySelector('input[type="file"]')).toBeDisabled();
    });

    it('ignores drops when disabled', async () => {
      const onValueChange = vi.fn();
      await render(
        <Harness
          disabled
          onValueChange={onValueChange}
        />,
      );
      const dropzone = document.querySelector('[data-testid="file-upload-dropzone"]') as HTMLElement;

      await dispatch.dragEnter(dropzone, {
        dataTransfer: { types: ['Files'], files: [makeFile('a.png', 'image/png')] },
      });
      await dispatch.drop(dropzone, { dataTransfer: { types: ['Files'], files: [makeFile('a.png', 'image/png')] } });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(dropzone).not.toHaveAttribute('data-dragging');
    });

    it('applies data-disabled on root, dropzone, and trigger', async () => {
      await render(<Harness disabled />);
      expect(document.querySelector('[data-testid="file-upload-root"]')).toHaveAttribute('data-disabled', '');
      expect(document.querySelector('[data-testid="file-upload-dropzone"]')).toHaveAttribute('data-disabled', '');
      expect(document.querySelector('[data-testid="file-upload-trigger"]')).toHaveAttribute('data-disabled', '');
    });
  });

  describe('render prop', () => {
    it('lets the trigger customize its element via render', async () => {
      await render(
        <FileUpload.Root>
          <FileUpload.Trigger
            render={props => (
              <button
                {...props}
                data-custom='yes'
              />
            )}
          >
            Upload
          </FileUpload.Trigger>
        </FileUpload.Root>,
      );
      const trigger = query.button('Upload');
      expect(trigger).toHaveAttribute('data-custom', 'yes');
      expect(trigger).toHaveAttribute('type', 'button');
    });
  });

  describe('context guards', () => {
    it('throws when a part is used outside Root', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(render(<FileUpload.Trigger>x</FileUpload.Trigger>)).rejects.toThrow(
        /Must be rendered inside <FileUpload.Root>/,
      );
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when empty', async () => {
      const { container } = await render(<Harness />);
      await expectAccessible(container);
    });

    it('has no violations with an image preview', async () => {
      const { container } = await render(<Harness defaultValue={[makeFile('a.png', 'image/png')]} />);
      await expectAccessible(container);
    });
  });

  it('forwards refs to the root, dropzone, trigger, item and delete button', async () => {
    const file = makeFile('a.png', 'image/png');
    const refs = {
      root: createRef<HTMLDivElement>(),
      dropzone: createRef<HTMLDivElement>(),
      trigger: createRef<HTMLButtonElement>(),
      item: createRef<HTMLDivElement>(),
      remove: createRef<HTMLButtonElement>(),
    };
    await render(
      <FileUpload.Root
        ref={refs.root}
        defaultValue={[file]}
        data-testid='file-upload-root'
      >
        <FileUpload.Dropzone
          ref={refs.dropzone}
          data-testid='file-upload-dropzone'
        >
          <FileUpload.Trigger ref={refs.trigger}>Choose files</FileUpload.Trigger>
        </FileUpload.Dropzone>
        <FileUpload.Item
          file={file}
          ref={refs.item}
          data-testid='file-upload-item'
        >
          <FileUpload.ItemDelete ref={refs.remove}>Remove a.png</FileUpload.ItemDelete>
        </FileUpload.Item>
      </FileUpload.Root>,
    );
    expect(refs.root.current).toBe(screen.getByTestId('file-upload-root'));
    expect(refs.dropzone.current).toBe(screen.getByTestId('file-upload-dropzone'));
    expect(refs.trigger.current).toBe(query.button('Choose files'));
    expect(refs.item.current).toBe(screen.getByTestId('file-upload-item'));
    expect(refs.remove.current).toBe(query.button('Remove a.png'));
  });
});
