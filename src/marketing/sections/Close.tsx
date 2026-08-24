import { useState } from "react";
import { ArrowRight, Check, Mail } from "lucide-react";
import { Logo, MeshBackdrop } from "../art/Artwork";
import { useReveal } from "../lib/motion";

/**
 * Closing call to action and footer.
 *
 * The demo form validates and confirms locally and sends nothing anywhere —
 * this is a portfolio build with no backend, and the note under the form says
 * so rather than implying a request was filed.
 */

const FOOTER_LINKS = [
  {
    heading: "Product",
    items: ["Refund queue", "Analytics", "Audit trail", "Support inbox", "Settings"],
  },
  {
    heading: "Developers",
    items: ["Provider interface", "Webhooks", "Sandbox data", "Status", "Changelog"],
  },
  {
    heading: "Company",
    items: ["About", "Careers", "Press", "Partners", "Contact"],
  },
  {
    heading: "Legal",
    items: ["Terms", "Privacy", "DPA", "Sub-processors", "Security"],
  },
] as const;

function DemoForm() {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError("Enter a work email address.");
      return;
    }
    setError(null);
    setSent(true);
  };

  if (sent) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--mk-mint)]/20">
          <Check size={17} className="text-[color:var(--mk-mint)]" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[14px] font-semibold text-white">Thanks — that would be booked.</p>
          <p className="text-[12px] text-[color:var(--mk-night-muted)]">
            This is a portfolio build, so nothing was actually sent.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="w-full" noValidate>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="demo-email" className="sr-only">
            Work email
          </label>
          <input
            id="demo-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            aria-invalid={error !== null}
            aria-describedby={error ? "demo-email-error" : undefined}
            className="w-full rounded-full border border-white/15 bg-white/[0.06] px-5 py-3.5 text-[14px] text-white placeholder:text-[color:var(--mk-night-muted)] focus:outline-none focus:ring-2 focus:ring-[color:var(--mk-cyan)]"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="demo-company" className="sr-only">
            Company
          </label>
          <input
            id="demo-company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company"
            className="w-full rounded-full border border-white/15 bg-white/[0.06] px-5 py-3.5 text-[14px] text-white placeholder:text-[color:var(--mk-night-muted)] focus:outline-none focus:ring-2 focus:ring-[color:var(--mk-cyan)]"
          />
        </div>
        <button type="submit" className="mk-btn mk-btn-primary justify-center !py-3.5">
          Book a demo <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p id="demo-email-error" role="alert" className="mt-2.5 pl-5 text-[12.5px] text-[#FCA5A5]">
          {error}
        </p>
      )}
      <p className="mt-3 pl-5 text-[12px] text-[color:var(--mk-night-muted)]">
        Portfolio demo — the form validates locally and sends nothing.
      </p>
    </form>
  );
}

export default function Close() {
  const ctaRef = useReveal<HTMLDivElement>();

  return (
    <>
      <section id="contact" data-nav="night" className="mk-night relative isolate overflow-hidden py-20 sm:py-28">
        <MeshBackdrop className="absolute inset-0 -z-10 h-full w-full opacity-40" />

        <div ref={ctaRef} data-reveal className="mx-auto max-w-[var(--mk-shell)] px-5 text-center sm:px-8">
          <h2 className="mk-display mx-auto max-w-[18ch] text-[clamp(2.2rem,5.6vw,3.8rem)]">
            Close the month with
            <span className="mk-gradient-text"> one number.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-[54ch] text-[16px] leading-relaxed text-[color:var(--mk-night-muted)]">
            Bring your refund desk onto a ledger that cannot disagree with itself.
            Twenty minutes with our team and you will see your own volumes modelled.
          </p>

          <div className="mx-auto mt-9 max-w-[680px]">
            <DemoForm />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[12.5px] text-[color:var(--mk-night-muted)]">
            <a href="mailto:hello@meridian.example" className="inline-flex items-center gap-2 hover:text-white">
              <Mail size={14} aria-hidden="true" /> hello@meridian.example
            </a>
            <span>No implementation fee</span>
            <span>Sandbox on day one</span>
          </div>
        </div>
      </section>

      <footer data-nav="night" className="mk-night border-t border-[color:var(--mk-night-line)] py-14">
        <div className="mx-auto max-w-[var(--mk-shell)] px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_2.6fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <Logo className="h-8 w-8" />
                <span className="mk-display text-[19px] text-white">Meridian</span>
              </div>
              <p className="mt-4 max-w-[34ch] text-[13px] leading-relaxed text-[color:var(--mk-night-muted)]">
                The refund and dispute layer for modern commerce. Balances are derived
                from settled records — never stored, never edited.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              {FOOTER_LINKS.map((col) => (
                <div key={col.heading}>
                  <p className="mk-eyebrow text-[color:var(--mk-night-muted)]">{col.heading}</p>
                  <ul className="mt-3.5 space-y-2.5">
                    {col.items.map((item) => (
                      <li key={item}>
                        <span className="cursor-default text-[13px] text-[color:var(--mk-night-muted)] transition-colors hover:text-white">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-[color:var(--mk-night-line)] pt-6 text-[12px] text-[color:var(--mk-night-muted)] sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Meridian Financial Technologies. A portfolio build.</p>
            <p>Meridian is a merchant tool and never custodies customer funds.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
