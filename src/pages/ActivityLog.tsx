import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { provider } from "@/lib/providers";
import { formatDateTime } from "@/lib/utils/dates";
import { Skeleton } from "@/components/ui/LoadingSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import { History } from "lucide-react";
import type { ActivityLogEntry, ActorType } from "@/lib/providers/types";

const ACTOR_COLORS: Record<ActorType, string> = {
  merchant: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300",
  system: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  customer: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
  provider: "bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-300",
};

/** The log only ever empties out because a filter excluded everything. */
function NoEntries({ onReset }: { onReset: () => void }) {
  return (
    <EmptyState
      icon={History}
      title="No entries match these filters"
      description="The log is append-only, so nothing here was deleted — widen the filters to see more."
      action={
        <button
          onClick={onReset}
          className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-secondary transition-colors"
        >
          Clear filters
        </button>
      }
    />
  );
}

export default function ActivityLog() {
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actorFilter, setActorFilter] = useState<ActorType | "">("");
  const [entityFilter, setEntityFilter] = useState<ActivityLogEntry["entityType"] | "">("");

  useEffect(() => {
    async function load() {
      const log = await provider.listActivityLog({
        actorType: actorFilter || undefined,
        entityType: entityFilter || undefined,
      });
      setEntries([...log]);
      setLoading(false);
    }
    setLoading(true);
    load();
  }, [actorFilter, entityFilter]);

  const resetFilters = () => {
    setActorFilter("");
    setEntityFilter("");
  };

  return (
    <div className="p-6 lg:p-8 space-y-5 max-w-[1000px]">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value as ActorType | "")}
          className="rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Filter by actor"
        >
          <option value="">All actors</option>
          <option value="merchant">Merchant</option>
          <option value="system">System</option>
          <option value="customer">Customer</option>
          <option value="provider">Provider</option>
        </select>

        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value as ActivityLogEntry["entityType"] | "")}
          className="rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Filter by entity"
        >
          <option value="">All entities</option>
          <option value="refund_request">Refund Request</option>
          <option value="charge">Charge</option>
          <option value="ticket">Ticket</option>
          <option value="settings">Settings</option>
        </select>

        <span className="text-[12px] text-muted-foreground ml-auto">{entries.length} entries</span>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-secondary/50">
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Timestamp</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Actor</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Entity</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Transition</th>
                <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Note</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 10 }).map((_, i) => (
                    <tr key={i} className="border-b border-border/60">
                      {Array.from({ length: 5 }).map((_, j) => (
                        <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>
                      ))}
                    </tr>
                  ))
                : entries.map((e) => (
                  <tr key={e.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 tabular-nums text-[12px] text-muted-foreground whitespace-nowrap">
                      {formatDateTime(e.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-foreground">{e.actor.name}</p>
                        <span className={`inline-flex mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${ACTOR_COLORS[e.actor.type]}`}>
                          {e.actor.type}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-[11px] text-muted-foreground uppercase">{e.entityType.replace(/_/g, " ")}</p>
                        {e.entityType === "refund_request" ? (
                          <Link to={`/refunds/${e.entityId}`} className="font-mono text-[12px] text-primary hover:underline">
                            {e.entityId}
                          </Link>
                        ) : (
                          <span className="font-mono text-[12px] text-foreground">{e.entityId}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {e.fromStatus && (
                          <>
                            <span className="text-[11px] text-muted-foreground capitalize">{e.fromStatus.replace(/_/g," ")}</span>
                            <span className="text-slate-400">→</span>
                          </>
                        )}
                        <span className={`text-[11px] font-semibold capitalize ${
                          e.toStatus === "succeeded" ? "text-green-600 dark:text-green-400" :
                          e.toStatus === "declined" || e.toStatus === "failed" ? "text-red-600 dark:text-red-400" :
                          "text-foreground"
                        }`}>
                          {e.toStatus.replace(/_/g," ")}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-muted-foreground max-w-xs truncate">
                      {e.note ?? "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!loading && entries.length === 0 && <NoEntries onReset={resetFilters} />}
      </div>

      {/* Mobile stacked cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))
        ) : entries.length === 0 ? (
          <NoEntries onReset={resetFilters} />
        ) : (
          entries.map((e) => (
            <article key={e.id} className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-foreground">{e.actor.name}</p>
                  <span className={`inline-flex mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${ACTOR_COLORS[e.actor.type]}`}>
                    {e.actor.type}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDateTime(e.createdAt)}
                </span>
              </div>
              <p className="text-[12px] text-foreground">
                {e.fromStatus && (
                  <span className="capitalize text-muted-foreground">{e.fromStatus.replace(/_/g, " ")} → </span>
                )}
                <span className="font-semibold capitalize">{e.toStatus.replace(/_/g, " ")}</span>
              </p>
              <div className="text-[11px] text-muted-foreground">
                <span className="uppercase">{e.entityType.replace(/_/g, " ")} · </span>
                {e.entityType === "refund_request" ? (
                  <Link to={`/refunds/${e.entityId}`} className="font-mono text-primary hover:underline">
                    {e.entityId}
                  </Link>
                ) : (
                  <span className="font-mono">{e.entityId}</span>
                )}
              </div>
              {e.note && <p className="text-[12px] text-muted-foreground">{e.note}</p>}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
