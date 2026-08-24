import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Loader2,
  MailCheck,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { provider } from "@/lib/providers";
import { unreadCount } from "@/lib/derive";
import type { AppUser, SupportTicket, SupportTicketId } from "@/lib/providers/types";
import { AuthError, EmailConfirmationRequired } from "@/lib/providers/types";
import "./support.css";
import "./support-confirm.css";

/**
 * The floating support widget.
 *
 * It is the same conversation system the portal and console use — not a
 * separate contact form that emails someone. A visitor signs in (or creates an
 * account) right here, and the thread they start is the thread the merchant
 * answers in their inbox.
 *
 * Everything animates from the launcher's own corner: the panel scales out of
 * the button, list rows stagger in, and messages arrive with a spring. All of
 * it collapses to plain appearance under `prefers-reduced-motion` — support.css
 * handles that, so no branch in here has to.
 */

type View = "list" | "thread" | "compose" | "auth";

const POLL_MS = 4000;

export default function SupportLauncher() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [tickets, setTickets] = useState<readonly SupportTicket[]>([]);
  const [activeId, setActiveId] = useState<SupportTicketId | null>(null);
  const [view, setView] = useState<View>("list");
  const [booting, setBooting] = useState(true);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const unread = tickets.reduce((sum, t) => sum + unreadCount(t, "customer"), 0);

  const refresh = useCallback(async () => {
    try {
      const current = await provider.getCurrentUser();
      setUser(current);
      if (current?.customerId) {
        setTickets(await provider.listSupportTickets({ customerId: current.customerId }));
      } else {
        setTickets([]);
      }
    } catch {
      // Signed out, offline, or the backend is unreachable — the widget stays
      // usable and simply shows the sign-in step.
      setTickets([]);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Poll only while the panel is open: a marketing visitor who never opens it
  // should not be making a request every four seconds.
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [open, refresh]);

  // Keep the panel mounted through its close animation.
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 260);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Opening a thread marks it read.
  useEffect(() => {
    if (!open || view !== "thread" || !activeId) return;
    const ticket = tickets.find((t) => t.id === activeId);
    if (ticket && unreadCount(ticket, "customer") > 0) {
      provider.markTicketRead(activeId, "customer").then(refresh).catch(() => {});
    }
  }, [open, view, activeId, tickets, refresh]);

  const active = tickets.find((t) => t.id === activeId) ?? null;
  const signedIn = user !== null && user.customerId !== null;

  const openWidget = () => {
    setOpen(true);
    setView(signedIn ? (tickets.length > 0 ? "list" : "compose") : "auth");
  };

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => (open ? setOpen(false) : openWidget())}
        className="mk-launcher"
        data-open={open}
        aria-expanded={open}
        aria-label={open ? "Close support" : "Open support"}
      >
        <span className="mk-launcher-icon" data-hide={open}>
          <MessageSquare size={21} aria-hidden="true" />
        </span>
        <span className="mk-launcher-icon" data-hide={!open}>
          <X size={21} aria-hidden="true" />
        </span>
        {unread > 0 && !open && <span className="mk-launcher-badge">{unread}</span>}
        <span className="mk-launcher-ping" aria-hidden="true" />
      </button>

      {mounted && (
        <div ref={panelRef} className="mk-support-panel" data-open={open} role="dialog" aria-label="Support">
          <header className="mk-support-head">
            <div className="flex items-center gap-2.5">
              {view !== "list" && signedIn && (
                <button
                  onClick={() => setView("list")}
                  className="mk-support-back"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={15} />
                </button>
              )}
              <div>
                <p className="mk-support-title">
                  {view === "thread" && active ? active.subject : "Meridian support"}
                </p>
                <p className="mk-support-sub">
                  {view === "thread"
                    ? "A person answers these — usually within the hour."
                    : signedIn
                      ? `Signed in as ${user?.email}`
                      : "Real people, real refunds."}
                </p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="mk-support-back" aria-label="Close support">
              <X size={15} />
            </button>
          </header>

          <div className="mk-support-body">
            {booting ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 size={18} className="mk-spin text-[color:var(--mk-indigo)]" aria-hidden="true" />
              </div>
            ) : !signedIn ? (
              <AuthStep onDone={async () => { await refresh(); setView("compose"); }} />
            ) : view === "compose" ? (
              <ComposeStep
                user={user!}
                onSent={async (id) => {
                  await refresh();
                  setActiveId(id);
                  setView("thread");
                }}
              />
            ) : view === "thread" && active ? (
              <ThreadStep
                ticket={active}
                userName={user?.name ?? "You"}
                onSent={refresh}
              />
            ) : (
              <ListStep
                tickets={tickets}
                onOpen={(id) => {
                  setActiveId(id);
                  setView("thread");
                }}
                onCompose={() => setView("compose")}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ── Steps ────────────────────────────────────────────────────────────────────

function AuthStep({ onDone }: { onDone: () => void | Promise<void> }) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") await provider.signUp({ email, password, name });
      else await provider.signIn({ email, password });
      await onDone();
    } catch (e) {
      // The account was created and is waiting on a click in an inbox. That is
      // not an error, so it does not get the red treatment.
      if (e instanceof EmailConfirmationRequired) {
        setPending(e.email);
      } else {
        setError(
          e instanceof AuthError || e instanceof Error ? e.message : "That did not work. Try again.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <div className="mk-support-pad">
        <div className="mk-support-confirm">
          <span className="mk-support-confirm-icon">
            <MailCheck size={20} aria-hidden="true" />
          </span>
          <p className="mk-support-confirm-title">Check your inbox</p>
          <p className="mk-support-confirm-body">
            We sent a confirmation link to <strong>{pending}</strong>. Open it and you are in —
            it can take a minute to arrive.
          </p>
        </div>
        <button
          onClick={() => {
            setPending(null);
            setMode("signin");
            setPassword("");
          }}
          className="mk-support-primary"
          style={{ animationDelay: "120ms" }}
        >
          I have confirmed — sign in
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mk-support-pad" noValidate>
      <div className="mk-support-hello" style={{ animationDelay: "40ms" }}>
        <span className="mk-support-hello-icon">
          <Sparkles size={15} aria-hidden="true" />
        </span>
        <p>
          {mode === "signup"
            ? "Create an account and we will keep every reply, refund and receipt in one place."
            : "Welcome back — sign in to pick up where you left off."}
        </p>
      </div>

      {mode === "signup" && (
        <Field id="sl-name" label="Your name" value={name} onChange={setName} delay={90} required />
      )}
      <Field id="sl-email" label="Email" type="email" value={email} onChange={setEmail} delay={130} required />
      <Field
        id="sl-password"
        label="Password"
        type="password"
        value={password}
        onChange={setPassword}
        delay={170}
        required
        hint={mode === "signup" ? "At least 8 characters." : undefined}
      />

      {error && <p role="alert" className="mk-support-error">{error}</p>}

      <button type="submit" disabled={busy} className="mk-support-primary" style={{ animationDelay: "210ms" }}>
        {busy ? <Loader2 size={15} className="mk-spin" aria-hidden="true" /> : (
          <>
            {mode === "signup" ? "Create account" : "Sign in"}
            <ChevronRight size={15} aria-hidden="true" />
          </>
        )}
      </button>

      <p className="mk-support-switch" style={{ animationDelay: "250ms" }}>
        {mode === "signup" ? "Already have an account?" : "New here?"}{" "}
        <button type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(null); }}>
          {mode === "signup" ? "Sign in" : "Create one"}
        </button>
      </p>
    </form>
  );
}

function ComposeStep({
  user,
  onSent,
}: {
  user: AppUser;
  onSent: (id: SupportTicketId) => void | Promise<void>;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user.customerId) return;
    setBusy(true);
    setError(null);
    try {
      const ticket = await provider.createSupportTicket({
        customerId: user.customerId,
        subject: subject.trim() || "Support request",
        body: body.trim(),
        authorType: "customer",
        authorName: user.name,
      });
      await onSent(ticket.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That message could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mk-support-pad">
      <div className="mk-support-hello" style={{ animationDelay: "40ms" }}>
        <span className="mk-support-hello-icon">
          <MessageSquare size={15} aria-hidden="true" />
        </span>
        <p>Tell us what you need. Refunds, a charge you do not recognise, anything.</p>
      </div>

      <Field id="sl-subject" label="Subject" value={subject} onChange={setSubject} delay={90} required />

      <label htmlFor="sl-body" className="mk-support-label" style={{ animationDelay: "130ms" }}>
        Message
      </label>
      <textarea
        id="sl-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={5}
        required
        className="mk-support-input mk-support-in"
        style={{ animationDelay: "130ms", resize: "none" }}
      />

      {error && <p role="alert" className="mk-support-error">{error}</p>}

      <button type="submit" disabled={busy} className="mk-support-primary" style={{ animationDelay: "180ms" }}>
        {busy ? <Loader2 size={15} className="mk-spin" aria-hidden="true" /> : (
          <>
            Send message
            <Send size={14} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}

function ListStep({
  tickets,
  onOpen,
  onCompose,
}: {
  tickets: readonly SupportTicket[];
  onOpen: (id: SupportTicketId) => void;
  onCompose: () => void;
}) {
  return (
    <div className="mk-support-pad">
      {tickets.map((ticket, i) => {
        const unread = unreadCount(ticket, "customer");
        const last = ticket.messages[ticket.messages.length - 1];
        return (
          <button
            key={ticket.id}
            onClick={() => onOpen(ticket.id)}
            className="mk-support-row mk-support-in"
            style={{ animationDelay: `${40 + i * 55}ms` }}
          >
            <div className="min-w-0 flex-1">
              <p className="mk-support-row-title">{ticket.subject}</p>
              {last && (
                <p className="mk-support-row-preview">
                  {last.authorType === "customer" ? "You: " : ""}
                  {last.body}
                </p>
              )}
            </div>
            {unread > 0 ? (
              <span className="mk-support-row-badge">{unread}</span>
            ) : (
              <ChevronRight size={15} className="shrink-0 opacity-40" aria-hidden="true" />
            )}
          </button>
        );
      })}

      <button
        onClick={onCompose}
        className="mk-support-primary mk-support-in"
        style={{ animationDelay: `${60 + tickets.length * 55}ms` }}
      >
        New message
        <Send size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function ThreadStep({
  ticket,
  userName,
  onSent,
}: {
  ticket: SupportTicket;
  userName: string;
  onSent: () => void | Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const count = ticket.messages.length;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [count]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      await provider.addTicketMessage(ticket.id, body, userName, "customer");
      setDraft("");
      await onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mk-support-thread">
      <div className="mk-support-scroll">
        {ticket.messages.map((message, i) => {
          const own = message.authorType === "customer";
          return (
            <div
              key={message.id}
              className={`mk-bubble-row ${own ? "is-own" : ""}`}
              // Only the first screenful staggers; later arrivals pop straight in.
              style={{ animationDelay: `${Math.min(i, 6) * 45}ms` }}
            >
              <div className="mk-bubble">
                <p className="mk-bubble-body">{message.body}</p>
                <p className="mk-bubble-time">
                  {new Date(message.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {own && <Check size={11} aria-hidden="true" />}
                </p>
              </div>
            </div>
          );
        })}
        {sending && (
          <div className="mk-bubble-row">
            <div className="mk-bubble mk-typing" aria-label="Sending">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="mk-support-compose">
        {error && <p role="alert" className="mk-support-error mb-2">{error}</p>}
        <div className="flex items-end gap-2">
          <label htmlFor="sl-reply" className="sr-only">Reply</label>
          <textarea
            id="sl-reply"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(e);
              }
            }}
            rows={1}
            placeholder="Write a reply…"
            className="mk-support-input"
            style={{ resize: "none", minHeight: 42 }}
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            className="mk-support-send"
            aria-label="Send"
          >
            {sending ? <Loader2 size={15} className="mk-spin" /> : <Send size={15} />}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
  hint,
  delay = 0,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  hint?: string;
  delay?: number;
}) {
  return (
    <>
      <label htmlFor={id} className="mk-support-label" style={{ animationDelay: `${delay}ms` }}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mk-support-input mk-support-in"
        style={{ animationDelay: `${delay}ms` }}
      />
      {hint && (
        <p className="mk-support-hint" style={{ animationDelay: `${delay}ms` }}>
          {hint}
        </p>
      )}
    </>
  );
}
