import Link from "next/link";
import { FlagBadge, StageBadge, WarningList } from "@/components/OrderBadges";
import { TeamHeader } from "@/components/TeamHeader";
import { BackendApiError, fetchTodaysTen } from "@/lib/api";
import { requireTeamSession } from "@/lib/session";
import type { TodaysTenResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TodaysTenPage() {
  await requireTeamSession();

  let data: TodaysTenResponse | null = null;
  let errorMessage: string | null = null;

  try {
    data = await fetchTodaysTen();
  } catch (err) {
    errorMessage =
      err instanceof BackendApiError ? err.message : "Failed to load Today's 10.";
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TeamHeader current="today" today={data?.today} />

      <main className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Today&apos;s 10</h1>
          <p className="mt-1 text-sm text-slate-600">
            Top 10 open orders ranked by earliest urgency date (due date or customer needed-by date).
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          >
            {errorMessage}
          </div>
        ) : data && data.orders.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
            <p className="text-base font-medium text-slate-900">No open orders</p>
            <p className="mt-1 text-sm text-slate-600">
              Every order has been delivered. Nothing needs attention right now.
            </p>
          </div>
        ) : data ? (
          <ol className="space-y-3">
            {data.orders.map((order) => (
              <li
                key={order.reference}
                className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                      {order.rank}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/team/orders/${encodeURIComponent(order.reference)}`}
                          className="text-base font-semibold text-slate-900 underline hover:text-slate-700"
                        >
                          {order.reference}
                        </Link>
                        <span className="text-sm font-medium text-slate-800">
                          {order.customerName}
                        </span>
                        <span className="text-xs text-slate-500">
                          &middot; {order.serviceLabel}
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-medium text-slate-900">
                        {order.pickReason}
                      </p>

                      <p className="mt-1 text-xs text-slate-600">
                        Due: {order.dueDate}
                        {order.neededBy ? ` · Needed by: ${order.neededBy}` : ""}
                        {` · Received: ${order.receivedOn}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StageBadge stage={order.stage} />
                    <FlagBadge flag={order.flag} />
                  </div>
                </div>

                {order.warnings.length > 0 ? (
                  <div className="mt-3 border-t border-slate-100 pt-2.5">
                    <WarningList warnings={order.warnings} />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
      </main>
    </div>
  );
}
