import { cn } from '@bayon/design-system';
import { useEffect, useRef, useState } from 'react';

const BAR_COUNT = 32;

/**
 * A live frequency spectrum driven by the Web Audio `AnalyserNode`. It samples
 * the element's own audio track, so the bars keep dancing even when the system
 * volume is at zero — the only reliable way to tell "muted output" apart from
 * "a file with no sound". Pauses decay to silence instead of snapping flat.
 *
 * Degrades to an empty (all-zero) array when the Web Audio API is unavailable
 * (happy-dom tests, some embedded webviews), so callers never crash.
 */
export function useMediaSpectrum(
  ref: React.RefObject<HTMLAudioElement | HTMLVideoElement | null>,
): number[] {
  const [bars, setBars] = useState<number[]>(() => new Array(BAR_COUNT).fill(0));
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const AC: typeof AudioContext | undefined =
      window.AudioContext ??
      // Safari / older WebKit names the prefixed constructor.
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    const analyserNode = (() => {
      try {
        const ctx = new AC();
        const source = ctx.createMediaElementSource(element);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.8;
        // `createMediaElementSource` reroutes the element's audio, so it must
        // still reach the speakers: source -> analyser -> destination.
        source.connect(analyser);
        analyser.connect(ctx.destination);
        ctxRef.current = ctx;
        return analyser;
      } catch {
        // A media element can only be sourced once; a remount after a failed
        // source is the common cause. Fail quietly — playback still works.
        return null;
      }
    })();

    if (!analyserNode) return;

    // Autoplay policy can leave a context created outside a user gesture in
    // `suspended`; resume it the moment the element actually plays. Without
    // this the graph stays silent even though playback "started".
    const ctx = ctxRef.current;
    const resume = () => {
      if (ctx?.state === 'suspended') void ctx.resume();
    };
    element.addEventListener('play', resume);

    const data = new Uint8Array(analyserNode.frequencyBinCount);
    const tick = () => {
      analyserNode.getByteFrequencyData(data);
      setBars((prev) => {
        const next = new Array(BAR_COUNT);
        for (let i = 0; i < BAR_COUNT; i += 1) {
          // Take the low band (most audible) and normalise to 0..1. A modest
          // floor keeps a silent frame from reading as "no signal at all".
          const value = data[i] ?? 0;
          const target = value / 255;
          // Exponential decay toward the target smooths the bars; on pause the
          // analyser feeds zeros, so they ease down instead of snapping flat.
          const prevValue = prev[i] ?? 0;
          next[i] = Math.max(target, prevValue * 0.75);
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      element.removeEventListener('play', resume);
      const ctx = ctxRef.current;
      ctxRef.current = null;
      // Close the context so repeated mounts do not leak WebKit audio contexts.
      void ctx?.close();
    };
  }, [ref]);

  return bars;
}

/**
 * A horizontal row of frequency bars over a full-width track, mirroring the
 * seek bar's track + fill structure. The track is always visible so the strip
 * reads as "spectrum lives here" even before playback; bars rise from the
 * bottom of the track as the signal plays. Flat and unrounded, like the seek bar.
 */
export function SpectrumBar({ bars, className }: { bars: number[]; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('relative flex h-1 items-end gap-px overflow-hidden', className)}
    >
      {/* Track: always visible, so an idle strip is still a visible strip. */}
      <span className="absolute inset-0 bg-control-hover" />
      {bars.map((value, i) => {
        const height = Math.round(value * 100);
        const active = value > 0.04;
        return (
          <span
            key={i}
            className={cn(
              'relative min-w-px flex-1 transition-[height] duration-75 ease-linear',
              active ? 'bg-button-primary' : 'bg-transparent',
            )}
            style={{ height: `${height}%` }}
          />
        );
      })}
    </div>
  );
}
