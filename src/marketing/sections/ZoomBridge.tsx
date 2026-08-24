import { useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { clamp, easeInOutCubic, mapRange, usePinProgress } from "../lib/motion";

/**
 * The character zoom.
 *
 * The dark overlay carries a word punched out of it as a mask, so the light
 * section behind already shows through the letterforms. Scrolling does two
 * things at once: the word scales up about one chosen character, and a radial
 * hole opens in the overlay from that same point — the page turns over by
 * travelling *through* a character rather than cutting to the next screen.
 *
 * The hole is a CSS radial mask on the overlay element rather than another
 * shape inside the SVG mask. Compositing a second hole into a mask that is
 * itself being scaled dozens of times over proved unreliable in Chrome;
 * `mask-image` on the element is one property and behaves.
 *
 * Both effects aim at the same point: the word is shifted so the aperture
 * character's counter sits at the centre of the viewBox, which is where the
 * hole opens. The component takes the word and reveal copy as props so the
 * site can use the move more than once without duplicating any of this.
 */

export interface ZoomBridgeChip {
  readonly icon: LucideIcon;
  readonly label: string;
}

export interface ZoomBridgeProps {
  /** The word punched out of the overlay. Uppercase reads best. */
  readonly word: string;
  /** Which character the camera travels through — pick one with a counter. */
  readonly apertureIndex: number;
  readonly eyebrow: string;
  readonly title: string;
  /** Trailing part of the title, rendered in the gradient. */
  readonly titleAccent: string;
  readonly body: string;
  readonly chips: readonly ZoomBridgeChip[];
  /** Section height. Longer = a slower, more deliberate push. */
  readonly height?: string;
  readonly hint?: string;
}

const VIEW_W = 1200;
const VIEW_H = 700;
const BASE_X = 600;
const BASE_Y = 382;

export default function ZoomBridge({
  word,
  apertureIndex,
  eyebrow,
  title,
  titleAccent,
  body,
  chips,
  height = "170vh",
  hint = "Keep scrolling",
}: ZoomBridgeProps) {
  const wordRef = useRef<SVGGElement | null>(null);
  const apertureRef = useRef<SVGTSpanElement | null>(null);
  const textRef = useRef<SVGTextElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const revealRef = useRef<HTMLDivElement | null>(null);
  const capRef = useRef<HTMLDivElement | null>(null);
  const maskId = `mk-zoom-${word.toLowerCase()}`;

  /**
   * Move the glyph to the origin rather than the origin to the glyph: a plain
   * attribute shift works everywhere, whereas `transform-origin` on an SVG
   * child has to override a UA rule that pins it to `0 0`.
   */
  useEffect(() => {
    const aperture = apertureRef.current;
    const text = textRef.current;
    const w = wordRef.current;
    if (!aperture || !text || !w) return;

    const place = () => {
      try {
        const box = aperture.getBBox();
        if (box.width === 0) return;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        text.setAttribute("x", String(BASE_X + (VIEW_W / 2 - cx)));
        text.setAttribute("y", String(BASE_Y + (VIEW_H / 2 - cy)));
      } catch {
        // getBBox throws before first render; the word stays centred, which
        // still zooms — just through a stem instead of the counter.
      }
    };

    place();
    if (document.fonts?.ready) document.fonts.ready.then(place).catch(() => {});
    // Backstop for a webfont that swaps in after `ready` has resolved.
    const later = window.setTimeout(place, 700);
    return () => window.clearTimeout(later);
  }, [word, apertureIndex]);

  const pinRef = usePinProgress<HTMLElement>((p) => {
    const zoom = easeInOutCubic(clamp(mapRange(p, 0.06, 0.72, 0, 1)));

    if (wordRef.current) {
      wordRef.current.style.transform = `scale(${(1 + zoom * 24).toFixed(3)})`;
    }

    if (overlayRef.current) {
      const el = overlayRef.current;
      const reach = Math.hypot(el.clientWidth, el.clientHeight) / 2;
      const radius = zoom * reach * 1.08;
      const hole = `radial-gradient(circle at 50% 50%, transparent ${radius.toFixed(
        1,
      )}px, #000 ${(radius + 1).toFixed(1)}px)`;
      el.style.maskImage = hole;
      el.style.webkitMaskImage = hole;
      el.style.opacity = String(1 - clamp(mapRange(p, 0.76, 0.9, 0, 1)));
    }

    if (pinRef.current) {
      // Hand the nav its colour: once the hole clears the corners the strip
      // behind the header is light, so the bar has to switch with it.
      pinRef.current.dataset.nav = zoom > 0.9 ? "day" : "night";
    }

    if (revealRef.current) {
      const settle = clamp(mapRange(p, 0.1, 0.6, 0, 1));
      revealRef.current.style.transform = `scale(${(1.14 - settle * 0.14).toFixed(4)})`;
      revealRef.current.style.opacity = String(0.55 + settle * 0.45);
    }

    if (capRef.current) {
      capRef.current.style.opacity = String(1 - clamp(mapRange(p, 0.02, 0.2, 0, 1)));
    }
  });

  const before = word.slice(0, apertureIndex);
  const aperture = word.slice(apertureIndex, apertureIndex + 1);
  const after = word.slice(apertureIndex + 1);

  return (
    <section ref={pinRef} data-nav="night" className="relative" style={{ height }}>
      <div className="mk-pin bg-[color:var(--mk-paper)]">
        {/* The layer being revealed. */}
        <div
          ref={revealRef}
          className="absolute inset-0 flex items-center will-change-transform"
          style={{
            background:
              "radial-gradient(120% 90% at 50% 0%, #eef2ff 0%, #ffffff 46%, #f6f8fd 100%)",
          }}
        >
          <div className="mx-auto w-full max-w-[var(--mk-shell)] px-5 text-center sm:px-8">
            <p className="mk-eyebrow text-[color:var(--mk-muted)]">{eyebrow}</p>
            <h2 className="mk-display mx-auto mt-4 max-w-[16ch] text-[clamp(2.1rem,5.4vw,3.6rem)]">
              {title}
              <span className="mk-gradient-text"> {titleAccent}</span>
            </h2>
            <p className="mx-auto mt-5 max-w-[58ch] text-[16px] leading-relaxed text-[color:var(--mk-ink-soft)]">
              {body}
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              {chips.map((c) => (
                <span
                  key={c.label}
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--mk-line)] bg-white px-4 py-2 text-[13px] font-medium"
                >
                  <c.icon size={15} className="text-[color:var(--mk-indigo)]" aria-hidden="true" />
                  {c.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* The dark overlay: word cut out of it, and a hole opening through it. */}
        <div ref={overlayRef} className="pointer-events-none absolute inset-0">
          <svg
            className="h-full w-full"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <mask
                id={maskId}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width={VIEW_W}
                height={VIEW_H}
              >
                <rect width={VIEW_W} height={VIEW_H} fill="#fff" />
                <g
                  ref={wordRef}
                  style={{
                    willChange: "transform",
                    transformBox: "view-box",
                    transformOrigin: `${VIEW_W / 2}px ${VIEW_H / 2}px`,
                  }}
                >
                  <text
                    ref={textRef}
                    x={BASE_X}
                    y={BASE_Y}
                    textAnchor="middle"
                    fill="#000"
                    fontFamily="'Instrument Sans', system-ui, sans-serif"
                    fontWeight="800"
                    fontSize="150"
                    letterSpacing="-4"
                  >
                    {before}
                    <tspan ref={apertureRef}>{aperture}</tspan>
                    {after}
                  </text>
                </g>
              </mask>
            </defs>
            <rect width={VIEW_W} height={VIEW_H} fill="var(--mk-night)" mask={`url(#${maskId})`} />
          </svg>

          <div
            ref={capRef}
            className="absolute inset-x-0 bottom-[14%] text-center text-[color:var(--mk-night-muted)]"
          >
            <p className="mk-eyebrow">{hint}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
