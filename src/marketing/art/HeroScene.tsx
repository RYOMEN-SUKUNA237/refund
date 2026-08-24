/**
 * The hero image.
 *
 * There is no photograph here and that is deliberate — a stock photo of people
 * pointing at a laptop says nothing about a refund ledger. This is a built
 * scene: a depth-of-field composition of the product itself, with the far
 * planes blurred, light blooming off the focal card, bokeh, and a grain pass
 * over the whole frame. It reads as a photograph of the service because it has
 * the things a photograph has — focus falloff, bloom, vignette, grain — and it
 * costs a few KB instead of half a megabyte.
 *
 * Everything is one SVG so the hero's scroll zoom can scale it without any of
 * it going soft.
 */

const FLOOR_LINES = Array.from({ length: 25 }, (_, i) => -800 + i * 133);
const FLOOR_RUNGS = [500, 522, 552, 592, 646, 716, 806, 918];
const BOKEH = [
  { cx: 210, cy: 190, r: 54, o: 0.16, c: "#818CF8" },
  { cx: 1400, cy: 150, r: 78, o: 0.13, c: "#22D3EE" },
  { cx: 1250, cy: 640, r: 44, o: 0.16, c: "#A78BFA" },
  { cx: 380, cy: 700, r: 62, o: 0.1, c: "#34D399" },
  { cx: 880, cy: 120, r: 34, o: 0.14, c: "#F472B6" },
  { cx: 120, cy: 470, r: 30, o: 0.12, c: "#22D3EE" },
  { cx: 1520, cy: 420, r: 40, o: 0.1, c: "#818CF8" },
] as const;

export function HeroScene({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#05070F" />
          <stop offset="0.42" stopColor="#0A1030" />
          <stop offset="1" stopColor="#141B4E" />
        </linearGradient>

        <radialGradient id="hs-bloom-a" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#6366F1" stopOpacity="0.75" />
          <stop offset="1" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hs-bloom-b" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#22D3EE" stopOpacity="0.55" />
          <stop offset="1" stopColor="#22D3EE" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hs-bloom-c" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#A855F7" stopOpacity="0.5" />
          <stop offset="1" stopColor="#A855F7" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="hs-glass" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.13" />
          <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.05" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="hs-panel" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#1C2C63" />
          <stop offset="1" stopColor="#111B45" />
        </linearGradient>
        <linearGradient id="hs-accent" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id="hs-streak" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#22D3EE" stopOpacity="0" />
          <stop offset="0.5" stopColor="#22D3EE" stopOpacity="0.5" />
          <stop offset="1" stopColor="#22D3EE" stopOpacity="0" />
        </linearGradient>
        {/* Soft haze over the vanishing point — transparent at both ends so it
            never leaves a hard edge across the frame. */}
        <linearGradient id="hs-floorfade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070F" stopOpacity="0" />
          <stop offset="0.3" stopColor="#05070F" stopOpacity="0.9" />
          <stop offset="1" stopColor="#05070F" stopOpacity="0" />
        </linearGradient>

        {/* Depth of field: the further back a plane sits, the softer it is. */}
        <filter id="hs-far" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <filter id="hs-mid" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="hs-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <filter id="hs-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7" />
          <feColorMatrix type="saturate" values="0" />
        </filter>

        <radialGradient id="hs-vignette" cx="0.5" cy="0.46" r="0.72">
          <stop offset="0.45" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.58" />
        </radialGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#hs-sky)" />

      {/* Light sources */}
      <ellipse cx="1080" cy="300" rx="620" ry="440" fill="url(#hs-bloom-a)" />
      <ellipse cx="330" cy="620" rx="480" ry="360" fill="url(#hs-bloom-b)" />
      <ellipse cx="1420" cy="760" rx="420" ry="300" fill="url(#hs-bloom-c)" />

      {/* The floor: a perspective grid converging on the horizon. */}
      <g opacity="0.5">
        {FLOOR_LINES.map((x) => (
          <line key={x} x1={800} y1={470} x2={x} y2={900} stroke="#6E86FF" strokeOpacity="0.16" strokeWidth="1" />
        ))}
        {FLOOR_RUNGS.map((y, i) => (
          <line
            key={y}
            x1="-200"
            y1={y}
            x2="1800"
            y2={y}
            stroke="#6E86FF"
            strokeOpacity={0.05 + i * 0.018}
            strokeWidth="1"
          />
        ))}
      </g>
      <rect x="0" y="360" width="1600" height="360" fill="url(#hs-floorfade)" />

      {/* Far plane — out of focus */}
      <g filter="url(#hs-far)" opacity="0.9">
        <g transform="translate(120 210) skewY(6)">
          <rect width="330" height="200" rx="18" fill="url(#hs-panel)" />
          <rect x="20" y="22" width="140" height="12" rx="6" fill="#7C8BC4" opacity="0.5" />
          <rect x="20" y="52" width="290" height="46" rx="10" fill="#FFFFFF" opacity="0.06" />
          <rect x="20" y="112" width="290" height="26" rx="8" fill="#FFFFFF" opacity="0.05" />
          <rect x="20" y="150" width="200" height="26" rx="8" fill="#FFFFFF" opacity="0.04" />
        </g>
        <g transform="translate(1180 170) skewY(-6)">
          <rect width="300" height="230" rx="18" fill="url(#hs-panel)" />
          <rect x="20" y="24" width="120" height="12" rx="6" fill="#7C8BC4" opacity="0.5" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={22 + i * 45}
              y={190 - (28 + ((i * 37) % 96))}
              width="30"
              height={28 + ((i * 37) % 96)}
              rx="6"
              fill={i === 4 ? "#4F46E5" : "#FFFFFF"}
              opacity={i === 4 ? 0.85 : 0.09}
            />
          ))}
        </g>
        <g transform="translate(660 120)">
          <rect width="260" height="150" rx="16" fill="url(#hs-panel)" opacity="0.8" />
          <circle cx="130" cy="76" r="46" fill="none" stroke="#22D3EE" strokeOpacity="0.5" strokeWidth="12" />
        </g>
      </g>

      {/* Mid plane — nearly sharp */}
      <g filter="url(#hs-mid)">
        <g transform="translate(148 470) rotate(-4)">
          <rect width="360" height="216" rx="22" fill="url(#hs-panel)" stroke="url(#hs-glass)" strokeWidth="1.5" />
          <rect x="24" y="26" width="112" height="11" rx="5.5" fill="#8FA0DA" opacity="0.55" />
          <text x="24" y="86" fill="#EEF2FF" fontFamily="'Instrument Sans', system-ui" fontSize="38" fontWeight="700">
            $6,147.94
          </text>
          <rect x="24" y="106" width="150" height="9" rx="4.5" fill="#8FA0DA" opacity="0.35" />
          <g>
            {[42, 68, 50, 86, 62, 104, 78].map((h, i) => (
              <rect
                key={i}
                x={24 + i * 47}
                y={188 - h}
                width="30"
                height={h}
                rx="6"
                fill={i === 5 ? "url(#hs-accent)" : "#FFFFFF"}
                opacity={i === 5 ? 1 : 0.12}
              />
            ))}
          </g>
        </g>

        <g transform="translate(1128 496) rotate(5)">
          <rect width="340" height="180" rx="22" fill="url(#hs-panel)" stroke="url(#hs-glass)" strokeWidth="1.5" />
          <circle cx="46" cy="46" r="18" fill="#34D399" opacity="0.22" />
          <path d="M38 46 l6 7 12 -14" stroke="#34D399" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="78" y="34" width="150" height="12" rx="6" fill="#EEF2FF" opacity="0.75" />
          <rect x="78" y="56" width="104" height="10" rx="5" fill="#8FA0DA" opacity="0.4" />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(24 ${92 + i * 30})`}>
              <rect width="292" height="22" rx="7" fill="#FFFFFF" opacity={i === 2 ? 0.1 : 0.05} />
              <rect x="12" y="7" width="86" height="8" rx="4" fill="#8FA0DA" opacity="0.5" />
              <rect x="212" y="7" width="66" height="8" rx="4" fill="#EEF2FF" opacity="0.55" />
            </g>
          ))}
        </g>
      </g>

      {/* Focal plane — sharp, lit, and the only place with real contrast. */}
      <g transform="translate(556 318)">
        <ellipse cx="246" cy="150" rx="330" ry="210" fill="url(#hs-bloom-a)" opacity="0.55" filter="url(#hs-soft)" />
        <rect width="492" height="302" rx="26" fill="#0D1533" stroke="url(#hs-glass)" strokeWidth="2" />
        <rect x="1" y="1" width="490" height="60" rx="25" fill="#FFFFFF" opacity="0.04" />
        <circle cx="32" cy="31" r="5" fill="#F87171" opacity="0.8" />
        <circle cx="50" cy="31" r="5" fill="#FBBF24" opacity="0.8" />
        <circle cx="68" cy="31" r="5" fill="#34D399" opacity="0.8" />
        <rect x="94" y="24" width="132" height="13" rx="6.5" fill="#8FA0DA" opacity="0.45" />

        <g transform="translate(26 82)">
          <rect width="200" height="86" rx="16" fill="url(#hs-accent)" />
          <rect x="18" y="18" width="88" height="10" rx="5" fill="#FFFFFF" opacity="0.7" />
          <rect x="18" y="40" width="122" height="22" rx="7" fill="#FFFFFF" opacity="0.9" />
        </g>

        <g transform="translate(246 82)">
          <rect width="220" height="86" rx="16" fill="#FFFFFF" opacity="0.06" />
          <rect x="18" y="18" width="76" height="10" rx="5" fill="#8FA0DA" opacity="0.55" />
          <rect x="18" y="40" width="104" height="22" rx="7" fill="#EEF2FF" opacity="0.5" />
        </g>

        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(26 ${190 + i * 36})`}>
            <rect width="440" height="28" rx="9" fill="#FFFFFF" opacity={i === 0 ? 0.09 : 0.045} />
            <rect x="14" y="10" width="58" height="9" rx="4.5" fill="#8FA0DA" opacity="0.65" />
            <rect x="96" y="10" width="118" height="9" rx="4.5" fill="#8FA0DA" opacity="0.32" />
            <rect x="286" y="10" width="60" height="9" rx="4.5" fill="#EEF2FF" opacity="0.6" />
            <rect
              x="366"
              y="6"
              width="60"
              height="17"
              rx="8.5"
              fill={i === 0 ? "#38BDF8" : i === 1 ? "#FBBF24" : "#34D399"}
              opacity="0.28"
            />
          </g>
        ))}
      </g>

      {/* Light streaks and bokeh sit in front of everything. */}
      <rect x="180" y="266" width="1240" height="2" fill="url(#hs-streak)" opacity="0.5" />
      <rect x="80" y="742" width="1000" height="2" fill="url(#hs-streak)" opacity="0.3" />
      <g filter="url(#hs-soft)">
        {BOKEH.map((b) => (
          <circle key={`${b.cx}-${b.cy}`} cx={b.cx} cy={b.cy} r={b.r} fill={b.c} opacity={b.o} />
        ))}
      </g>

      <rect width="1600" height="900" fill="url(#hs-vignette)" />
      <rect width="1600" height="900" filter="url(#hs-grain)" opacity="0.055" style={{ mixBlendMode: "overlay" }} />
    </svg>
  );
}

export default HeroScene;
