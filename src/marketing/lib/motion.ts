import { useEffect, useRef, useState } from "react";

/**
 * Scroll-motion primitives for the marketing site.
 *
 * Everything here shares ONE requestAnimationFrame loop and one scroll read per
 * frame. Components subscribe with a callback that writes straight to the DOM
 * (transforms, CSS variables, canvas) instead of calling setState, so a page
 * full of parallax never triggers a React render while scrolling.
 *
 * Every effect degrades to "no motion, correct layout" under
 * `prefers-reduced-motion`, which is checked live rather than once at import.
 */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export interface ScrollState {
  /** Current scroll offset in px. */
  readonly y: number;
  /** Viewport height in px. */
  readonly vh: number;
  /** Maximum scrollable offset. */
  readonly max: number;
}

type Listener = (state: ScrollState) => void;

const listeners = new Set<Listener>();
let frame = 0;
let state: ScrollState = { y: 0, vh: 0, max: 0 };

function read(): ScrollState {
  const vh = window.innerHeight;
  return {
    y: window.scrollY,
    vh,
    max: Math.max(0, document.documentElement.scrollHeight - vh),
  };
}

let idleFrames = 0;

function loop() {
  const next = read();
  const moved = next.y !== state.y || next.vh !== state.vh || next.max !== state.max;
  state = next;

  // Nothing has moved: do no work. Every effect on the page is scroll-linked,
  // so a standing page can skip the whole listener sweep. The periodic tick
  // catches layout that shifted without a scroll (fonts, images, a reflow).
  idleFrames = moved ? 0 : idleFrames + 1;
  if (moved || idleFrames % 30 === 0) {
    for (const listener of listeners) listener(state);
  }

  frame = listeners.size > 0 ? requestAnimationFrame(loop) : 0;
}

/** Subscribe to the shared loop. Returns an unsubscribe function. */
export function onScroll(listener: Listener): () => void {
  listeners.add(listener);
  if (frame === 0) frame = requestAnimationFrame(loop);
  listener(read());
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Maps v from [inMin, inMax] onto [outMin, outMax], clamped at both ends. */
export function mapRange(
  v: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMax === inMin) return outMin;
  const t = clamp((v - inMin) / (inMax - inMin));
  return outMin + t * (outMax - outMin);
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * A travel curve that pauses on each stop.
 *
 * Feeds a 0..1 progress through `stops` plateaus: the value moves during the
 * first `move` fraction of each segment and then holds. A horizontal track
 * driven by this settles on every panel instead of gliding past them.
 */
export function dwell(p: number, stops: number, move = 0.66): number {
  if (stops < 2) return clamp(p);
  const seg = 1 / (stops - 1);
  const i = Math.min(stops - 2, Math.floor(clamp(p, 0, 0.999999) / seg));
  const local = (clamp(p) - i * seg) / seg;
  return (i + easeInOutCubic(clamp(local / move))) / (stops - 1);
}

/** 1 in the middle of a stage, 0 at both edges — the "push in, pull back" curve. */
export const arc = (t: number) => Math.sin(clamp(t) * Math.PI);

// ── Smooth scrolling ──────────────────────────────────────────────────────────

// There isn't any, deliberately. An inertial wheel hijack was here; every value
// of the easing constant either felt laggy or felt twitchy, and it fought the
// user's own scroll settings. Native scrolling is the right default — the
// scroll-linked effects below all read `window.scrollY` and work the same
// whether the browser, a trackpad, or a keyboard moved it.

/** Eased programmatic scroll used by the nav links. */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 72;
  if (prefersReducedMotion()) {
    window.scrollTo(0, top);
    return;
  }
  const from = window.scrollY;
  const distance = top - from;
  const duration = Math.min(1100, 320 + Math.abs(distance) * 0.35);
  const startedAt = performance.now();

  const step = (now: number) => {
    const t = clamp((now - startedAt) / duration);
    window.scrollTo(0, from + distance * easeInOutCubic(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ── Reveal on enter ───────────────────────────────────────────────────────────

/**
 * Adds `data-shown="true"` the first time an element enters the viewport. The
 * animation itself lives in CSS, so reduced-motion users get the end state with
 * no transition rather than an element that never appears.
 */
export function useReveal<T extends HTMLElement>(threshold = 0.18) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.dataset.shown = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.shown = "true";
            io.unobserve(entry.target);
          }
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);

  return ref;
}

/** Reveals a whole group of children, staggered by their DOM order. */
export function useRevealGroup<T extends HTMLElement>(selector = "[data-reveal]") {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (prefersReducedMotion()) {
      items.forEach((i) => (i.dataset.shown = "true"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          const index = items.indexOf(el);
          el.style.transitionDelay = `${Math.max(0, index % 6) * 90}ms`;
          el.dataset.shown = "true";
          io.unobserve(el);
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -6% 0px" },
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, [selector]);

  return ref;
}

// ── Scroll-linked progress ────────────────────────────────────────────────────

export interface ProgressOptions {
  /** Where 0 sits: 1 = element top at viewport bottom, 0 = at viewport top. */
  readonly from?: number;
  /** Where 1 sits, in the same units. */
  readonly to?: number;
}

/**
 * Calls `onProgress(0..1)` every frame while the element is anywhere near the
 * viewport. The callback is held in a ref so callers can pass an inline arrow
 * without re-subscribing each render.
 */
export function useScrollProgress<T extends HTMLElement>(
  onProgress: (p: number, rect: DOMRect) => void,
  options: ProgressOptions = {},
) {
  const ref = useRef<T | null>(null);
  const cb = useRef(onProgress);
  cb.current = onProgress;

  const { from = 1, to = 0 } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    return onScroll(({ vh }) => {
      const rect = el.getBoundingClientRect();
      // How far the element has travelled through the viewport, expressed in
      // viewport heights: 1 = just below the fold, 0 = pinned to the top.
      const travelled = rect.top / vh;
      const p = mapRange(travelled, from, to, 0, 1);
      cb.current(p, rect);
    });
  }, [from, to]);

  return ref;
}

/**
 * Progress across a tall "pinned" section: 0 when its top hits the top of the
 * viewport, 1 when its bottom reaches the bottom.
 */
export function usePinProgress<T extends HTMLElement>(
  onProgress: (p: number) => void,
) {
  const ref = useRef<T | null>(null);
  const cb = useRef(onProgress);
  cb.current = onProgress;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return onScroll(({ vh }) => {
      const rect = el.getBoundingClientRect();
      const distance = rect.height - vh;
      const p = distance <= 0 ? (rect.top <= 0 ? 1 : 0) : clamp(-rect.top / distance);
      cb.current(p);
    });
  }, []);

  return ref;
}

/**
 * Parallax: translates the element by `speed` × its distance from the viewport
 * centre. Positive speed drifts with the scroll, negative against it.
 */
export function useParallax<T extends HTMLElement>(speed = 0.12, scale = 0) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    return onScroll(({ vh }) => {
      const rect = el.getBoundingClientRect();
      const centre = rect.top + rect.height / 2 - vh / 2;
      const shift = -centre * speed;
      const zoom = scale === 0 ? 1 : 1 + clamp(1 - Math.abs(centre) / vh) * scale;
      el.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(${zoom.toFixed(4)})`;
    });
  }, [speed, scale]);

  return ref;
}

/** Pointer-driven tilt for hero art. Skipped entirely on touch devices. */
export function usePointerTilt<T extends HTMLElement>(strength = 10) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    let raf = 0;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;

    const tick = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      el.style.setProperty("--tilt-x", `${cy.toFixed(2)}deg`);
      el.style.setProperty("--tilt-y", `${cx.toFixed(2)}deg`);
      raf = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      tx = nx * strength;
      ty = -ny * strength;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [strength]);

  return ref;
}

// ── Counters ──────────────────────────────────────────────────────────────────

/** Counts from 0 to `value` once the element is on screen. */
export function useCountUp(value: number, duration = 1400) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const startedAt = performance.now();
        const step = (now: number) => {
          const t = clamp((now - startedAt) / duration);
          setDisplay(value * easeOutCubic(t));
          if (t < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return { ref, display };
}

/** True once the page has been scrolled past `offset`. */
export function useScrolledPast(offset = 24) {
  const [past, setPast] = useState(false);
  useEffect(
    () =>
      onScroll(({ y }) => {
        setPast((prev) => {
          const next = y > offset;
          return prev === next ? prev : next;
        });
      }),
    [offset],
  );
  return past;
}
