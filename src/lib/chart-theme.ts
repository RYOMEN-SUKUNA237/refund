import type { RefundReasonCode } from "./providers/types";

/**
 * Chart colour policy for the whole dashboard.
 *
 * The eight slots are a fixed categorical order defined as CSS variables in
 * `src/index.css`, so light and dark swap in one place. They were validated for
 * colour-vision deficiency and for contrast against the card surface in both
 * modes; do not add a ninth hue and do not cycle the list. If a chart ever needs
 * more than eight categories, fold the tail into "Other" instead.
 */
export const CHART_SLOTS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
] as const;

export const CHART_GRID = "var(--chart-grid)";
export const CHART_AXIS = "var(--chart-axis)";

/**
 * Colour follows the entity, never its rank — a filter that drops one reason
 * must not repaint the others, so each reason owns a slot for good.
 */
export const REASON_COLOR: Record<RefundReasonCode, string> = {
  duplicate: CHART_SLOTS[0],
  fraudulent: CHART_SLOTS[1],
  customer_request: CHART_SLOTS[2],
  product_not_received: CHART_SLOTS[3],
  product_unacceptable: CHART_SLOTS[4],
  subscription_canceled: CHART_SLOTS[5],
  order_change: CHART_SLOTS[6],
  other: CHART_SLOTS[7],
};

/** The two-series money comparison used on the overview. */
export const SERIES_GROSS = CHART_SLOTS[0];
export const SERIES_REFUNDS = CHART_SLOTS[1];

/** Shared Recharts axis styling — recessive, per the chart spec. */
export const AXIS_PROPS = {
  stroke: CHART_AXIS,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;

/** Tooltip chrome that follows the app's card tokens in both themes. */
export const TOOLTIP_STYLE = {
  contentStyle: {
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: "0.5rem",
    fontSize: "12px",
    color: "var(--card-foreground)",
    boxShadow: "0 4px 12px rgb(0 0 0 / 0.08)",
  },
  labelStyle: { color: "var(--muted-foreground)", fontSize: "11px", marginBottom: "2px" },
  cursor: { fill: "var(--muted)", opacity: 0.4 },
} as const;
