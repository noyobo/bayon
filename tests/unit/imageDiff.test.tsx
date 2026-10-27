import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { demoAddedImageDiff, demoImageDiff } from '../../apps/desktop/src/core/demo';
import {
  getAspectFitSize,
  getMaxFitSize,
  ImageDiff,
  imageMime,
} from '../../apps/desktop/src/features/diff/ImageDiff';
import { useUi } from '../../apps/desktop/src/features/ui/store';

afterEach(cleanup);

function loadImage(img: HTMLElement, width: number, height: number) {
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  fireEvent.load(img);
}

describe('image diff', () => {
  it('fits the larger image and picks a mime from the extension', () => {
    expect(imageMime('photo.jpg')).toBe('image/jpeg');
    expect(imageMime('icon.svg')).toBe('image/svg+xml');
    expect(imageMime('assets/logo.png')).toBe('image/png');
    expect(imageMime('scan.tiff')).toBe('image/tiff');
    expect(imageMime('scan.tif')).toBe('image/tiff');
    expect(imageMime('photo.heic')).toBe('image/heic');
    expect(imageMime('photo.heif')).toBe('image/heif');
    expect(getAspectFitSize({ width: 400, height: 200 }, { width: 200, height: 200 })).toEqual({
      width: 200,
      height: 100,
    });
    expect(
      getMaxFitSize(
        { width: 400, height: 200 },
        { width: 100, height: 100 },
        { width: 200, height: 200 },
      ),
    ).toEqual({ width: 200, height: 100 });
  });

  it('shows a checkerboard, both pixel sizes, and the byte change in 2-up', async () => {
    useUi.setState({ imageDiffMode: 'two-up' });
    const user = userEvent.setup();
    const view = render(<ImageDiff diff={demoImageDiff} />);

    expect(view.getByRole('tab', { name: '2-up' })).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Swipe' })).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Onion Skin' })).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Difference' })).toBeTruthy();

    const images = view.getAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images.every((img) => img.hasAttribute('data-checkerboard'))).toBe(true);
    loadImage(images[0]!, 96, 40);
    loadImage(images[1]!, 64, 48);

    const sizes = view.getAllByText('W:').map((node) => node.closest('p')?.textContent ?? '');
    expect(sizes[0]).toContain('96');
    expect(sizes[0]).toContain('40');
    expect(sizes[1]).toContain('64');
    expect(sizes[1]).toContain('48');
    expect(view.getByText('+8 B (107%)')).toBeTruthy();

    await user.click(view.getByRole('tab', { name: 'Swipe' }));
    expect(view.getByRole('slider', { name: 'Swipe between images' })).toBeTruthy();
    expect(view.getByRole('img', { name: 'Deleted' }).closest('[data-checkerboard]')).toBeTruthy();
    expect(useUi.getState().imageDiffMode).toBe('swipe');

    await user.click(view.getByRole('tab', { name: 'Onion Skin' }));
    expect(view.getByRole('slider', { name: 'Onion skin opacity' })).toHaveValue('50');

    await user.click(view.getByRole('tab', { name: 'Difference' }));
    expect(view.getByRole('img', { name: 'Added' }).style.mixBlendMode).toBe('difference');
  });

  it('skips the mode switch when only one side exists', () => {
    useUi.setState({ imageDiffMode: 'swipe' });
    const added = render(<ImageDiff diff={demoAddedImageDiff} />);
    expect(added.queryByRole('tab', { name: 'Swipe' })).toBeNull();
    const addedImg = added.getByRole('img', { name: 'Added' });
    expect(addedImg.hasAttribute('data-checkerboard')).toBe(true);
    loadImage(addedImg, 64, 48);
    const caption = added.getByText('W:').closest('p')?.textContent ?? '';
    expect(caption).toContain('64');
    expect(caption).toContain('48');
    added.unmount();

    const deleted = render(
      <ImageDiff diff={{ ...demoImageDiff, status: 'deleted', newImage: null, newBytes: null }} />,
    );
    expect(deleted.queryByRole('tab', { name: '2-up' })).toBeNull();
    expect(deleted.getByRole('img', { name: 'Deleted' }).hasAttribute('data-checkerboard')).toBe(
      true,
    );
  });
});
