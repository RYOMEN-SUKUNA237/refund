import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { provider, backendName, isSupabaseConfigured, resetLocalData } from "@/lib/providers";
import { SettingsSchema } from "@/lib/schema";
import { REASON_OPTIONS } from "@/lib/reasons";
import { CardSkeleton } from "@/components/ui/LoadingSkeleton";
import { minorToDecimal, decimalToMinor } from "@/lib/utils/money";
import type { Settings } from "@/lib/schema";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Settings, string>>>({});

  useEffect(() => {
    let active = true;
    provider.getSettings().then((s) => {
      if (active) setSettings(s);
    });
    return () => { active = false; };
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    const result = SettingsSchema.safeParse(settings);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof Settings, string>> = {};
      result.error.issues.forEach((e) => {
        const field = e.path[0] as keyof Settings;
        fieldErrors[field] = e.message;
      });
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setSaveError(null);
    setSaving(true);
    try {
      const persisted = await provider.saveSettings(result.data, "Store Team");
      setSettings(persisted);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const toggleReason = (code: string) => {
    setSettings((s) =>
      s === null
        ? s
        : {
            ...s,
            requiredReasonCodes: s.requiredReasonCodes.includes(code as never)
              ? s.requiredReasonCodes.filter((c) => c !== code)
              : [...s.requiredReasonCodes, code as never],
          },
    );
  };

  /** Narrows the nullable settings for every field handler below. */
  const update = (patch: Partial<Settings>) => {
    setSettings((s) => (s === null ? s : { ...s, ...patch }));
  };

  if (settings === null) {
    return (
      <div className="p-6 lg:p-8 max-w-2xl space-y-8">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-2xl space-y-8">
      {/* Refund policy */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <h2 className="text-[14px] font-semibold font-display text-foreground">Refund Policy</h2>

        <div className="space-y-1.5">
          <label htmlFor="refund-window" className="block text-[12px] font-medium text-muted-foreground">
            Refund Window (days)
          </label>
          <input
            id="refund-window"
            type="number"
            min={1}
            max={365}
            value={settings.refundWindowDays}
            onChange={(e) => update({ refundWindowDays: parseInt(e.target.value) || 1 })}
            className="w-40 rounded-lg border border-border bg-background px-3 py-2 text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <p className="text-[11px] text-muted-foreground">Requests older than this many days cannot be approved.</p>
          {errors.refundWindowDays && <p className="text-[12px] text-red-600">{errors.refundWindowDays}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="auto-approve" className="block text-[12px] font-medium text-muted-foreground">
            Auto-Approve Threshold (USD)
          </label>
          <input
            id="auto-approve"
            type="number"
            min={0}
            step={0.01}
            value={minorToDecimal(settings.autoApproveThresholdMinor, "USD")}
            onChange={(e) => update({ autoApproveThresholdMinor: decimalToMinor(parseFloat(e.target.value) || 0, "USD") })}
            className="w-40 rounded-lg border border-border bg-background px-3 py-2 text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <p className="text-[11px] text-muted-foreground">
            Refund requests at or below this amount are automatically approved. Set to $0 to disable.
          </p>
          {errors.autoApproveThresholdMinor && <p className="text-[12px] text-red-600">{errors.autoApproveThresholdMinor}</p>}
        </div>

        <div className="space-y-2">
          <p id="reason-codes-label" className="text-[12px] font-medium text-muted-foreground">
            Required Reason Codes
          </p>
          <p className="text-[11px] text-muted-foreground">Customers must select one of these reasons when submitting a refund request.</p>
          <div className="flex flex-wrap gap-2 mt-2" role="group" aria-labelledby="reason-codes-label">
            {REASON_OPTIONS.map((r) => {
              const active = settings.requiredReasonCodes.includes(r.value as never);
              return (
                <button
                  key={r.value}
                  onClick={() => toggleReason(r.value)}
                  aria-pressed={active}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium border transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-secondary text-secondary-foreground border-border hover:border-primary/40"
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          {settings.requiredReasonCodes.length === 0 && (
            <p className="text-[11px] text-muted-foreground">All reason codes are accepted when none are selected.</p>
          )}
        </div>
      </div>

      {/* Notifications */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="text-[14px] font-semibold font-display text-foreground">Notifications</h2>

        {[
          { key: "notifyOnNewRequest" as const, label: "New refund request submitted" },
          { key: "notifyOnStatusChange" as const, label: "Refund status changes" },
          { key: "notifyOnHighValue" as const, label: "High-value refund requests" },
        ].map(({ key, label }) => (
          <label key={key} className="flex items-center justify-between cursor-pointer">
            <span className="text-[13px] text-foreground">{label}</span>
            <button
              role="switch"
              aria-checked={settings[key]}
              onClick={() => update({ [key]: !settings[key] })}
              className={`relative h-5 w-9 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 ${
                settings[key] ? "bg-primary" : "bg-slate-300 dark:bg-slate-600"
              }`}
            >
              <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                settings[key] ? "translate-x-4" : "translate-x-0"
              }`} />
            </button>
          </label>
        ))}

        {settings.notifyOnHighValue && (
          <div className="space-y-1.5 pl-4 border-l-2 border-primary/20">
            <label htmlFor="high-value" className="block text-[12px] font-medium text-muted-foreground">
              High-Value Threshold (USD)
            </label>
            <input
              id="high-value"
              type="number"
              min={0}
              step={0.01}
              value={minorToDecimal(settings.highValueThresholdMinor, "USD")}
              onChange={(e) => update({ highValueThresholdMinor: decimalToMinor(parseFloat(e.target.value) || 0, "USD") })}
              className="w-40 rounded-lg border border-border bg-background px-3 py-2 text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        )}
      </div>

      {/* Save */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-primary px-5 py-2.5 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save Settings"}
        </button>
        {saved && (
          <div className="flex items-center gap-1.5 text-[13px] text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 size={14} /> Saved
          </div>
        )}
        {saveError && (
          <p role="alert" className="text-[13px] text-red-600 dark:text-red-400">{saveError}</p>
        )}
      </div>

      <DataSource />
    </div>
  );
}

/**
 * Where the data lives, and how to move it.
 *
 * Worth stating plainly on screen: the console and the customer portal read
 * and write through one adapter, and which adapter is chosen by whether the
 * Supabase environment variables are present at build time.
 */
function DataSource() {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="rounded-xl border border-border bg-card p-6 space-y-4">
      <h2 className="text-[14px] font-semibold font-display text-foreground">Data source</h2>

      <div className="flex items-center gap-2.5">
        <span
          className={`h-2 w-2 rounded-full ${isSupabaseConfigured ? "bg-emerald-500" : "bg-amber-500"}`}
          aria-hidden="true"
        />
        <p className="text-[13px] text-foreground">
          {isSupabaseConfigured
            ? "Supabase — records are stored in your hosted database."
            : "This browser — records are stored locally and are not shared between devices."}
        </p>
      </div>

      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        The console and the customer portal both talk to one adapter
        (<code className="font-mono text-[12px]">{backendName}</code>), so anything created on
        either surface is visible to the other. To move to Supabase, run{" "}
        <code className="font-mono text-[12px]">supabase/schema.sql</code> against your project and
        set <code className="font-mono text-[12px]">VITE_SUPABASE_URL</code> and{" "}
        <code className="font-mono text-[12px]">VITE_SUPABASE_ANON_KEY</code>. No screen changes —
        they only ever see the interface.
      </p>

      {!isSupabaseConfigured && (
        <div className="border-t border-border pt-4">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[13px] text-foreground">
                Delete every customer, charge, refund and conversation in this browser?
              </p>
              <button
                onClick={() => {
                  resetLocalData();
                  window.location.reload();
                }}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700"
              >
                Yes, erase everything
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-border px-3.5 py-2 text-[13px] font-medium text-foreground hover:bg-secondary"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="rounded-lg border border-border px-3.5 py-2 text-[13px] font-medium text-foreground hover:bg-secondary"
            >
              Erase local data
            </button>
          )}
        </div>
      )}
    </div>
  );
}
