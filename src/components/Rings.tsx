/** The adoption term drawn like the inside of a trunk: one ring per year, filled as the days pass. */
export default function Rings({ progress, years, children, label }: { progress: number; years: number; children: React.ReactNode; label: string }) {
  const n = Math.min(9, Math.max(1, years));
  const inner = 74, outer = 142, gap = (outer - inner) / n;
  const ring = (r: number, seed: number) => {
    const pts = Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2 - Math.PI / 2;
      const w = r + Math.sin(a * 3 + seed) * 1.5 + Math.sin(a * 5 + seed * 2.300) * 0.9;
      return `${(150 + Math.cos(a) * w).toFixed(1)} ${(150 + Math.sin(a) * w).toFixed(1)}`;
    });
    return `M${pts.join('L')}Z`;
  };
  return (
    <div className="rings" role="img" aria-label={label}>
      <svg viewBox="0 0 300 300" aria-hidden="true">
        {Array.from({ length: n }, (_, i) => {
          const d = ring(inner + gap * (i + 0.5), i * 1.700 + 0.500);
          const fill = Math.min(1, Math.max(0, progress * n - i));
          return (
            <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={d} stroke="var(--ring-off)" strokeWidth={Math.min(11, gap * 0.500)} />
              {fill > 0 && <path d={d} pathLength={1} stroke="var(--ring-on)" strokeWidth={Math.min(11, gap * 0.500)} strokeDasharray={`${fill} 2`} className="ring-fill" />}
            </g>
          );
        })}
      </svg>
      <div className="rings-mid">{children}</div>
    </div>
  );
}
