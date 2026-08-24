import { BadgeCheck, Fingerprint, KeyRound, Landmark, Lock, ServerCog } from "lucide-react";
import { GridField, LedgerShield } from "../art/Artwork";
import { useParallax, useRevealGroup } from "../lib/motion";

const CONTROLS = [
  { icon: Landmark, title: "Funds never held", body: "Meridian is a control plane, not a wallet. Money moves between your processor and your customer; we never take custody of it." },
  { icon: Lock, title: "Encrypted end to end", body: "TLS 1.3 in transit, AES-256 at rest, and per-tenant key isolation with automatic rotation." },
  { icon: Fingerprint, title: "SSO and granular roles", body: "SAML and OIDC, with approval limits per reviewer. A support agent can recommend without being able to release funds." },
  { icon: ServerCog, title: "Provider-agnostic", body: "One interface in front of Stripe, Adyen, Checkout.com or your own rails. Switching processors does not rewrite your refund logic." },
  { icon: BadgeCheck, title: "Evidence on demand", body: "Export any entity's full history as a signed CSV or JSON bundle, timestamped and complete." },
  { icon: KeyRound, title: "Least privilege by default", body: "Scoped API keys, IP allowlists, and mandatory reason codes on anything that moves money." },
] as const;

export default function Security() {
  const gridRef = useRevealGroup<HTMLDivElement>();
  const shieldRef = useParallax<HTMLDivElement>(0.07, 0.16);

  return (
    <section id="security" data-nav="night" className="mk-night relative isolate overflow-hidden py-20 sm:py-28">
      <GridField className="absolute inset-0 -z-10 h-full w-full text-white/[0.04]" />
      <div
        className="absolute inset-x-0 top-0 -z-10 h-40"
        style={{ background: "linear-gradient(to bottom, var(--mk-paper), transparent)" }}
        aria-hidden="true"
      />

      <div className="mx-auto grid max-w-[var(--mk-shell)] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative">
          <div
            className="absolute inset-0 -z-10 opacity-70 blur-3xl"
            style={{
              background: "radial-gradient(50% 50% at 50% 50%, rgba(34,211,238,0.22), transparent 70%)",
            }}
          />
          <div ref={shieldRef}>
            <LedgerShield className="mx-auto w-[min(78vw,380px)]" />
          </div>
        </div>

        <div>
          <p className="mk-eyebrow text-[color:var(--mk-cyan)]">Security &amp; compliance</p>
          <h2 className="mk-display mt-3 text-[clamp(2rem,4.4vw,3rem)]">
            Built for the team that
            <br />
            signs off on the money.
          </h2>
          <p className="mt-5 max-w-[54ch] text-[15.5px] leading-relaxed text-[color:var(--mk-night-muted)]">
            Meridian is a merchant tool. It reviews, approves and records refunds on
            your own store — it is not a consumer wallet, and it never custodies
            funds at any point in the flow.
          </p>

          <div ref={gridRef} className="mt-9 grid gap-4 sm:grid-cols-2">
            {CONTROLS.map((c) => (
              <div key={c.title} data-reveal className="mk-card-night p-5">
                <c.icon size={18} className="text-[color:var(--mk-cyan)]" aria-hidden="true" />
                <h3 className="mt-3 text-[14px] font-semibold text-white">{c.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[color:var(--mk-night-muted)]">
                  {c.body}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-2.5">
            {["PCI-DSS Level 1", "SOC 2 Type II", "ISO 27001", "GDPR", "PSD2 SCA"].map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-white/15 px-3.5 py-1.5 text-[11.5px] font-medium text-[color:var(--mk-night-muted)]"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
