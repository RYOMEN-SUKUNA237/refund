import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";
import {
  TrendingDown, CheckCircle2, AlertCircle, ArrowUpRight, RefreshCw,
  Inbox, History, PieChart as PieChartIcon,
} from "lucide-react";
import { provider } from "@/lib/providers";
import { formatMinorCompact, formatMinorUnits } from "@/lib/utils/money";
import { formatRelative, lastSixMonthKeys, monthKeyLabel } from "@/lib/utils/dates";
import { CardSkeleton, Skeleton } from "@/components/ui/LoadingSkeleton";
import StatusPill from "@/components/ui/StatusPill";
import EmptyState from "@/components/ui/EmptyState";
import {
  AXIS_PROPS, CHART_GRID, REASON_COLOR, SERIES_GROSS, SERIES_REFUNDS, TOOLTIP_STYLE,
} from "@/lib/chart-theme";
import { deriveMonthlyTotals, deriveReasonBreakdown } from "@/lib/derive";
import { REASON_SHORT_LABELS as REASON_LABELS } from "@/lib/reasons";
import type {
  ActivityLogEntry, BalanceSummary, CurrencyCode, RefundReasonCode, RefundRequest,
} from "@/lib/providers/types";
import type { ValueType } from "recharts/types/component/DefaultTooltipContent";

/** Recharts hands formatters a possibly-undefined union; normalise it once. */
function asNumber(value: ValueType | undefined): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

/** Chart rows carry minor units end to end — formatting happens at the edge. */
interface MonthRow {
  readonly monthKey: string;
  readonly label: string;
  readonly gross: number;
  readonly refunds: number;
}

interface ReasonRow {
  readonly reason: RefundReasonCode;
  readonly name: string;
  readonly value: number;
}

const OPEN_STATUSES: ReadonlyArray<RefundRequest["status"]> = [
  "requested", "under_review", "approved", "processing",
];

export default function Overview() {
  const [summary, setSummary] = useState<BalanceSummary | null>(null);
  const [monthRows, setMonthRows] = useState<readonly MonthRow[]>([]);
  const [reasonRows, setReasonRows] = useState<readonly ReasonRow[]>([]);
  const [recentActivity, setRecentActivity] = useState<readonly ActivityLogEntry[]>([]);
  const [pendingRequests, setPendingRequests] = useState<readonly RefundRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const monthKeys = lastSixMonthKeys(new Date());
        const range = { from: `${monthKeys[0]}-01`, to: new Date().toISOString().slice(0, 10) };

        const [sum, charges, transactions, requests, activity] = await Promise.all([
          provider.getBalanceSummary(range),
          provider.listCharges({ range }),
          provider.listRefundTransactions(range),
          provider.listRefundRequests(),
          provider.listActivityLog(),
        ]);
        if (!active) return;

        setSummary(sum);
        setRecentActivity(activity.slice(0, 8));
        setPendingRequests(requests.filter((r) => OPEN_STATUSES.includes(r.status)));

        // Both series are summed from settled records by the derivation layer —
        // no figure on this page is read off a stored total.
        setMonthRows(
          deriveMonthlyTotals(charges, transactions, monthKeys).map((m) => ({
            monthKey: m.monthKey,
            label: monthKeyLabel(m.monthKey),
            gross: m.grossMinor,
            refunds: m.refundedMinor,
          })),
        );

        setReasonRows(
          deriveReasonBreakdown(requests).map((slice) => ({
            reason: slice.reason,
            name: REASON_LABELS[slice.reason],
            value: slice.amountMinor,
          })),
        );

        setLoading(false);
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "Could not load the overview");
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const currency: CurrencyCode = summary?.currency ?? "USD";
  const money = (minor: number) => formatMinorUnits(minor, currency);
  const hasMoneyHistory = monthRows.some((m) => m.gross > 0 || m.refunds > 0);

  const statCards = summary
    ? [
        {
          label: "Net Revenue (6mo)",
          value: money(summary.netRevenueMinor),
          sub: `${money(summary.grossSalesMinor)} gross`,
          icon: TrendingDown,
          accent: true,
        },
        {
          label: "Refund Rate",
          value: `${summary.refundRatePercent.toFixed(2)}%`,
          sub: `${money(summary.totalRefundedMinor)} refunded`,
          icon: RefreshCw,
          accent: false,
        },
        {
          label: "Pending Refunds",
          value: String(summary.pendingRefundCount),
          sub: "awaiting action",
          icon: AlertCircle,
          accent: false,
        },
        {
          label: "Refunds Settled",
          value: money(summary.totalRefundedMinor),
          sub: "6-month total",
          icon: CheckCircle2,
          accent: false,
        },
      ]
    : [];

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

  return (
    <div className="p-6 lg:p-8 space-y-8 max-w-[1400px]">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
          : statCards.map((card) => (
              <div
                key={card.label}
                className={`rounded-xl border p-5 space-y-3 ${
                  card.accent
                    ? "bg-stat-accent text-stat-accent-foreground border-stat-accent"
                    : "bg-card border-border"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[12px] font-medium uppercase tracking-wide ${card.accent ? "text-stat-accent-muted" : "text-muted-foreground"}`}>
                    {card.label}
                  </span>
                  <card.icon size={16} className={card.accent ? "text-stat-accent-muted" : "text-muted-foreground"} aria-hidden="true" />
                </div>
                <p className="text-2xl font-bold font-display tabular-nums">
                  {card.value}
                </p>
                <p className={`text-[12px] tabular-nums ${card.accent ? "text-stat-accent-muted" : "text-muted-foreground"}`}>
                  {card.sub}
                </p>
              </div>
            ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Gross vs refunds */}
        <section className="xl:col-span-2 min-w-0 rounded-xl border border-border bg-card p-6">
          <h2 className="text-[13px] font-semibold text-foreground font-display">
            Gross sales vs refunds — 6 months
          </h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Both bars are sums of settled records for the month.
          </p>

          {loading ? (
            <Skeleton className="mt-5 h-[200px] w-full" />
          ) : !hasMoneyHistory ? (
            <EmptyState
              icon={TrendingDown}
              title="No settled sales yet"
              description="Once charges settle, six months of gross and refund totals appear here."
            />
          ) : (
            <>
              <div className="mt-5 h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[...monthRows]} barGap={4}>
                    <CartesianGrid stroke={CHART_GRID} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" {...AXIS_PROPS} />
                    <YAxis
                      {...AXIS_PROPS}
                      width={48}
                      tickFormatter={(v: number) => formatMinorCompact(v, currency)}
                    />
                    <Tooltip
                      {...TOOLTIP_STYLE}
                      formatter={(value: ValueType | undefined, name) => [
                        money(asNumber(value)),
                        name === "gross" ? "Gross sales" : "Refunds",
                      ]}
                    />
                    <Bar dataKey="gross" fill={SERIES_GROSS} radius={[4, 4, 0, 0]} name="gross" />
                    <Bar dataKey="refunds" fill={SERIES_REFUNDS} radius={[4, 4, 0, 0]} name="refunds" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex gap-4 mt-3">
                <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_GROSS }} aria-hidden="true" />
                  Gross sales
                </li>
                <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_REFUNDS }} aria-hidden="true" />
                  Refunds
                </li>
              </ul>
            </>
          )}
        </section>

        {/* Reason donut */}
        <section className="min-w-0 rounded-xl border border-border bg-card p-6">
          <h2 className="text-[13px] font-semibold text-foreground font-display">Refunds by reason</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Requested amount, all time.</p>

          {loading ? (
            <Skeleton className="mt-5 h-[200px] w-full rounded-full" />
          ) : reasonRows.length === 0 ? (
            <EmptyState
              icon={PieChartIcon}
              title="No refund requests yet"
              description="Reasons break down here as requests come in."
            />
          ) : (
            <>
              <div className="mt-5 h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[...reasonRows]}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="var(--card)"
                      strokeWidth={2}
                    >
                      {reasonRows.map((row) => (
                        <Cell key={row.reason} fill={REASON_COLOR[row.reason]} />
                      ))}
                    </Pie>
                    <Tooltip
                      {...TOOLTIP_STYLE}
                      formatter={(value: ValueType | undefined, name) => [money(asNumber(value)), String(name)]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1">
                {reasonRows.slice(0, 4).map((row) => (
                  <li key={row.reason} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: REASON_COLOR[row.reason] }}
                        aria-hidden="true"
                      />
                      <span className="text-muted-foreground">{row.name}</span>
                    </div>
                    <span className="tabular-nums text-foreground font-medium">{money(row.value)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Pending queue preview */}
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-foreground font-display">Pending refunds</h2>
            <Link to="/refunds" className="text-[12px] text-primary hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          </div>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : pendingRequests.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Queue is clear"
              description="Nothing is waiting on a decision right now."
            />
          ) : (
            <div className="space-y-2">
              {pendingRequests.slice(0, 5).map((r) => (
                <Link
                  key={r.id}
                  to={`/refunds/${r.id}`}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 hover:bg-secondary transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-foreground truncate">{r.id}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{REASON_LABELS[r.reason]}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-3">
                    <span className="tabular-nums text-[13px] font-semibold text-foreground">
                      {formatMinorUnits(r.requestedAmount.amountMinor, r.requestedAmount.currency)}
                    </span>
                    <StatusPill status={r.status} size="sm" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Activity feed */}
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-foreground font-display">Recent activity</h2>
            <Link to="/activity" className="text-[12px] text-primary hover:underline flex items-center gap-1">
              Full log <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          </div>
          {loading ? (
            <Skeleton className="h-32 w-full" />
          ) : recentActivity.length === 0 ? (
            <EmptyState
              icon={History}
              title="No activity yet"
              description="Every state change is appended here as it happens."
            />
          ) : (
            <ol className="space-y-3">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                      entry.toStatus === "succeeded" ? "bg-green-500" :
                      entry.toStatus === "declined" || entry.toStatus === "failed" ? "bg-red-400" :
                      entry.toStatus === "under_review" ? "bg-blue-400" :
                      "bg-slate-400"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-[12px] text-foreground leading-snug">
                      <span className="font-medium">{entry.actor.name}</span>
                      {" "}moved {entry.entityId} to{" "}
                      <span className="font-medium">{entry.toStatus}</span>
                    </p>
                    {entry.note && (
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{entry.note}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground mt-0.5">{formatRelative(entry.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
