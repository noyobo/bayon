import { useEffect, useRef, useState } from 'react';

const BAR_COUNT = 48;

/**
 * A single shared `AudioContext` for every spectrum. `createMediaElementSource`
 * can only ever be called once per media element — under React StrictMode an
 * effect runs mount → unmount → mount, so a per-hook context that we `close()`
 * in cleanup makes the second mount throw "already connected" and the spectrum
 * silently dies. A module-level context sidesteps that entirely; it lives as
 * long as the app and is lazily created on first use.
 */
let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (sharedCtx) return sharedCtx;
  const AC: typeof AudioContext | undefined =
    window.AudioContext ??
    // Safari / older WebKit names the prefixed constructor.
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  sharedCtx = new AC();
  return sharedCtx;
}

/** One `MediaElementSource` per media element; a second call on the same
 *  element throws, so we memoise the node and reuse it across StrictMode
 *  remounts (React reuses the same DOM node). */
const sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function sourceFor(
  ctx: AudioContext,
  element: HTMLAudioElement | HTMLVideoElement,
): MediaElementAudioSourceNode | null {
  const existing = sources.get(element);
  if (existing) return existing;
  try {
    const source = ctx.createMediaElementSource(element);
    sources.set(element, source);
    return source;
  } catch {
    return null;
  }
}

/**
 * Wires an `AnalyserNode` to a media element's own audio track and returns it.
 * Sampling the element's audio (rather than the system output) is what keeps
 * the bars dancing even when the system volume is at zero — the only reliable
 * way to tell "muted output" from "a file with no sound".
 *
 * Returns `null` when the Web Audio API is unavailable (happy-dom tests, some
 * embedded webviews) so callers never crash.
 */
export function useMediaSpectrum(
  ref: React.RefObject<HTMLAudioElement | HTMLVideoElement | null>,
): AnalyserNode | null {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    // Autoplay policy can leave a context created outside a user gesture in
    // `suspended`; resume it the moment the element actually plays. Without
    // this the graph stays silent even though playback "started".
    const resume = () => {
      if (ctx.state === 'suspended') void ctx.resume();
    };
    element.addEventListener('play', resume);
    element.addEventListener('playing', resume);

    const source = sourceFor(ctx, element);
    if (!source) return;

    const node = ctx.createAnalyser();
    node.fftSize = 128;
    node.smoothingTimeConstant = 0.7;
    source.connect(node);
    node.connect(ctx.destination);
    setAnalyser(node);

    return () => {
      element.removeEventListener('play', resume);
      element.removeEventListener('playing', resume);
      // Detach this analyser so a remount can wire a fresh one; the shared
      // context and the memoised source live on.
      node.disconnect();
      setAnalyser(null);
    };
  }, [ref]);

  return analyser;
}

/**
 * A canvas-drawn live frequency spectrum — a proper chart region with height,
 * not an inline strip. Draws a column per frequency bin on each animation
 * frame, plus a quiet mid-line baseline so an idle spectrum still reads as a
 * chart rather than a blank box.
 */
export function SpectrumCanvas({
  analyser,
  className,
}: {
  analyser: AnalyserNode | null;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Scale for HiDPI so bars are crisp on Retina.
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);

    const data = new Uint8Array(analyser.frequencyBinCount);
    // Smooth each column independently so bars rise and fall instead of jump.
    const levels = new Array(BAR_COUNT).fill(0);

    // Resolve theme colors once per frame so a theme switch is picked up live.
    const readColor = (name: string) => {
      const value = getComputedStyle(canvas).getPropertyValue(name).trim();
      return value || '#000';
    };

    let raf = 0;
    const draw = () => {
      analyser.getByteFrequencyData(data);
      const barColor = readColor('--color-button-primary');
      const trackColor = readColor('--color-muted');

      ctx.clearRect(0, 0, width, height);

      // Quiet baseline through the vertical centre.
      ctx.strokeStyle = trackColor;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      const gap = 2;
      const barWidth = Math.max(1, (width - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      ctx.fillStyle = barColor;

      for (let i = 0; i < BAR_COUNT; i += 1) {
        const value = (data[i] ?? 0) / 255;
        // No raised floor: an idle frame decays to the baseline, so the idle
        // spectrum is as thin as the seek bar and only rises on real signal.
        levels[i] = Math.max(value, levels[i]! * 0.85);
        const barHeight = levels[i]! * height;
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2; // centre on the baseline
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(raf);
  }, [analyser]);

  return <canvas ref={canvasRef} className={className} aria-hidden />;
}
