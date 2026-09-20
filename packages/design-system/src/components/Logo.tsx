export function Logo({
  size = 32,
  className,
  animated = false,
}: {
  size?: number;
  className?: string;
  animated?: boolean | 'loop';
}) {
  const loop = animated === 'loop';
  const draw = animated
    ? {
        strokeDasharray: 120,
        strokeDashoffset: 120,
        animation: loop
          ? 'bayon-draw-loop 2.4s cubic-bezier(0.6, 0, 0.2, 1) infinite'
          : 'bayon-draw 1.4s cubic-bezier(0.6, 0, 0.2, 1) forwards',
      }
    : undefined;
  const fade = loop ? { animation: 'bayon-fade-loop 2.4s ease-in-out infinite' } : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="Bayon"
    >
      {animated && (
        <style>{`@keyframes bayon-draw { to { stroke-dashoffset: 0; } }
@keyframes bayon-draw-loop { 0% { stroke-dashoffset: 120; opacity: 1; } 50% { stroke-dashoffset: 0; opacity: 1; } 85% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 0; } }
@keyframes bayon-fade-loop { 0%, 45% { opacity: 0; } 60%, 85% { opacity: 1; } 100% { opacity: 0; } }`}</style>
      )}
      {/* Outer ring — primary */}
      <circle cx={32} cy={32} r={22} stroke="hsl(var(--primary))" strokeWidth={3} style={draw} />
      {/* Four-face dots — primary */}
      <g fill="hsl(var(--primary))" style={fade}>
        <circle cx={32} cy={16} r={3} />
        <circle cx={48} cy={32} r={3} />
        <circle cx={32} cy={48} r={3} />
        <circle cx={16} cy={32} r={3} />
      </g>
      {/* Tip — foreground */}
      <circle cx={32} cy={32} r={5} fill="currentColor" style={fade} />
    </svg>
  );
}
