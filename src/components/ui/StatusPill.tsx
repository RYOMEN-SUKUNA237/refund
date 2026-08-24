import type { RefundRequestStatus, ChargeStatus, TicketStatus } from "@/lib/providers/types";

type Status = RefundRequestStatus | ChargeStatus | TicketStatus;

const CONFIG: Record<string, { label: string; className: string }> = {
  // Refund statuses
  requested:    { label: "Requested",    className: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800" },
  under_review: { label: "Under Review", className: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800" },
  approved:     { label: "Approved",     className: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800" },
  processing:   { label: "Processing",   className: "bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950 dark:text-violet-300 dark:border-violet-800" },
  succeeded:    { label: "Succeeded",    className: "bg-green-50 text-green-700 border border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800" },
  declined:     { label: "Declined",     className: "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
  failed:       { label: "Failed",       className: "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800" },
  // Charge statuses
  pending:      { label: "Pending",      className: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800" },
  refunded:     { label: "Refunded",     className: "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
  partially_refunded: { label: "Partial Refund", className: "bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800" },
  // Ticket statuses
  open:              { label: "Open",             className: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800" },
  pending_merchant:  { label: "Pending You",      className: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800" },
  pending_customer:  { label: "Pending Customer", className: "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
  resolved:          { label: "Resolved",         className: "bg-green-50 text-green-700 border border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800" },
  closed:            { label: "Closed",           className: "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" },
};

interface Props {
  status: Status;
  size?: "sm" | "md";
}

export default function StatusPill({ status, size = "md" }: Props) {
  const config = CONFIG[status] ?? { label: status, className: "bg-slate-100 text-slate-600 border border-slate-200" };
  const sizeClass = size === "sm"
    ? "text-[11px] px-2 py-0.5"
    : "text-xs px-2.5 py-1";

  return (
    <span className={`inline-flex items-center rounded-full font-medium tabular-nums ${sizeClass} ${config.className}`}>
      {config.label}
    </span>
  );
}
