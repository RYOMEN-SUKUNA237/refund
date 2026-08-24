import { useEffect, useRef, useState } from "react";
import {
  arc,
  clamp,
  easeInOutCubic,
  easeOutCubic,
  mapRange,
  prefersReducedMotion,
  usePinProgress,
} from "../lib/motion";

/**
 * The scroll-driven scene.
 *
 * Rather than shipping a video and scrubbing it — megabytes of asset, a decode
 * stall on first paint, and a still frame for anyone on reduced motion — the
 * frames are *drawn* each tick from the scroll position. Same effect, a few KB,
 * and it stays sharp on any display.
 *
 * There is a camera in here. Each stage pushes in on the station it is talking
 * about and pulls back out before handing over to the next, with focus
 * brackets snapping onto whatever the copy is describing — the card while the
 * request is moving, the ledger once it settles. Nothing calls setState per
 * frame except the stage index, which changes four times in total.
 */

interface Stage {
  readonly n: string;
  readonly title: string;
  readonly body: string;
  readonly accent: string;
  readonly tag: string;
}

const STAGES: readonly Stage[] = [
  {
    n: "01",
    title: "The request arrives",
    body: "A customer asks for money back. Meridian pulls the original charge, the order, and every prior refund on that customer into one view before anyone touches it.",
    accent: "#FBBF24",
    tag: "INTAKE",
  },
  {
    n: "02",
    title: "Your team reviews",
    body: "Reviewers see what remains refundable on the charge, not a blank amount box. Approvals need a reason code, and every hand-off is appended to an immutable trail.",
    accent: "#38BDF8",
    tag: "REVIEW",
  },
  {
    n: "03",
    title: "The refund is written",
    body: "Approving writes a refund transaction against the charge. There is no endpoint anywhere in Meridian that sets a balance — the only way money moves is a record.",
    accent: "#818CF8",
    tag: "WRITE",
  },
  {
    n: "04",
    title: "Totals recompute",
    body: "Gross, refunded, net and refund rate are summed from settled records on every read. Your dashboard cannot drift from your ledger, because it is your ledger.",
    accent: "#34D399",
    tag: "DERIVE",
  },
];

const AMOUNT = 22500; // minor units — the request the scene follows

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Corner brackets — the "this is the bit we are talking about" marker. */
function brackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  arm: number,
  colour: string,
  alpha: number,
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  const corners: readonly (readonly [number, number, number, number])[] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * arm, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * arm);
    ctx.stroke();
  }
  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, p: number) {
  ctx.clearRect(0, 0, w, h);

  const stage = clamp(p * STAGES.length, 0, STAGES.length - 0.0001);
  const index = Math.floor(stage);
  const local = stage - index;
  const active = STAGES[index];

  // ── Backdrop, drawn outside the camera so it always fills the frame ──────
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0a1024");
  bg.addColorStop(1, "#0d1730");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(
    w * (0.28 + p * 0.34),
    h * 0.4,
    10,
    w * (0.28 + p * 0.34),
    h * 0.4,
    Math.max(w, h) * 0.55,
  );
  glow.addColorStop(0, `${active.accent}38`);
  glow.addColorStop(1, "#0a102400");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Every offset below is multiplied by one scale factor. On a phone the canvas
  // is barely 280px tall, and at full size the record card sat above the top
  // edge while the caption ran off both sides.
  const s = clamp(Math.min(w / 620, h / 440), 0.6, 1);
  const railY = h * 0.42;
  const padX = Math.min(96, w * 0.13);
  const railW = w - padX * 2;
  const stationX = (i: number) => padX + (railW * i) / (STAGES.length - 1);
  const travelled = easeInOutCubic(clamp(p)) * railW;
  const tokenX = padX + travelled;

  // ── The camera ──────────────────────────────────────────────────────────
  // Push in on the station the copy is describing, hold, pull back out. The
  // pan is damped so the ledger never leaves the frame at the far stations.
  const push = arc(local);
  const cam = 1 + 0.11 * push;
  // Aim at the subject, not the station: the last stage is about the ledger,
  // which is centred, so panning out to station 04 would crop its labels.
  const onLedger = index === 3;
  const focusX = onLedger ? w / 2 : stationX(index);
  const panX = (focusX - w / 2) * 0.26 * push;
  const panY = (onLedger ? h * 0.07 : -h * 0.03) * push;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(cam, cam);
  ctx.translate(-(w / 2 + panX), -(h / 2 + panY));

  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  const cell = 44;
  for (let x = (p * 40) % cell - cell; x < w + cell; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, -cell);
    ctx.lineTo(x, h + cell);
    ctx.stroke();
  }
  for (let y = -cell; y < h + cell; y += cell) {
    ctx.beginPath();
    ctx.moveTo(-cell, y);
    ctx.lineTo(w + cell, y);
    ctx.stroke();
  }

  // ── The rail and its four stations ──────────────────────────────────────
  ctx.strokeStyle = "rgba(255,255,255,0.13)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, railY);
  ctx.lineTo(padX + railW, railY);
  ctx.stroke();

  const railGrad = ctx.createLinearGradient(padX, 0, padX + railW, 0);
  railGrad.addColorStop(0, "#FBBF24");
  railGrad.addColorStop(0.34, "#38BDF8");
  railGrad.addColorStop(0.67, "#818CF8");
  railGrad.addColorStop(1, "#34D399");
  ctx.strokeStyle = railGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX, railY);
  ctx.lineTo(tokenX, railY);
  ctx.stroke();

  // Value in transit: sparks running up the lit part of the rail toward the
  // head, brightest just behind it.
  const SPARKS = 16;
  for (let i = 0; i < SPARKS; i++) {
    const t = (p * 2.4 + i / SPARKS) % 1;
    const x = padX + t * railW;
    if (x > tokenX) continue;
    const near = clamp(1 - (tokenX - x) / (railW * 0.34));
    if (near <= 0.02) continue;
    ctx.beginPath();
    ctx.arc(x, railY, (1.4 + near * 2.2) * s, 0, Math.PI * 2);
    ctx.fillStyle = `${active.accent}${Math.round(near * 200)
      .toString(16)
      .padStart(2, "0")}`;
    ctx.fill();
  }

  STAGES.forEach((stop, i) => {
    const x = stationX(i);
    const reached = stage >= i;
    const isActive = index === i;

    // A ring that expands out of the station the moment the stage engages.
    if (isActive && local < 0.28) {
      const r = local / 0.28;
      ctx.beginPath();
      ctx.arc(x, railY, (10 + r * 74) * s, 0, Math.PI * 2);
      ctx.strokeStyle = stop.accent;
      ctx.globalAlpha = (1 - r) * 0.5;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (isActive) {
      const pulse = (16 + Math.sin(local * Math.PI) * 12) * s;
      ctx.beginPath();
      ctx.arc(x, railY, pulse, 0, Math.PI * 2);
      ctx.fillStyle = `${stop.accent}22`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, railY, (isActive ? 9 + push * 2.5 : 9) * s, 0, Math.PI * 2);
    ctx.fillStyle = reached ? stop.accent : "#16233D";
    ctx.fill();
    ctx.strokeStyle = reached ? stop.accent : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 2 * s;
    ctx.stroke();

    if (reached && !isActive) {
      ctx.strokeStyle = "#0a1024";
      ctx.lineWidth = 2.4 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 3.6 * s, railY);
      ctx.lineTo(x - 1 * s, railY + 2.6 * s);
      ctx.lineTo(x + 4 * s, railY - 3 * s);
      ctx.stroke();
    }

    ctx.font = `600 ${Math.max(9, 11 * s)}px 'Inter', system-ui, sans-serif`;
    ctx.fillStyle = reached ? "rgba(238,242,255,0.9)" : "rgba(147,163,196,0.65)";
    ctx.textAlign = "center";
    ctx.fillText(stop.n, x, railY + 32 * s);
  });

  // ── The travelling record ───────────────────────────────────────────────
  const lift = Math.sin(clamp(local) * Math.PI) * 16 * s;
  const cardW = Math.max(126, Math.min(184, w * 0.3));
  const cardH = 78 * s;
  // Leave room for the camera: at full push the frame crops ~5% off each side,
  // and without this margin the card slides out through the right edge.
  const safe = 10 + 52 * push;
  const cardX = clamp(tokenX - cardW / 2, safe, w - cardW - safe);
  const cardY = railY - 46 * s - cardH - lift;

  ctx.save();
  ctx.shadowColor = "rgba(2,6,23,0.55)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, cardX, cardY, cardW, cardH, 14 * s);
  ctx.fillStyle = "#111C33";
  ctx.fill();
  ctx.restore();

  roundRect(ctx, cardX, cardY, cardW, cardH, 14 * s);
  ctx.strokeStyle = `${active.accent}88`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.font = `600 ${Math.max(9, 11 * s)}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.fillStyle = "rgba(147,163,196,0.95)";
  ctx.fillText("rr_014", cardX + 12 * s, cardY + 24 * s);

  ctx.font = `700 ${Math.max(15, 20 * s)}px 'Instrument Sans', system-ui, sans-serif`;
  ctx.fillStyle = "#EEF2FF";
  ctx.fillText(`$${(AMOUNT / 100).toFixed(2)}`, cardX + 12 * s, cardY + 50 * s);

  // The status pill only fits beside the id on a roomy canvas; below that the
  // word under the amount already carries the state.
  if (cardW > 150) {
    const pillW = 62 * s;
    roundRect(ctx, cardX + cardW - pillW - 12 * s, cardY + 12 * s, pillW, 18 * s, 9 * s);
    ctx.fillStyle = `${active.accent}2e`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cardX + cardW - pillW - 2 * s, cardY + 21 * s, 3 * s, 0, Math.PI * 2);
    ctx.fillStyle = active.accent;
    ctx.fill();
  }

  ctx.font = `500 ${Math.max(9, 10 * s)}px 'Inter', system-ui, sans-serif`;
  ctx.fillStyle = "rgba(147,163,196,0.9)";
  ctx.fillText(
    ["Requested", "In review", "Processing", "Settled"][index],
    cardX + 12 * s,
    cardY + 68 * s,
  );

  // ── The ledger building underneath ──────────────────────────────────────
  const ledgerY = railY + 80 * s;
  const ledgerW = Math.min(w - 28, 520);
  const ledgerX = (w - ledgerW) / 2;
  const rowH = 26 * s;
  const rowGap = 8 * s;

  ctx.font = `600 ${Math.max(9, 10 * s)}px 'Inter', system-ui, sans-serif`;
  ctx.fillStyle = "rgba(147,163,196,0.75)";
  ctx.textAlign = "left";
  ctx.fillText("DERIVED FROM SETTLED RECORDS", ledgerX, ledgerY - 10 * s);

  const rows = [
    { label: "Gross sales", value: 755044, from: 0.02 },
    { label: "Refunded", value: 140250, from: 0.5 },
    { label: "Net revenue", value: 614794, from: 0.72 },
  ];

  rows.forEach((row, i) => {
    const appear = mapRange(p, row.from, row.from + 0.16, 0, 1);
    if (appear <= 0) return;
    const y = ledgerY + i * (rowH + rowGap);

    ctx.globalAlpha = appear;
    roundRect(ctx, ledgerX, y, ledgerW, rowH, 8 * s);
    ctx.fillStyle = i === 2 ? "rgba(129,140,248,0.14)" : "rgba(255,255,255,0.045)";
    ctx.fill();

    // A row that is still resolving gets a sheen running across it, so the eye
    // knows which number is currently moving.
    const settling = i === 0 ? 1 : mapRange(p, row.from, 0.99, 0, 1);
    if (settling > 0 && settling < 1) {
      const sweep = ((p * 3) % 1) * (ledgerW + 120) - 60;
      const sheen = ctx.createLinearGradient(ledgerX + sweep - 60, 0, ledgerX + sweep + 60, 0);
      sheen.addColorStop(0, `${STAGES[index].accent}00`);
      sheen.addColorStop(0.5, `${STAGES[index].accent}2a`);
      sheen.addColorStop(1, `${STAGES[index].accent}00`);
      ctx.save();
      roundRect(ctx, ledgerX, y, ledgerW, rowH, 8 * s);
      ctx.clip();
      ctx.fillStyle = sheen;
      ctx.fillRect(ledgerX, y, ledgerW, rowH);
      ctx.restore();
    }

    ctx.font = `500 ${Math.max(10, 12 * s)}px 'Inter', system-ui, sans-serif`;
    ctx.fillStyle = "rgba(200,213,240,0.92)";
    ctx.textAlign = "left";
    ctx.fillText(row.label, ledgerX + 12 * s, y + rowH * 0.66);

    // The refunded and net figures resolve as the refund settles.
    const shown = i === 1 ? row.value * settling : i === 2 ? 755044 - 140250 * settling : row.value;
    ctx.font = `600 ${Math.max(10, 12 * s)}px 'JetBrains Mono', ui-monospace, monospace`;
    ctx.fillStyle = i === 2 ? "#C7D2FE" : "#EEF2FF";
    ctx.textAlign = "right";
    ctx.fillText(`$${(shown / 100).toFixed(2)}`, ledgerX + ledgerW - 12 * s, y + rowH * 0.66);
    ctx.globalAlpha = 1;
  });

  // ── Focus brackets on whatever the copy is describing ───────────────────
  const bx = onLedger ? ledgerX - 10 * s : cardX - 9 * s;
  const by = onLedger ? ledgerY - 10 * s : cardY - 9 * s;
  const bw = onLedger ? ledgerW + 20 * s : cardW + 18 * s;
  const bh = onLedger ? 3 * (rowH + rowGap) + 12 * s : cardH + 18 * s;
  const snap = easeOutCubic(clamp(local / 0.18));
  const bracketAlpha = snap * (1 - clamp(mapRange(local, 0.82, 1, 0, 1))) * 0.9;
  brackets(ctx, bx, by, bw, bh, (10 + (1 - snap) * 26) * s, active.accent, bracketAlpha);

  // Right-aligned: the ledger's own caption is left-aligned in the same band.
  ctx.font = `700 ${Math.max(8, 9 * s)}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.fillStyle = active.accent;
  ctx.globalAlpha = bracketAlpha;
  ctx.textAlign = "right";
  ctx.fillText(active.tag, bx + bw, by - 7 * s);
  ctx.globalAlpha = 1;

  // Footer line — the point the whole scene is making. Inside the camera, so
  // it keeps its distance from the ledger while the view pushes in. The long
  // form does not fit a phone-width canvas, so a narrow canvas gets the short.
  ctx.textAlign = "center";
  ctx.font = `500 ${Math.max(9, 11 * s)}px 'Inter', system-ui, sans-serif`;
  ctx.fillStyle = "rgba(147,163,196,0.6)";
  ctx.fillText(
    w < 560
      ? "Nothing above is stored — every figure is summed on read."
      : "No figure above is stored. Each one is summed from settled records on read.",
    w / 2,
    ledgerY + 3 * (rowH + rowGap) + 22 * s,
  );

  ctx.restore();
}

export default function FrameScroll() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const framesRef = useRef<HTMLDivElement | null>(null);
  const progress = useRef(0);
  /** Set by the resize effect; the scroll callback paints through it. */
  const paint = useRef<((p: number) => void) | null>(null);
  const [stage, setStage] = useState(0);

  const pinRef = usePinProgress<HTMLElement>((p) => {
    const moved = Math.abs(p - progress.current) > 0.0002;
    progress.current = p;
    const next = Math.min(STAGES.length - 1, Math.floor(p * STAGES.length));
    setStage((prev) => (prev === next ? prev : next));

    // Repaint on movement only. A standing 60fps canvas loop kept the whole
    // page busy even when this section was nowhere near the viewport, which
    // is what made scrolling elsewhere stutter.
    if (moved) paint.current?.(p);

    // The copy breathes with the camera: it pushes in on the same beat as the
    // canvas rather than sitting still beside a moving picture.
    const local = p * STAGES.length - next;
    if (framesRef.current) {
      framesRef.current.style.transform = `scale(${(1 + arc(local) * 0.022).toFixed(4)})`;
    }
    if (glowRef.current) {
      glowRef.current.style.opacity = String(0.35 + arc(local) * 0.5);
    }
  });

  // Sizing. The painting itself is driven by the scroll callback above, which
  // already runs inside the site's single shared rAF loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    const reduced = prefersReducedMotion();

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Reduced motion gets the finished state once and never moves again.
      drawScene(ctx, width, height, reduced ? 1 : progress.current);
    };

    paint.current = reduced
      ? null
      : (p: number) => {
          if (width === 0) return;
          drawScene(ctx, width, height, p);
        };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    return () => {
      paint.current = null;
      ro.disconnect();
    };
  }, []);

  const active = STAGES[stage];

  return (
    <section id="flow" ref={pinRef} data-nav="night" className="mk-night relative" style={{ height: "240vh" }}>
      <div className="mk-pin">
        <div className="mx-auto grid w-full max-w-[var(--mk-shell)] gap-6 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-14">
          <div>
            <p className="mk-eyebrow text-[color:var(--mk-cyan)]">The lifecycle</p>
            <h2 className="mk-display mt-3 text-[clamp(1.65rem,4.6vw,3.2rem)]">
              Four states. One
              <br />
              source of truth.
            </h2>

            <div
              ref={framesRef}
              className="relative mt-5 min-h-[168px] origin-left will-change-transform sm:mt-8 sm:min-h-[190px]"
            >
              {STAGES.map((s, i) => {
                const shown = i === stage;
                return (
                  <div
                    key={s.n}
                    className="absolute inset-0 transition-all duration-[560ms]"
                    style={{
                      opacity: shown ? 1 : 0,
                      filter: shown ? "blur(0px)" : "blur(6px)",
                      transform: shown
                        ? "translateY(0) scale(1)"
                        : i < stage
                          ? "translateY(-26px) scale(0.96)"
                          : "translateY(26px) scale(0.96)",
                      pointerEvents: shown ? "auto" : "none",
                    }}
                    aria-hidden={!shown}
                  >
                    <div className="flex items-baseline gap-3">
                      <span
                        className="mk-display text-[38px] leading-none transition-[text-shadow] duration-500"
                        style={{ color: s.accent, textShadow: shown ? `0 0 34px ${s.accent}66` : "none" }}
                      >
                        {s.n}
                      </span>
                      <h3 className="mk-display text-[19px] sm:text-[21px]">{s.title}</h3>
                    </div>
                    <p className="mt-3 max-w-[46ch] text-[14px] leading-relaxed text-[color:var(--mk-night-muted)] sm:text-[15px]">
                      {s.body}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Progress rail — also the accessible summary of the scene. */}
            <ol className="mt-5 flex gap-2 sm:mt-8" aria-label="Refund lifecycle stages">
              {STAGES.map((s, i) => (
                <li key={s.n} className="flex-1">
                  <div className="h-[3px] overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: i < stage ? "100%" : i === stage ? "62%" : "0%",
                        background: s.accent,
                        boxShadow: i === stage ? `0 0 12px ${s.accent}` : "none",
                      }}
                    />
                  </div>
                  <span className="sr-only">
                    {s.title}
                    {i === stage ? " (current)" : ""}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="relative">
            <div
              ref={glowRef}
              className="absolute -inset-4 -z-10 rounded-[32px] blur-3xl transition-colors duration-700"
              style={{
                opacity: 0.5,
                background: `radial-gradient(55% 55% at 50% 45%, ${active.accent}66, transparent 70%)`,
              }}
            />
            <canvas
              ref={canvasRef}
              className="h-[34vh] max-h-[520px] w-full rounded-[24px] border border-white/10 sm:h-[44vh] lg:h-[54vh]"
              role="img"
              aria-label={`Illustration of stage ${active.n}: ${active.title}`}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
