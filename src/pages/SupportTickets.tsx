import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Inbox } from "lucide-react";
import { provider } from "@/lib/providers";
import { formatRelative } from "@/lib/utils/dates";
import { unreadCount } from "@/lib/derive";
import { Skeleton } from "@/components/ui/LoadingSkeleton";
import StatusPill from "@/components/ui/StatusPill";
import EmptyState from "@/components/ui/EmptyState";
import Thread from "@/components/messaging/Thread";
import type {
  Customer,
  SupportTicket,
  SupportTicketId,
  TicketStatus,
} from "@/lib/providers/types";

const PRIORITY_BADGE: Record<string, string> = {
  low: "text-slate-500",
  normal: "text-blue-600",
  high: "text-amber-600",
  urgent: "text-red-600 font-semibold",
};

const STATUS_OPTIONS: readonly TicketStatus[] = [
  "open",
  "pending_merchant",
  "pending_customer",
  "resolved",
  "closed",
];

/**
 * The merchant's support inbox.
 *
 * The other end of the customer portal's Messages screen — same records, same
 * `Thread` component, opposite `side`. Threads are polled while the page is
 * open so a customer's message arrives without a refresh, and opening one
 * stamps a read mark, which is what clears the unread count.
 */
export default function SupportTickets() {
  const [tickets, setTickets] = useState<readonly SupportTicket[]>([]);
  const [customers, setCustomers] = useState<Map<string, Customer>>(new Map());
  const [selectedId, setSelectedId] = useState<SupportTicketId | null>(null);
  const [loading, setLoading] = useState(true);
  // Below md the two panes share the screen, so opening a thread hides the list.
  const [threadOpen, setThreadOpen] = useState(false);

  const load = useCallback(async () => {
    const [tix, custs] = await Promise.all([
      provider.listSupportTickets(),
      provider.listCustomers(),
    ]);
    setTickets(tix);
    setCustomers(new Map(custs.map((c) => [c.id, c])));
    setSelectedId((current) => current ?? tix[0]?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, [load]);

  const selected = tickets.find((t) => t.id === selectedId) ?? null;

  // Opening a thread marks it read for this side.
  useEffect(() => {
    if (!selected) return;
    if (unreadCount(selected, "merchant") > 0) {
      provider.markTicketRead(selected.id, "merchant").then(load).catch(() => {});
    }
  }, [selected, load]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card">
        <EmptyState
          icon={Inbox}
          title="No conversations yet"
          description="When a customer messages you from their account, the thread opens here and you answer in place."
        />
      </div>
    );
  }

  const totalOpen = tickets.filter((t) => t.status !== "resolved" && t.status !== "closed").length;

  return (
    <div className="grid gap-4 md:grid-cols-[320px_1fr]">
      {/* List */}
      <div className={`${threadOpen ? "hidden md:block" : "block"}`}>
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-[14px] font-semibold text-foreground">Inbox</h2>
          <span className="text-[12px] text-muted-foreground">{totalOpen} open</span>
        </div>

        <ul className="space-y-2">
          {tickets.map((ticket) => {
            const unread = unreadCount(ticket, "merchant");
            const customer = customers.get(ticket.customerId);
            const last = ticket.messages[ticket.messages.length - 1];
            return (
              <li key={ticket.id}>
                <button
                  onClick={() => {
                    setSelectedId(ticket.id);
                    setThreadOpen(true);
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    ticket.id === selectedId
                      ? "border-primary bg-primary/[0.05]"
                      : "border-border bg-card hover:bg-muted"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-1 text-[13.5px] font-medium text-foreground">
                      {ticket.subject}
                    </p>
                    {unread > 0 && (
                      <span className="mt-0.5 min-w-[18px] shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-primary-foreground">
                        {unread}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {customer?.name ?? "Unknown customer"}
                    {" · "}
                    <span className={PRIORITY_BADGE[ticket.priority]}>{ticket.priority}</span>
                  </p>
                  {last && (
                    <p className="mt-1 line-clamp-1 text-[12px] text-muted-foreground">
                      {last.authorType === "merchant" ? "You: " : ""}
                      {last.body}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <StatusPill status={ticket.status} size="sm" />
                    <span className="text-[11px] text-muted-foreground">
                      {formatRelative(ticket.updatedAt)}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Thread */}
      <div className={`${threadOpen ? "block" : "hidden md:block"} min-w-0`}>
        <button
          onClick={() => setThreadOpen(false)}
          className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground md:hidden"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          All conversations
        </button>

        {selected && (
          <Thread
            ticket={selected}
            side="merchant"
            authorName="Store Team"
            className="h-[calc(100vh-220px)] min-h-[440px]"
            header={
              <div className="flex items-center gap-2">
                <label htmlFor="ticket-status" className="sr-only">
                  Conversation status
                </label>
                <select
                  id="ticket-status"
                  value={selected.status}
                  onChange={async (e) => {
                    await provider.setTicketStatus(
                      selected.id,
                      e.target.value as TicketStatus,
                      "Store Team",
                    );
                    await load();
                  }}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-[12px] text-foreground outline-none focus:border-primary"
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                {selected.refundRequestId && (
                  <Link
                    to={`/refunds/${selected.refundRequestId}`}
                    className="whitespace-nowrap rounded-lg border border-border px-2 py-1 text-[12px] font-medium text-foreground hover:bg-muted"
                  >
                    {selected.refundRequestId}
                  </Link>
                )}
              </div>
            }
            onSend={async (body) => {
              await provider.addTicketMessage(selected.id, body, "Store Team", "merchant");
              await load();
            }}
          />
        )}
      </div>
    </div>
  );
}
