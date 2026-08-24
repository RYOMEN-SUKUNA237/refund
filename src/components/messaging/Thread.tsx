import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import type { ActorType, SupportTicket } from "@/lib/providers/types";
import StatusPill from "@/components/ui/StatusPill";

/**
 * One conversation, rendered the same way on both sides.
 *
 * `side` decides which messages sit on the right and who a reply is attributed
 * to — nothing else differs, so the customer and the merchant are provably
 * looking at the same thread rather than two views that drifted apart.
 */
export interface ThreadProps {
  readonly ticket: SupportTicket;
  readonly side: "merchant" | "customer";
  readonly authorName: string;
  readonly onSend: (body: string) => Promise<void>;
  readonly header?: React.ReactNode;
  readonly className?: string;
}

const AUTHOR_LABEL: Record<ActorType, string> = {
  merchant: "Support",
  customer: "You",
  system: "System",
  provider: "Payment provider",
};

export default function Thread({
  ticket,
  side,
  authorName,
  onSend,
  header,
  className = "",
}: ThreadProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Follow the conversation as it grows, but only within the scroller.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [ticket.messages.length]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(body);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`flex min-h-0 flex-col rounded-xl border border-border bg-card ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-semibold text-foreground">{ticket.subject}</h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            <span className="font-mono">{ticket.id}</span> · opened{" "}
            {new Date(ticket.createdAt).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill status={ticket.status} size="sm" />
          {header}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {ticket.messages.map((message) => {
          const own =
            side === "merchant" ? message.authorType === "merchant" : message.authorType === "customer";
          return (
            <div key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 ${
                  own
                    ? "rounded-br-md bg-primary text-primary-foreground"
                    : "rounded-bl-md bg-muted text-foreground"
                }`}
              >
                <p className="mb-0.5 text-[11px] font-medium opacity-75">
                  {own
                    ? "You"
                    : side === "merchant"
                      ? message.authorName
                      : AUTHOR_LABEL[message.authorType]}
                </p>
                <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{message.body}</p>
                <p className="mt-1 text-[10.5px] opacity-65">
                  {new Date(message.createdAt).toLocaleString()}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {ticket.status === "closed" ? (
        <p className="border-t border-border px-5 py-4 text-[13px] text-muted-foreground">
          This conversation is closed.
        </p>
      ) : (
        <form onSubmit={send} className="border-t border-border p-3">
          {error && (
            <p role="alert" className="mb-2 px-2 text-[12.5px] text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="flex items-end gap-2">
            <label htmlFor={`reply-${ticket.id}`} className="sr-only">
              Reply as {authorName}
            </label>
            <textarea
              id={`reply-${ticket.id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends, Shift+Enter makes a new line.
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(e);
                }
              }}
              rows={2}
              placeholder="Write a reply…"
              className="min-h-[44px] flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-[13.5px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
            <button
              type="submit"
              disabled={sending || draft.trim().length === 0}
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
              aria-label="Send reply"
            >
              {sending ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Send size={16} aria-hidden="true" />
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
