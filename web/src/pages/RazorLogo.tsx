/**
 * Razor's mark: a stylised double-edged razor blade in the calm blue (palettes.dark.calm).
 *
 * Built from simple parts so it stays crisp at favicon size:
 *   - the blade body, a rounded bar with a half-round notch cut into each short end;
 *   - the centre slot (a long rounded slot with a round hole in the middle), cut out with a
 *     mask so the page shows through, as on a real blade;
 *   - two thin bevel lines along the long edges, the "sharp" part, in a lighter blue.
 * The whole blade is tilted a little so it reads as an object, not a button.
 * public/favicon.svg is the same drawing.
 */
export function RazorLogo({ size = 28, title = "Razor" }: { size?: number; /** Empty when a visible word names it already: then hidden from screen readers. */ title?: string }) {
  const blue = "#6EA2D6";
  const edge = "#CFE1F3";
  return (
    <svg width={size * 2} height={size} viewBox="0 0 48 24" {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
      <defs>
        <mask id="razor-blade-slot">
          {/* White keeps the blade, black cuts the slot out. */}
          <rect width="48" height="24" fill="#fff" />
          <rect x="13" y="10.6" width="22" height="2.8" rx="1.4" fill="#000" />
          <circle cx="24" cy="12" r="3.2" fill="#000" />
        </mask>
      </defs>
      <g transform="rotate(-10 24 12)">
        {/* Body: top edge, right end with an inward notch (sweep 0 bulges inwards), bottom edge, left end. */}
        <path
          d="M5 4 H43 a2 2 0 0 1 2 2 V9 a3 3 0 0 0 0 6 V18 a2 2 0 0 1 -2 2 H5 a2 2 0 0 1 -2 -2 V15 a3 3 0 0 0 0 -6 V6 a2 2 0 0 1 2 -2 Z"
          fill={blue}
          mask="url(#razor-blade-slot)"
        />
        {/* Bevels: the honed edges. */}
        <path d="M7 6.6 H41 M7 17.4 H41" stroke={edge} strokeWidth="1" strokeLinecap="round" opacity="0.85" />
      </g>
    </svg>
  );
}
