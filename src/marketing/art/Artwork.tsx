import type React from "react";

/**
 * Every image on the marketing site is drawn here as inline SVG.
 *
 * No external asset ever loads: nothing to 404, nothing to wait on, and the art
 * inherits the page's own gradient tokens so a palette change moves the
 * illustrations with it. Each piece is decorative, so it carries
 * `aria-hidden` and the surrounding section supplies the real text.
 */

interface ArtProps {
  className?: string;
}

/** Soft blurred colour field used behind dark sections. */
export function MeshBackdrop({ className = "" }: ArtProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 800"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="mesh-a" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#6366F1" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mesh-b" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mesh-c" cx="50%" cy="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="mk-mesh">
        <circle cx="280" cy="240" r="360" fill="url(#mesh-a)" />
        <circle cx="920" cy="300" r="320" fill="url(#mesh-b)" />
        <circle cx="620" cy="640" r="380" fill="url(#mesh-c)" />
      </g>
    </svg>
  );
}

/** Faint engineering grid, used to give dark sections a sense of scale. */
export function GridField({ className = "" }: ArtProps) {
  return (
    <svg className={className} aria-hidden="true">
      <defs>
        <pattern id="grid-cell" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M56 0H0v56" fill="none" stroke="currentColor" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid-cell)" />
    </svg>
  );
}

/**
 * The hero picture: a refund review console, drawn rather than screenshotted so
 * it stays crisp at any size and matches the palette exactly.
 */
export function HeroConsole({ className = "" }: ArtProps) {
  const rows = [
    { id: "rr_015", who: "Layla Hassan", amount: "$119.00", tone: "#FBBF24", label: "Requested" },
    { id: "rr_014", who: "Marcus Webb", amount: "$225.00", tone: "#38BDF8", label: "In review" },
    { id: "rr_011", who: "Kenji Tanaka", amount: "$237.00", tone: "#34D399", label: "Settled" },
    { id: "rr_009", who: "Ivan Petrov", amount: "$82.00", tone: "#34D399", label: "Settled" },
  ];

  return (
    <svg className={className} viewBox="0 0 720 480" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="console-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#111C33" />
          <stop offset="100%" stopColor="#0A1327" />
        </linearGradient>
        <linearGradient id="console-bar" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient id="console-edge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366F1" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#A855F7" stopOpacity="0.8" />
        </linearGradient>
      </defs>

      <rect x="8" y="8" width="704" height="464" rx="22" fill="url(#console-face)" />
      <rect
        x="8.5"
        y="8.5"
        width="703"
        height="463"
        rx="21.5"
        stroke="url(#console-edge)"
        strokeWidth="1.5"
      />

      {/* title bar */}
      <circle cx="42" cy="44" r="5" fill="#F87171" />
      <circle cx="60" cy="44" r="5" fill="#FBBF24" />
      <circle cx="78" cy="44" r="5" fill="#34D399" />
      <rect x="104" y="37" width="150" height="14" rx="7" fill="#1E2A45" />

      {/* stat tiles */}
      <g>
        <rect x="32" y="76" width="200" height="86" rx="14" fill="#4F46E5" />
        <rect x="48" y="96" width="86" height="8" rx="4" fill="#C7D2FE" opacity="0.85" />
        <rect x="48" y="116" width="126" height="18" rx="6" fill="#FFFFFF" />
        <rect x="48" y="142" width="70" height="7" rx="3.5" fill="#C7D2FE" opacity="0.7" />
      </g>
      {[248, 464].map((x, i) => (
        <g key={x}>
          <rect x={x} y="76" width="200" height="86" rx="14" fill="#16233D" />
          <rect x={x + 16} y="96" width={i === 0 ? 74 : 92} height="8" rx="4" fill="#33436A" />
          <rect x={x + 16} y="116" width={i === 0 ? 96 : 74} height="18" rx="6" fill="#DCE5F5" />
          <rect x={x + 16} y="142" width="58" height="7" rx="3.5" fill="#33436A" />
        </g>
      ))}

      {/* chart */}
      <rect x="32" y="180" width="416" height="164" rx="14" fill="#16233D" />
      {[
        [64, 96],
        [116, 74],
        [168, 108],
        [220, 62],
        [272, 88],
        [324, 46],
        [376, 70],
      ].map(([x, h], i) => (
        <rect
          key={x}
          x={x}
          y={324 - h}
          width="26"
          height={h}
          rx="6"
          fill="url(#console-bar)"
          opacity={i === 2 ? 1 : 0.82}
        />
      ))}
      <path
        d="M77 246 L129 262 L181 214 L233 268 L285 236 L337 282 L389 252"
        stroke="#22D3EE"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />

      {/* donut */}
      <g transform="translate(464 180)">
        <rect width="216" height="164" rx="14" fill="#16233D" />
        <g transform="translate(108 82)">
          <circle r="46" fill="none" stroke="#22314F" strokeWidth="18" />
          <circle
            r="46"
            fill="none"
            stroke="#818CF8"
            strokeWidth="18"
            strokeDasharray="118 171"
            strokeLinecap="round"
            transform="rotate(-90)"
          />
          <circle
            r="46"
            fill="none"
            stroke="#22D3EE"
            strokeWidth="18"
            strokeDasharray="62 227"
            strokeLinecap="round"
            transform="rotate(52)"
          />
          <circle
            r="46"
            fill="none"
            stroke="#F472B6"
            strokeWidth="18"
            strokeDasharray="34 255"
            strokeLinecap="round"
            transform="rotate(140)"
          />
        </g>
      </g>

      {/* queue rows */}
      {rows.map((row, i) => (
        <g key={row.id} transform={`translate(32 ${362 + i * 26})`}>
          <rect width="648" height="20" rx="6" fill={i % 2 === 0 ? "#16233D" : "#131F36"} />
          <rect x="12" y="6" width="46" height="8" rx="4" fill="#4C5D85" />
          <rect x="76" y="6" width="120" height="8" rx="4" fill="#8FA3CC" />
          <rect x="470" y="6" width="52" height="8" rx="4" fill="#DCE5F5" />
          <rect x="556" y="4" width="72" height="12" rx="6" fill={row.tone} opacity="0.22" />
          <circle cx="566" cy="10" r="3" fill={row.tone} />
        </g>
      ))}
    </svg>
  );
}

/** Floating "approved" chip that rides the hero parallax. */
export function ApprovalChip({ className = "" }: ArtProps) {
  return (
    <svg className={className} viewBox="0 0 260 92" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="chip-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EEF2FF" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="256" height="88" rx="18" fill="url(#chip-face)" />
      <rect x="2.5" y="2.5" width="255" height="87" rx="17.5" stroke="#C7D2FE" />
      <circle cx="42" cy="46" r="18" fill="#10B981" opacity="0.14" />
      <path
        d="M34 46.5 L40 52.5 L51 40.5"
        stroke="#059669"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="196" y="34" width="44" height="24" rx="12" fill="#4F46E5" opacity="0.1" />
    </svg>
  );
}

/** A phone showing the customer side of a refund. */
export function PhoneMock({ className = "" }: ArtProps) {
  return (
    <svg className={className} viewBox="0 0 240 480" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="phone-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="phone-head" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="228" height="468" rx="38" fill="#0B1226" />
      <rect x="14" y="14" width="212" height="452" rx="32" fill="url(#phone-body)" />
      <rect x="14" y="14" width="212" height="150" rx="32" fill="url(#phone-head)" />
      <rect x="92" y="26" width="56" height="7" rx="3.5" fill="#FFFFFF" opacity="0.5" />
      <rect x="38" y="62" width="104" height="10" rx="5" fill="#FFFFFF" opacity="0.75" />
      <rect x="38" y="86" width="150" height="26" rx="8" fill="#FFFFFF" />
      <rect x="38" y="124" width="82" height="8" rx="4" fill="#FFFFFF" opacity="0.6" />

      {[190, 250, 310].map((y, i) => (
        <g key={y}>
          <rect x="32" y={y} width="176" height="46" rx="12" fill="#FFFFFF" />
          <circle cx="56" cy={y + 23} r="12" fill={i === 0 ? "#34D399" : i === 1 ? "#FBBF24" : "#818CF8"} opacity="0.2" />
          <circle cx="56" cy={y + 23} r="5" fill={i === 0 ? "#059669" : i === 1 ? "#D97706" : "#4F46E5"} />
          <rect x="78" y={y + 14} width="76" height="8" rx="4" fill="#334155" />
          <rect x="78" y={y + 28} width="52" height="6" rx="3" fill="#94A3B8" />
        </g>
      ))}
      <rect x="32" y="378" width="176" height="44" rx="14" fill="#4F46E5" />
      <rect x="82" y="396" width="76" height="8" rx="4" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

/** Security section art: a shield built out of ledger lines. */
export function LedgerShield({ className = "" }: ArtProps) {
  return (
    <svg className={className} viewBox="0 0 420 420" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="shield-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0B1226" />
        </linearGradient>
        <linearGradient id="shield-edge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <clipPath id="shield-clip">
          <path d="M210 32 L358 84 V214 C358 300 292 356 210 388 C128 356 62 300 62 214 V84 Z" />
        </clipPath>
      </defs>

      <path
        d="M210 32 L358 84 V214 C358 300 292 356 210 388 C128 356 62 300 62 214 V84 Z"
        fill="url(#shield-face)"
      />
      <g clipPath="url(#shield-clip)" opacity="0.85">
        {Array.from({ length: 9 }).map((_, i) => (
          <g key={i} transform={`translate(0 ${86 + i * 30})`}>
            <rect x="92" width="96" height="8" rx="4" fill="#2A3A5C" />
            <rect x="204" width="58" height="8" rx="4" fill="#33456C" />
            <rect x="278" width="42" height="8" rx="4" fill={i % 3 === 0 ? "#22D3EE" : "#3B4E78"} opacity={i % 3 === 0 ? 0.8 : 1} />
          </g>
        ))}
      </g>
      <path
        d="M210 32 L358 84 V214 C358 300 292 356 210 388 C128 356 62 300 62 214 V84 Z"
        stroke="url(#shield-edge)"
        strokeWidth="2.5"
      />
      <g transform="translate(210 208)">
        <circle r="52" fill="#0B1226" opacity="0.72" />
        <circle r="52" fill="none" stroke="url(#shield-edge)" strokeWidth="2" />
        <path
          d="M-18 2 L-6 15 L20 -14"
          stroke="#22D3EE"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

/** Wordmarks for the trust strip. Fictional brands, drawn as pure geometry. */
export function PartnerMark({ name, glyph }: { name: string; glyph: "orbit" | "prism" | "wave" | "node" | "arc" | "grid" }) {
  const glyphs: Record<string, React.ReactElement> = {
    orbit: (
      <>
        <circle cx="14" cy="14" r="6" fill="currentColor" />
        <ellipse cx="14" cy="14" rx="13" ry="6" stroke="currentColor" strokeWidth="2" fill="none" />
      </>
    ),
    prism: (
      <>
        <path d="M14 2 L26 24 H2 Z" stroke="currentColor" strokeWidth="2" fill="none" />
        <path d="M14 2 V24" stroke="currentColor" strokeWidth="2" />
      </>
    ),
    wave: (
      <path
        d="M2 18 C7 6 11 6 14 14 C17 22 21 22 26 10"
        stroke="currentColor"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
    ),
    node: (
      <>
        <circle cx="6" cy="20" r="3.5" fill="currentColor" />
        <circle cx="22" cy="20" r="3.5" fill="currentColor" />
        <circle cx="14" cy="6" r="3.5" fill="currentColor" />
        <path d="M6 20 L14 6 L22 20 Z" stroke="currentColor" strokeWidth="1.6" fill="none" />
      </>
    ),
    arc: (
      <>
        <path d="M3 22 A11 11 0 0 1 25 22" stroke="currentColor" strokeWidth="2.5" fill="none" />
        <circle cx="14" cy="22" r="2.5" fill="currentColor" />
      </>
    ),
    grid: (
      <>
        {[4, 12, 20].map((x) =>
          [4, 12, 20].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="5" height="5" rx="1.4" fill="currentColor" />),
        )}
      </>
    ),
  };

  return (
    <div className="mk-partner">
      <svg viewBox="0 0 28 28" width="24" height="24" aria-hidden="true">
        {glyphs[glyph]}
      </svg>
      <span>{name}</span>
    </div>
  );
}

/** Reviewer portrait: a deterministic gradient disc carrying initials. */
export function Portrait({
  initials,
  hue,
  className = "",
}: {
  initials: string;
  hue: number;
  className?: string;
}) {
  const id = `portrait-${hue}`;
  return (
    <svg className={className} viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={`hsl(${hue} 82% 62%)`} />
          <stop offset="100%" stopColor={`hsl(${(hue + 48) % 360} 76% 44%)`} />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="48" fill={`url(#${id})`} />
      <text
        x="48"
        y="58"
        textAnchor="middle"
        fontFamily="'Instrument Sans', system-ui, sans-serif"
        fontSize="34"
        fontWeight="700"
        fill="#FFFFFF"
      >
        {initials}
      </text>
    </svg>
  );
}

/** The brand mark. */
export function Logo({ className = "" }: ArtProps) {
  return (
    <svg className={className} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="logo-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="55%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="11" fill="url(#logo-face)" />
      <path
        d="M11 22.5 C11 15.5 16 12 21.5 13.8 M21.5 13.8 L17.6 11 M21.5 13.8 L18.4 17.6"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="24.5" cy="24" r="3.2" fill="#FFFFFF" />
    </svg>
  );
}
