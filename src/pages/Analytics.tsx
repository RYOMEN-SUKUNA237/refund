import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { provider } from "@/lib/providers";
import {
  averageResolutionHours,
  deriveProductRefundStats,
  deriveReasonsOverTime,
  deriveResolutionDistribution,
  type ProductRefundStats,
} from "@/lib/derive";
import {
  AXIS_PROPS,
  CHART_GRID,
  CHART_SLOTS,
  REASON_COLOR,
  SERIES_REFUNDS,
  TOOLTIP_STYLE,
} from "@/lib/chart-theme";
import { formatMinorUnits } from "@/lib/utils/money";
import { lastSixMonthKeys, monthKeyLabel as monthLabel } from "@/lib/utils/dates";
import { REASON_SHORT_LABELS as REASON_LABELS } from "@/lib/reasons";
import { Skeleton } from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import type { RefundReasonCode } from "@/lib/providers/types";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

/** Recharts hands formatters a possibly-undefined union; normalise it once. */
function asNumber(value: ValueType | undefined): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

interface ReasonRow {
  month: string;
  [reason: string]: string | number;
}

interface ProductRow extends ProductRefundStats {
  label: string;
}

interface AnalyticsData {
  reasonRows: ReasonRow[];
  activeReasons: RefundReasonCode[];
  products: ProductRow[];
  resolution: ReadonlyArray<{ label: string; count: number }>;
  avgHours: number | null;
  resolvedCount: number;
}

function ChartCard({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-[13px] font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reasonView, setReasonView] = useState<"chart" | "table">("chart");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [requests, charges, transactions, orders, log] = await Promise.all([
          provider.listRefundRequests(),
          provider.listCharges(),
          provider.listRefundTransactions(),
          provider.listOrders(),
          provider.listActivityLog({ entityType: "refund_request" }),
        ]);
        if (!active) return;

        const monthKeys = lastSixMonthKeys(new Date());

        // Reasons over time — one stacked series per reason actually present.
        const overTime = deriveReasonsOverTime(requests, monthKeys);
        const present = new Set<RefundReasonCode>();
        overTime.forEach((m) => Object.keys(m.counts).forEach((r) => present.add(r as RefundReasonCode)));
        const activeReasons = (Object.keys(REASON_LABELS) as RefundReasonCode[]).filter((r) =>
          present.has(r),
        );
        const reasonRows: ReasonRow[] = overTime.map((m) => ({
          month: monthLabel(m.monthKey),
          ...Object.fromEntries(activeReasons.map((r) => [r, m.counts[r] ?? 0])),
        }));

        // Refund rate by product, worst first, capped to what fits legibly.
        const products = deriveProductRefundStats(orders, charges, transactions)
          .filter((p) => p.refundedMinor > 0)
          .slice(0, 10)
          .map((p) => ({ ...p, label: p.name.length > 22 ? `${p.name.slice(0, 21)}…` : p.name }));

        setData({
          reasonRows,
          activeReasons,
          products,
          resolution: deriveResolutionDistribution(requests, log),
          avgHours: averageResolutionHours(requests, log),
          resolvedCount: requests.filter((r) => r.status === "succeeded" || r.status === "declined")
            .length,
        });
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not load analytics");
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const monthlyLabelled = useMemo(() => data?.reasonRows ?? [], [data]);

  if (error) {
    return (
      <div className="p-6 lg:p-8">
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400"
        >
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-[1200px] space-y-8 p-6 lg:p-8">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-6">
            <Skeleton className="mb-5 h-4 w-40" />
            <Skeleton className="h-[220px] w-full" />
          </div>
        ))}
      </div>
    );
  }

  const { activeReasons, products, resolution, avgHours, resolvedCount } = data;

  return (
    <div className="max-w-[1200px] space-y-8 p-6 lg:p-8">
      {/* ── Refund reasons over time ─────────────────────────────────────── */}
      <ChartCard
        title="Refund reasons over time"
        description="Requests per month, stacked by the reason the customer gave."
        action={
          <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label="View">
            <button
              onClick={() => setReasonView("chart")}
              aria-pressed={reasonView === "chart"}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                reasonView === "chart"
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 size={12} aria-hidden="true" /> Chart
            </button>
            <button
              onClick={() => setReasonView("table")}
              aria-pressed={reasonView === "table"}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                reasonView === "table"
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 size={12} aria-hidden="true" /> Table
            </button>
          </div>
        }
      >
        {activeReasons.length === 0 ? (
          <EmptyState title="No refund requests in the last six months" />
        ) : reasonView === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <caption className="sr-only">Refund requests per month by reason</caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="px-3 py-2 text-left font-semibold text-muted-foreground">
                    Reason
                  </th>
                  {monthlyLabelled.map((row) => (
                    <th
                      key={String(row.month)}
                      scope="col"
                      className="px-3 py-2 text-right font-semibold text-muted-foreground"
                    >
                      {row.month}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeReasons.map((reason) => (
                  <tr key={reason} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-medium text-foreground">
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ background: REASON_COLOR[reason] }}
                        />
                        {REASON_LABELS[reason]}
                      </span>
                    </th>
                    {monthlyLabelled.map((row) => (
                      <td
                        key={String(row.month)}
                        className="px-3 py-2 text-right tabular-nums text-foreground"
                      >
                        {Number(row[reason] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyLabelled} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke={CHART_GRID} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" {...AXIS_PROPS} />
                <YAxis allowDecimals={false} {...AXIS_PROPS} />
                <Tooltip
                  {...TOOLTIP_STYLE}
                  formatter={(value: ValueType | undefined, name: NameType | undefined) => [
                    asNumber(value),
                    REASON_LABELS[name as RefundReasonCode] ?? String(name ?? ""),
                  ]}
                />
                <Legend
                  formatter={(value: string) => (
                    <span className="text-[11px] text-muted-foreground">
                      {REASON_LABELS[value as RefundReasonCode] ?? value}
                    </span>
                  )}
                  iconType="square"
                  iconSize={9}
                  wrapperStyle={{ paddingTop: 8 }}
                />
                {activeReasons.map((reason, i) => (
                  <Bar
                    key={reason}
                    dataKey={reason}
                    stackId="reasons"
                    fill={REASON_COLOR[reason]}
                    // 2px surface gap between stacked segments keeps adjacent
                    // hues separable; round only the topmost segment.
                    stroke="var(--card)"
                    strokeWidth={2}
                    radius={i === activeReasons.length - 1 ? [4, 4, 0, 0] : 0}
                    maxBarSize={44}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      {/* ── Refund rate by product ───────────────────────────────────────── */}
      <ChartCard
        title="Refund rate by product"
        description="Share of each product's gross sales that came back as a refund. Refunds on multi-item orders are attributed by line-item share."
      >
        {products.length === 0 ? (
          <EmptyState title="No product has been refunded yet" />
        ) : (
          <>
            <div style={{ height: Math.max(200, products.length * 38 + 24) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={products}
                  layout="vertical"
                  margin={{ top: 0, right: 44, bottom: 0, left: 8 }}
                >
                  <CartesianGrid stroke={CHART_GRID} strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    unit="%"
                    {...AXIS_PROPS}
                    domain={[0, (max: number) => Math.ceil(Math.max(max, 5) / 5) * 5]}
                  />
                  <YAxis type="category" dataKey="label" width={150} {...AXIS_PROPS} />
                  <Tooltip
                    {...TOOLTIP_STYLE}
                    formatter={(
                      value: ValueType | undefined,
                      _name: NameType | undefined,
                      item: { payload?: ProductRow },
                    ) => {
                      const p = item?.payload;
                      const detail = p
                        ? `  ·  ${formatMinorUnits(p.refundedMinor, "USD")} of ${formatMinorUnits(p.grossMinor, "USD")}`
                        : "";
                      return [`${asNumber(value).toFixed(1)}%${detail}`, "Refund rate"];
                    }}
                  />
                  <Bar
                    dataKey="refundRatePercent"
                    fill={SERIES_REFUNDS}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              Showing the {products.length} products with refunds, worst rate first.
            </p>
          </>
        )}
      </ChartCard>

      {/* ── Time to resolution ───────────────────────────────────────────── */}
      <ChartCard
        title="Time to resolution"
        description="How long requests took to reach a final decision, measured from the audit trail."
        action={
          avgHours !== null ? (
            <div className="text-right">
              <p className="font-display text-[18px] font-semibold tabular-nums text-foreground">
                {avgHours < 48 ? `${avgHours.toFixed(1)}h` : `${(avgHours / 24).toFixed(1)}d`}
              </p>
              <p className="text-[11px] text-muted-foreground">
                average over {resolvedCount} resolved
              </p>
            </div>
          ) : undefined
        }
      >
        {resolvedCount === 0 ? (
          <EmptyState title="Nothing has been resolved yet" />
        ) : (
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...resolution]}
                margin={{ top: 4, right: 8, bottom: 0, left: -18 }}
              >
                <CartesianGrid stroke={CHART_GRID} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS_PROPS} />
                <YAxis allowDecimals={false} {...AXIS_PROPS} />
                <Tooltip {...TOOLTIP_STYLE} formatter={(v: ValueType | undefined) => [asNumber(v), "Requests"]} />
                <Bar dataKey="count" fill={CHART_SLOTS[0]} radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
    </div>
  );
}
