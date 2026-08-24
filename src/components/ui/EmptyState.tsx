import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Rendered under the description — a filter reset, a link, etc. */
  action?: React.ReactNode;
  className?: string;
}

/**
 * The shared "nothing here" panel. Every list in the app routes its empty case
 * through this so a filtered-to-zero table never reads as a broken one.
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-14 text-center ${className}`}>
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
          <Icon size={18} className="text-muted-foreground" aria-hidden="true" />
        </div>
      )}
      <p className="text-[13px] font-semibold text-foreground">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-[12px] text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
