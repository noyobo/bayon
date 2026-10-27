import { type ByteChangeTone, byteChangeTone, type FileDiff, formatBytes } from '@bayon/core';
import { cn, PaneEmpty, Tabs, TabsList, TabsTrigger } from '@bayon/design-system';
import { ImageOff } from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';
import { type ImageDiffMode, useUi } from '@/features/ui/store';

/** Desktop's checkerboard tile, so transparent pixels stay visible on either theme. */
const CHECKERBOARD =
  'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABQAAAAUAQMAAAC3R49OAAAABlBMVEX5+fn///8pDrwNAAAAFElEQVQI12NgsP/AQAz+f4CBGAwAJIIdTTn0+w0AAAAASUVORK5CYII=)';

const MODES: { id: ImageDiffMode; label: string }[] = [
  { id: 'two-up', label: '2-up' },
  { id: 'swipe', label: 'Swipe' },
  { id: 'onion', label: 'Onion Skin' },
  { id: 'difference', label: 'Difference' },
];

const TONE_CLASS: Record<ByteChangeTone, string> = {
  muted: 'text-muted',
  danger: 'text-danger',
  success: 'text-success',
  warning: 'text-primary',
};

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  heic: 'image/heic',
  heif: 'image/heif',
};

export interface ImageSize {
  width: number;
  height: number;
}

const ZERO: ImageSize = { width: 0, height: 0 };

export function imageMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? 'application/octet-stream';
}

function isMode(value: string): value is ImageDiffMode {
  return MODES.some((mode) => mode.id === value);
}

/**
 * Fit `image` inside `container` without scaling up.
 * Same ratio rule as GitHub Desktop `getAspectFitSize`.
 */
export function getAspectFitSize(image: ImageSize, container: ImageSize): ImageSize {
  const heightRatio = container.height < image.height ? image.height / container.height : 1;
  const widthRatio = container.width < image.width ? image.width / container.width : 1;
  let ratio = Math.max(1, widthRatio);
  if (widthRatio < heightRatio) ratio = Math.max(1, heightRatio);
  return { width: image.width / ratio, height: image.height / ratio };
}

/** The larger of the two fitted sizes, so both images share one box. */
export function getMaxFitSize(
  previous: ImageSize,
  current: ImageSize,
  container: ImageSize,
): ImageSize {
  const previousSize = getAspectFitSize(previous, container);
  const currentSize = getAspectFitSize(current, container);
  return {
    width: Math.max(previousSize.width, currentSize.width),
    height: Math.max(previousSize.height, currentSize.height),
  };
}

function byteDiffSummary(
  oldBytes: number,
  newBytes: number,
): { text: string; tone: ByteChangeTone } {
  const delta = newBytes - oldBytes;
  if (delta === 0) return { text: 'No size difference', tone: 'muted' };
  const sign = delta > 0 ? '+' : '-';
  const amount = `${sign}${formatBytes(Math.abs(delta))}`;
  const percent = oldBytes === 0 ? null : `${Math.abs(Math.round((newBytes / oldBytes) * 100))}%`;
  return {
    text: percent ? `${amount} (${percent})` : amount,
    tone: byteChangeTone(oldBytes, newBytes),
  };
}

function dataUrl(mime: string, contents: string): string {
  return `data:${mime};base64,${contents}`;
}

function SizeLine({
  width,
  height,
  bytes,
}: {
  width: number;
  height: number;
  bytes: number | null;
}) {
  return (
    <p className="whitespace-nowrap text-center text-xs tabular-nums text-muted">
      <span className="font-semibold">W:</span> {width} px |{' '}
      <span className="font-semibold">H:</span> {height} px
      {bytes != null && (
        <>
          {' '}
          | <span className="font-semibold">Size:</span> {formatBytes(bytes)}
        </>
      )}
    </p>
  );
}

function CheckerImage({
  src,
  alt,
  frame,
  onLoad,
  style,
  checker,
}: {
  src: string;
  alt: string;
  frame?: 'danger' | 'success';
  onLoad: (img: HTMLImageElement) => void;
  style?: CSSProperties;
  /** False when the parent already paints the tile (swipe, onion, difference). */
  checker: boolean;
}) {
  return (
    <img
      src={src}
      alt={alt}
      data-checkerboard={checker ? '' : undefined}
      className={cn(
        'block max-h-full max-w-full',
        frame === 'danger' && 'border border-danger',
        frame === 'success' && 'border border-success',
      )}
      style={{
        backgroundImage: checker ? CHECKERBOARD : undefined,
        ...style,
      }}
      onLoad={(event) => onLoad(event.currentTarget)}
    />
  );
}

function useBox() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<ImageSize | null>(null);
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const measure = (rect: DOMRectReadOnly) => {
      const next = { width: Math.round(rect.width), height: Math.round(rect.height) };
      setSize((prev) =>
        prev && prev.width === next.width && prev.height === next.height ? prev : next,
      );
    };
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) measure(rect);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { ref: setNode, size };
}

export function ImageDiff({ diff }: { diff: FileDiff }) {
  const stored = useUi((state) => state.imageDiffMode);
  const mode = isMode(stored) ? stored : 'two-up';
  const mime = imageMime(diff.path);
  const compare = Boolean(diff.oldImage && diff.newImage);
  const [previousSize, setPreviousSize] = useState<ImageSize | null>(null);
  const [currentSize, setCurrentSize] = useState<ImageSize | null>(null);
  const box = useBox();

  useEffect(() => {
    setPreviousSize(null);
    setCurrentSize(null);
  }, [diff.oldImage, diff.newImage]);

  if (!diff.oldImage && !diff.newImage) {
    return (
      <PaneEmpty
        icon={<ImageOff />}
        title="Image unavailable"
        description="The contents could not be loaded."
      />
    );
  }

  const previousSrc = diff.oldImage ? dataUrl(mime, diff.oldImage) : null;
  const currentSrc = diff.newImage ? dataUrl(mime, diff.newImage) : null;
  // Labels, the size line, and the slider sit outside the bitmap. Keep them out of the fit box.
  const chrome = mode === 'two-up' ? 88 : mode === 'difference' ? 0 : 36;
  const fitBox = box.size
    ? {
        width: mode === 'two-up' ? Math.max(0, box.size.width / 2 - 16) : box.size.width,
        height: Math.max(0, box.size.height - chrome),
      }
    : null;
  const maxSize =
    previousSize && currentSize && fitBox ? getMaxFitSize(previousSize, currentSize, fitBox) : ZERO;
  const frame =
    maxSize.width > 0
      ? maxSize
      : {
          width: Math.max(previousSize?.width ?? 0, currentSize?.width ?? 0),
          height: Math.max(previousSize?.height ?? 0, currentSize?.height ?? 0),
        };

  const onMode = (value: string) => {
    if (isMode(value)) useUi.getState().setImageDiffMode(value);
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      {compare && previousSrc && currentSrc ? (
        <Tabs value={mode} onValueChange={onMode} className="flex h-full min-h-0 flex-col">
          <TabsList className="mx-auto mt-3 shrink-0">
            {MODES.map((item) => (
              <TabsTrigger key={item.id} value={item.id}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div
            ref={box.ref}
            className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 pb-4"
          >
            {mode === 'two-up' && (
              <TwoUp
                previousSrc={previousSrc}
                currentSrc={currentSrc}
                previousSize={previousSize ?? ZERO}
                currentSize={currentSize ?? ZERO}
                oldBytes={diff.oldBytes}
                newBytes={diff.newBytes}
                maxSize={maxSize}
                onPrevious={setPreviousSize}
                onCurrent={setCurrentSize}
              />
            )}
            {mode === 'swipe' && (
              <Swipe
                previousSrc={previousSrc}
                currentSrc={currentSrc}
                maxSize={frame}
                onPrevious={setPreviousSize}
                onCurrent={setCurrentSize}
              />
            )}
            {mode === 'onion' && (
              <OnionSkin
                previousSrc={previousSrc}
                currentSrc={currentSrc}
                maxSize={frame}
                onPrevious={setPreviousSize}
                onCurrent={setCurrentSize}
              />
            )}
            {mode === 'difference' && (
              <DifferenceBlend
                previousSrc={previousSrc}
                currentSrc={currentSrc}
                maxSize={frame}
                onPrevious={setPreviousSize}
                onCurrent={setCurrentSize}
              />
            )}
          </div>
        </Tabs>
      ) : (
        <div className="flex h-full min-h-0 items-center justify-center p-4">
          {previousSrc ? (
            <OneSide
              label="Deleted"
              frame="danger"
              src={previousSrc}
              bytes={diff.oldBytes}
              onLoad={setPreviousSize}
            />
          ) : (
            currentSrc && (
              <OneSide
                label="Added"
                frame="success"
                src={currentSrc}
                bytes={diff.newBytes}
                onLoad={setCurrentSize}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

function OneSide({
  label,
  frame,
  src,
  bytes,
  onLoad,
}: {
  label: 'Deleted' | 'Added';
  frame: 'danger' | 'success';
  src: string;
  bytes: number | null;
  onLoad: (size: ImageSize) => void;
}) {
  const [size, setSize] = useState<ImageSize>(ZERO);
  return (
    <figure className="flex max-h-full max-w-full flex-col items-center gap-2">
      <figcaption
        className={cn(
          'shrink-0 text-xs font-semibold',
          frame === 'danger' ? 'text-danger' : 'text-success',
        )}
      >
        {label}
      </figcaption>
      <CheckerImage
        src={src}
        alt={label}
        frame={frame}
        checker
        onLoad={(img) => {
          const next = { width: img.naturalWidth, height: img.naturalHeight };
          setSize(next);
          onLoad(next);
        }}
      />
      <figcaption className="shrink-0">
        <SizeLine width={size.width} height={size.height} bytes={bytes} />
      </figcaption>
    </figure>
  );
}

function TwoUp({
  previousSrc,
  currentSrc,
  previousSize,
  currentSize,
  oldBytes,
  newBytes,
  maxSize,
  onPrevious,
  onCurrent,
}: {
  previousSrc: string;
  currentSrc: string;
  previousSize: ImageSize;
  currentSize: ImageSize;
  oldBytes: number | null;
  newBytes: number | null;
  maxSize: ImageSize;
  onPrevious: (size: ImageSize) => void;
  onCurrent: (size: ImageSize) => void;
}) {
  const cap = maxSize.width >= 200 ? maxSize.width : undefined;
  const limit: CSSProperties | undefined = cap
    ? { maxWidth: cap, maxHeight: maxSize.height > 0 ? maxSize.height : undefined }
    : undefined;
  const summary = oldBytes != null && newBytes != null ? byteDiffSummary(oldBytes, newBytes) : null;
  return (
    <div className="flex max-w-full flex-col items-center">
      <div className="inline-grid max-w-full grid-cols-2 items-center gap-x-8 gap-y-2">
        <p className="text-center text-xs font-semibold text-danger">Deleted</p>
        <p className="text-center text-xs font-semibold text-success">Added</p>
        <div className="flex justify-center">
          <CheckerImage
            src={previousSrc}
            alt="Deleted"
            frame="danger"
            checker
            style={limit}
            onLoad={(img) => onPrevious({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
        <div className="flex justify-center">
          <CheckerImage
            src={currentSrc}
            alt="Added"
            frame="success"
            checker
            style={limit}
            onLoad={(img) => onCurrent({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
        <SizeLine width={previousSize.width} height={previousSize.height} bytes={oldBytes} />
        <SizeLine width={currentSize.width} height={currentSize.height} bytes={newBytes} />
      </div>
      {summary && (
        <p className="pt-3 text-xs font-semibold text-muted">
          Diff: <span className={TONE_CLASS[summary.tone]}>{summary.text}</span>
        </p>
      )}
    </div>
  );
}

/** How much wider the slider is than the images. */
const SLIDER_OVERFLOW = 14;

function Swipe({
  previousSrc,
  currentSrc,
  maxSize,
  onPrevious,
  onCurrent,
}: {
  previousSrc: string;
  currentSrc: string;
  maxSize: ImageSize;
  onPrevious: (size: ImageSize) => void;
  onCurrent: (size: ImageSize) => void;
}) {
  const [percentage, setPercentage] = useState(0);
  const revealed = maxSize.width * (1 - percentage / 100);
  const box = { height: maxSize.height, width: maxSize.width };
  const clip = (inset: string): CSSProperties => ({
    position: 'absolute',
    top: 0,
    left: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: maxSize.height,
    width: maxSize.width,
    clipPath: inset,
  });
  const sliderWidth = maxSize.width > 0 ? maxSize.width + SLIDER_OVERFLOW : 160;
  return (
    <div className="flex flex-col items-center gap-3">
      <input
        type="range"
        className="shrink-0"
        style={{ width: sliderWidth }}
        min={0}
        max={100}
        step={0.1}
        value={percentage}
        aria-label="Swipe between images"
        onChange={(event) => setPercentage(event.currentTarget.valueAsNumber)}
      />
      <div
        data-checkerboard=""
        className="relative"
        style={{ ...box, backgroundImage: CHECKERBOARD }}
      >
        <div style={clip(`inset(0 ${Math.floor(revealed)}px 0 0)`)}>
          <CheckerImage
            src={previousSrc}
            alt="Deleted"
            checker={false}
            style={{ maxHeight: maxSize.height, maxWidth: maxSize.width }}
            onLoad={(img) => onPrevious({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
        <div style={clip(`inset(0 0 0 ${Math.floor(maxSize.width - revealed)}px)`)}>
          <CheckerImage
            src={currentSrc}
            alt="Added"
            checker={false}
            style={{ maxHeight: maxSize.height, maxWidth: maxSize.width }}
            onLoad={(img) => onCurrent({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
      </div>
    </div>
  );
}

function OnionSkin({
  previousSrc,
  currentSrc,
  maxSize,
  onPrevious,
  onCurrent,
}: {
  previousSrc: string;
  currentSrc: string;
  maxSize: ImageSize;
  onPrevious: (size: ImageSize) => void;
  onCurrent: (size: ImageSize) => void;
}) {
  const [crossfade, setCrossfade] = useState(50);
  const box = { height: maxSize.height, width: maxSize.width };
  const sliderWidth = maxSize.width > 0 ? Math.max(maxSize.width / 2, 120) : 160;
  return (
    <div className="flex flex-col items-center gap-3">
      <input
        type="range"
        className="shrink-0"
        style={{ width: sliderWidth }}
        min={0}
        max={100}
        step={0.1}
        value={crossfade}
        aria-label="Onion skin opacity"
        onChange={(event) => setCrossfade(event.currentTarget.valueAsNumber)}
      />
      <div
        data-checkerboard=""
        className="relative"
        style={{ ...box, backgroundImage: CHECKERBOARD }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <CheckerImage
            src={previousSrc}
            alt="Deleted"
            checker={false}
            style={{ maxHeight: maxSize.height, maxWidth: maxSize.width }}
            onLoad={(img) => onPrevious({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ opacity: crossfade / 100 }}
        >
          <CheckerImage
            src={currentSrc}
            alt="Added"
            checker={false}
            style={{ maxHeight: maxSize.height, maxWidth: maxSize.width }}
            onLoad={(img) => onCurrent({ width: img.naturalWidth, height: img.naturalHeight })}
          />
        </div>
      </div>
    </div>
  );
}

function DifferenceBlend({
  previousSrc,
  currentSrc,
  maxSize,
  onPrevious,
  onCurrent,
}: {
  previousSrc: string;
  currentSrc: string;
  maxSize: ImageSize;
  onPrevious: (size: ImageSize) => void;
  onCurrent: (size: ImageSize) => void;
}) {
  const box = { height: maxSize.height, width: maxSize.width };
  return (
    <div className="relative" style={{ ...box, transform: 'translate3d(0, 0, 0)' }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <CheckerImage
          src={previousSrc}
          alt="Deleted"
          checker={false}
          style={{ maxHeight: maxSize.height, maxWidth: maxSize.width, background: 'transparent' }}
          onLoad={(img) => onPrevious({ width: img.naturalWidth, height: img.naturalHeight })}
        />
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <CheckerImage
          src={currentSrc}
          alt="Added"
          checker={false}
          style={{
            maxHeight: maxSize.height,
            maxWidth: maxSize.width,
            background: 'transparent',
            mixBlendMode: 'difference',
          }}
          onLoad={(img) => onCurrent({ width: img.naturalWidth, height: img.naturalHeight })}
        />
      </div>
    </div>
  );
}
