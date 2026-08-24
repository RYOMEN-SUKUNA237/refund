import { useCallback, useEffect, useState } from "react";
import { MessageSquare, Plus, X } from "lucide-react";
import { provider } from "@/lib/providers";
import { useSession } from "@/lib/auth";
import { unreadCount } from "@/lib/derive";
import EmptyState from "@/components/ui/EmptyState";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import Thread from "@/components/messaging/Thread";
import type { RefundRequest, SupportTicket, SupportTicketId } from "@/lib/providers/types";

/**
 * The customer's side of support.
 *
 * Threads are polled while the tab is open so a reply typed in the console
 * shows up here without a refresh. Read marks are stamped when a thread is
 * opened, which is what makes the unread badge go quiet.
 */
export default function Messages() {
  const { user } = useSession();
  const [tickets, setTickets] = useState<readonly SupportTicket[]>([]);
  const [requests, setRequests] = useState<readonly RefundRequest[]>([]);
  const [activeId, setActiveId] = useState<SupportTicketId | null>(null);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState(false);

  const load = useCallback(async () => {
    const customerId = user?.customerId;
    if (!customerId) return;
    const [list, rr] = await Promise.all([
      provider.listSupportTickets({ customerId }),
      provider.listRefundRequests({ customerId }),
    ]);
    setTickets(list);
    setRequests(rr);
    setLoading(false);
    setActiveId((current) => current ?? list[0]?.id ?? null);
  }, [user?.customerId]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, [load]);

  // Opening a thread marks it read for this side.
  useEffect(() => {
    if (!activeId) return;
    const ticket = tickets.find((t) => t.id === activeId);
    if (ticket && unreadCount(ticket, "customer") > 0) {
      provider.markTicketRead(activeId, "customer").then(load).catch(() => {});
    }
  }, [activeId, tickets, load]);

  if (loading) return <CardSkeleton />;

  const active = tickets.find((t) => t.id === activeId) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-tight text-foreground">
            Messages
          </h1>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            Talk to the refund team. Replies land here and in your email.
          </p>
        </div>
        <button
          onClick={() => setComposing(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground"
        >
          <Plus size={14} aria-hidden="true" />
          New message
        </button>
      </div>

      {composing && (
        <Compose
          requests={requests}
          onCancel={() => setComposing(false)}
          onCreated={async (id) => {
            setComposing(false);
            await load();
            setActiveId(id);
          }}
        />
      )}

      {tickets.length === 0 && !composing ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={MessageSquare}
            title="No conversations yet"
            description="Start one and a person on the refund team will pick it up."
            action={
              <button
                onClick={() => setComposing(true)}
                className="mt-4 rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground"
              >
                Start a conversation
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          <ul className="space-y-2">
            {tickets.map((ticket) => {
              const unread = unreadCount(ticket, "customer");
              const last = ticket.messages[ticket.messages.length - 1];
              return (
                <li key={ticket.id}>
                  <button
                    onClick={() => setActiveId(ticket.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                      ticket.id === activeId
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
                    {last && (
                      <p className="mt-1 line-clamp-1 text-[12px] text-muted-foreground">
                        {last.authorType === "customer" ? "You: " : ""}
                        {last.body}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(ticket.updatedAt).toLocaleDateString()}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          {active && (
            <Thread
              ticket={active}
              side="customer"
              authorName={user?.name ?? "Customer"}
              className="h-[560px]"
              onSend={async (body) => {
                await provider.addTicketMessage(
                  active.id,
                  body,
                  user?.name ?? "Customer",
                  "customer",
                );
                await load();
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function Compose({
  requests,
  onCancel,
  onCreated,
}: {
  requests: readonly RefundRequest[];
  onCancel: () => void;
  onCreated: (id: SupportTicketId) => void | Promise<void>;
}) {
  const { user } = useSession();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [linked, setLinked] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user?.customerId) return;
    setBusy(true);
    setError(null);
    try {
      const ticket = await provider.createSupportTicket({
        customerId: user.customerId,
        subject: subject.trim(),
        body: body.trim(),
        refundRequestId: linked ? (linked as RefundRequest["id"]) : null,
        authorType: "customer",
        authorName: user.name,
      });
      await onCreated(ticket.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That message could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-foreground">New message</h2>
        <button type="button" onClick={onCancel} aria-label="Cancel">
          <X size={16} className="text-muted-foreground" />
        </button>
      </div>

      <label htmlFor="msg-subject" className="mb-1.5 block text-[13px] font-medium text-foreground">
        Subject
      </label>
      <input
        id="msg-subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        required
        className="mb-4 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      />

      {requests.length > 0 && (
        <>
          <label htmlFor="msg-link" className="mb-1.5 block text-[13px] font-medium text-foreground">
            About a refund (optional)
          </label>
          <select
            id="msg-link"
            value={linked}
            onChange={(e) => setLinked(e.target.value)}
            className="mb-4 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary"
          >
            <option value="">Not about a specific refund</option>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} — {r.customerNote || r.reason}
              </option>
            ))}
          </select>
        </>
      )}

      <label htmlFor="msg-body" className="mb-1.5 block text-[13px] font-medium text-foreground">
        Message
      </label>
      <textarea
        id="msg-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        required
        className="mb-4 w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      />

      {error && (
        <p role="alert" className="mb-3 text-[13px] text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-primary px-4 py-2.5 text-[13.5px] font-semibold text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
