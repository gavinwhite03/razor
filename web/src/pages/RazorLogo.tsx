import { useId } from "react";

/**
 * Razor's mark: a stylised double-edged razor blade in the calm blue (palettes.dark.calm).
 *
 * Built from simple parts so it stays crisp at favicon size:
 *   - the blade body, a rounded bar with a half-round notch in each short end, shaded with a
 *     soft top-to-bottom gradient so it reads as brushed steel rather than a flat sticker;
 *   - the classic centre cut-out, cut with a mask so the page shows through: a long slot with a
 *     round hole in the middle and a smaller one at each end;
 *   - the honed edges, a pale band along each long side, with a short white glint near the top
 *     left catching the light.
 * The blade stands upright: drawn lying flat (x 3..45, y 4.5..19.5) and turned a quarter turn
 * into a tall 24 x 48 box. `size` is its height.
 * public/favicon.svg is the same drawing.
 */
export function RazorLogo({ size = 28, title = "Razor" }: { size?: number; /** Empty when a visible word names it already: then hidden from screen readers. */ title?: string }) {
  // Ids must be unique per page: the logo can appear more than once.
  const uid = useId().replace(/:/g, "");
  const mask = `razor-cut-${uid}`;
  const steel = `razor-steel-${uid}`;
  return (
    <svg width={size / 2} height={size} viewBox="0 0 24 48" {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      <defs>
        <linearGradient id={steel} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8CB9E6" />
          <stop offset="0.55" stopColor="#6EA2D6" />
          <stop offset="1" stopColor="#4F86BE" />
        </linearGradient>
        <mask id={mask}>
          {/* White keeps the blade, black cuts it away. */}
          <rect width="48" height="24" fill="#fff" />
          <rect x="12.5" y="10.9" width="23" height="2.2" rx="1.1" fill="#000" />
          <circle cx="24" cy="12" r="3.4" fill="#000" />
          <circle cx="13" cy="12" r="1.7" fill="#000" />
          <circle cx="35" cy="12" r="1.7" fill="#000" />
        </mask>
      </defs>
      {/* Quarter turn about the blade centre (24,12), then shift so it sits centred in 24 x 48. */}
      <g transform="translate(-12 12) rotate(90 24 12)" mask={`url(#${mask})`}>
        {/* Body: top edge, right end with an inward notch (sweep 0 bulges inwards), bottom edge, left end. */}
        <path
          d="M5.5 4.5 H42.5 a2.5 2.5 0 0 1 2.5 2.5 V9.6 a2.4 2.4 0 0 0 0 4.8 V17 a2.5 2.5 0 0 1 -2.5 2.5 H5.5 a2.5 2.5 0 0 1 -2.5 -2.5 V14.4 a2.4 2.4 0 0 0 0 -4.8 V7 a2.5 2.5 0 0 1 2.5 -2.5 Z"
          fill={`url(#${steel})`}
        />
        {/* Honed edges: pale bands just inside each long side. */}
        <rect x="6" y="6" width="36" height="1.3" rx="0.65" fill="#D9E8F7" opacity="0.9" />
        <rect x="6" y="16.7" width="36" height="1.3" rx="0.65" fill="#D9E8F7" opacity="0.55" />
        {/* Glint. */}
        <path d="M8.5 9.4 L12.5 9.4" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
      </g>
    </svg>
  );
}
