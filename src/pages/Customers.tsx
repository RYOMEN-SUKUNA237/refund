import { useEffect, useState } from "react";
import { AlertTriangle, Search } from "lucide-react";
import { provider } from "@/lib/providers";
import { formatMinorUnits } from "@/lib/utils/money";
import { formatDate } from "@/lib/utils/dates";
import { Skeleton } from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import {
  ANOMALY_MIN_REFUNDS,
  ANOMALY_RATE_THRESHOLD,
  deriveCustomerStats,
  type CustomerStats,
} from "@/lib/derive";

export default function Customers() {
  const [rows, setRows] = useState<readonly CustomerStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function load() {
      // Lifetime spend and refund totals are summed from the ledger, never read
      // off a stored field — see @/lib/derive.
      const [customers, charges, requests, transactions] = await Promise.all([
        provider.listCustomers(),
        provider.listCharges(),
        provider.listRefundRequests(),
        provider.listRefundTransactions(),
      ]);

      const stats = deriveCustomerStats(customers, charges, requests, transactions);
      setRows([...stats].sort((a, b) => b.lifetimeSpendMinor - a.lifetimeSpendMinor));
      setLoading(false);
    }
    load();
  }, []);

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    return !q || r.customer.name.toLowerCase().includes(q) || r.customer.email.toLowerCase().includes(q);
  });

  return (
    <div className="p-6 lg:p-8 space-y-5 max-w-[1200px]">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers…"
            className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2 text-[13px] placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <span className="text-[12px] text-muted-foreground ml-auto">{filtered.length} customers</span>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-secondary/50">
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Customer</th>
                <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Lifetime Spend</th>
                <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Refunds</th>
                <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Refunded</th>
                <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Refund Rate</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Since</th>
                <th className="px-4 py-3 text-center font-semibold text-muted-foreground">Flag</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-border/60">
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>
                      ))}
                    </tr>
                  ))
                : filtered.map((row) => (
                    <tr key={row.customer.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium text-foreground">{row.customer.name}</p>
                          <p className="text-[11px] text-muted-foreground">{row.customer.email}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-foreground">
                        {formatMinorUnits(row.lifetimeSpendMinor, "USD")}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="tabular-nums text-foreground">{row.settledRefundCount} settled</p>
                        <p className="tabular-nums text-[11px] text-muted-foreground">
                          of {row.requestCount} requested
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {formatMinorUnits(row.refundedMinor, "USD")}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={`tabular-nums font-semibold ${row.anomalous ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
                          {row.refundRatePercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-muted-foreground text-[12px]">
                        {formatDate(row.customer.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {row.anomalous && (
                          <span title="Anomalous refund rate — review recommended" className="inline-flex items-center justify-center">
                            <AlertTriangle size={14} className="text-amber-500" />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {!loading && filtered.length === 0 && (
          <EmptyState
            icon={Search}
            title="No customers match that search"
            description="Try a different name or email address."
          />
        )}
      </div>

      {/* Mobile stacked cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No customers match that search"
            description="Try a different name or email address."
          />
        ) : (
          filtered.map((row) => (
            <div key={row.customer.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-foreground">{row.customer.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{row.customer.email}</p>
                </div>
                {row.anomalous && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    <AlertTriangle size={11} aria-hidden="true" /> Review
                  </span>
                )}
              </div>
              <dl className="grid grid-cols-3 gap-2 text-[12px]">
                <div>
                  <dt className="text-muted-foreground">Lifetime</dt>
                  <dd className="tabular-nums font-semibold text-foreground">
                    {formatMinorUnits(row.lifetimeSpendMinor, "USD")}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Refunded</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatMinorUnits(row.refundedMinor, "USD")}
                  </dd>
                  <dd className="tabular-nums text-[11px] text-muted-foreground">
                    {row.settledRefundCount} of {row.requestCount} requests
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Rate</dt>
                  <dd className={`tabular-nums font-semibold ${row.anomalous ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
                    {row.refundRatePercent.toFixed(1)}%
                  </dd>
                </div>
              </dl>
            </div>
          ))
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        <AlertTriangle size={11} className="inline mr-1 text-amber-500" />
        Customers with a refund rate ≥ {ANOMALY_RATE_THRESHOLD}% and {ANOMALY_MIN_REFUNDS}+ settled refunds are flagged for review. This is a signal, not an automatic action.
      </p>
    </div>
  );
}
