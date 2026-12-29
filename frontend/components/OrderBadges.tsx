import { FLAG_LABELS, STAGE_LABELS, type OrderFlag, type Stage } from "@/lib/types";

export function StageBadge({ stage }: { stage: Stage }) {
  const isHold = stage === "ON_HOLD";
  const isDelivered = stage === "DELIVERED";

  const classes = isHold
    ? "border-amber-300 bg-amber-50 text-amber-900"
    : isDelivered
      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
      : "border-slate-300 bg-slate-100 text-slate-800";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

export function FlagBadge({ flag }: { flag: OrderFlag }) {
  if (flag === null) {
    return <span className="text-xs text-slate-500">None (delivered)</span>;
  }

  const styles: Record<Exclude<OrderFlag, null>, string> = {
    LATE: "border-red-300 bg-red-50 text-red-900",
    AT_RISK: "border-amber-300 bg-amber-50 text-amber-900",
    ON_TRACK: "border-emerald-300 bg-emerald-50 text-emerald-900",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${styles[flag]}`}
    >
      Flag: {FLAG_LABELS[flag]}
    </span>
  );
}

export function WarningList({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) {
    return <span className="text-xs text-slate-400">None</span>;
  }

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Order warnings">
      {warnings.map((warning) => (
        <li
          key={warning}
          className="inline-flex items-center rounded-md border border-orange-300 bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-950"
        >
          Warning: {warning}
        </li>
      ))}
    </ul>
  );
}
