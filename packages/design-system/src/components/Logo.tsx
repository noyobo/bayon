import { bayonMark } from './bayonMark';

export function Logo({
  size = 32,
  className,
  animated = false,
}: {
  size?: number;
  className?: string;
  animated?: boolean | 'loop';
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="140 140 720 720"
      fill="hsl(var(--primary))"
      className={className}
      role="img"
      aria-label="Bayon"
    >
      {animated && (
        <style>{`@keyframes bayon-draw { from { clip-path: inset(100% 0 0); } to { clip-path: inset(0); } }
@keyframes bayon-draw-loop { 0% { clip-path: inset(100% 0 0); } 50%, 85% { clip-path: inset(0); opacity: 1; } 100% { clip-path: inset(0); opacity: 0; } }`}</style>
      )}
      <g
        style={
          animated
            ? {
                animation:
                  animated === 'loop'
                    ? 'bayon-draw-loop 2.4s cubic-bezier(0.6, 0, 0.2, 1) infinite'
                    : 'bayon-draw 1.4s cubic-bezier(0.6, 0, 0.2, 1) forwards',
              }
            : undefined
        }
      >
        <path fillRule="evenodd" d={bayonMark} />
      </g>
    </svg>
  );
}
