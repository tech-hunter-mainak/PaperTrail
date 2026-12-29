import Link from "next/link";
import { OrderActionPanel } from "@/components/OrderActionPanel";
import { FlagBadge, StageBadge, WarningList } from "@/components/OrderBadges";
import { TeamHeader } from "@/components/TeamHeader";
import { BackendApiError, fetchOrderDetail } from "@/lib/api";
import { requireTeamSession } from "@/lib/session";
import { STAGE_LABELS, type OrderDetailResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

interface OrderDetailPageProps {
  params: Promise<{ reference: string }>;
}

function formatEventTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export default async function TeamOrderDetailPage({ params }: OrderDetailPageProps) {
  await requireTeamSession();

  const { reference } = await params;

  let data: OrderDetailResponse | null = null;
  let errorMessage: string | null = null;
  let isNotFound = false;

  try {
    data = await fetchOrderDetail(reference);
  } catch (err) {
    if (err instanceof BackendApiError) {
      isNotFound = err.status === 404;
      errorMessage = err.message;
    } else {
      errorMessage = "Failed to load order details.";
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TeamHeader current="detail" today={data?.today} />

      <main className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-4">
          <Link
            href="/team"
            className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
          >
            Back to all orders
          </Link>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-5 text-sm text-red-900"
          >
            <p className="font-semibold">
              {isNotFound ? "Order not found" : "Could not load order"}
            </p>
            <p className="mt-1">{errorMessage}</p>
          </div>
        ) : data ? (
          <div className="space-y-6">
            <section
              aria-labelledby="order-summary-heading"
              className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1
                    id="order-summary-heading"
                    className="text-2xl font-semibold text-slate-900"
                  >
                    {data.order.reference}
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {data.order.customerName} &middot; {data.order.email}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StageBadge stage={data.order.stage} />
                  <FlagBadge flag={data.order.flag} />
                </div>
              </div>

              {data.order.warnings.length > 0 ? (
                <div className="mt-4">
                  <WarningList warnings={data.order.warnings} />
                </div>
              ) : null}

              <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-slate-500 uppercase">Service</dt>
                  <dd className="mt-1 font-medium text-slate-900">{data.order.serviceLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 uppercase">Received on</dt>
                  <dd className="mt-1 font-medium text-slate-900">{data.order.receivedOn}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 uppercase">Due date</dt>
                  <dd className="mt-1 font-medium text-slate-900">{data.order.dueDate}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 uppercase">Stage since</dt>
                  <dd className="mt-1 font-medium text-slate-900">{data.order.stageSince}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 uppercase">Customer needed by</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {data.order.neededBy ?? "Not specified"}
                  </dd>
                </div>
                {data.order.stage === "ON_HOLD" ? (
                  <div>
                    <dt className="text-xs font-medium text-slate-500 uppercase">Held from</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {data.order.heldFrom ? STAGE_LABELS[data.order.heldFrom] : "Unknown"}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {data.order.stage === "ON_HOLD" ? (
                <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  <span className="font-semibold">Hold reason: </span>
                  {data.order.holdReason && data.order.holdReason.trim().length > 0
                    ? data.order.holdReason
                    : "Reason missing"}
                </div>
              ) : null}
            </section>

            <OrderActionPanel
              reference={data.order.reference}
              stage={data.order.stage}
              heldFrom={data.order.heldFrom}
              allowedActions={data.order.allowedActions}
            />

            <section
              aria-labelledby="order-history-heading"
              className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h2 id="order-history-heading" className="text-base font-semibold text-slate-900">
                History (newest first)
              </h2>

              {data.order.events.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">
                  No stage changes recorded yet.
                </p>
              ) : (
                <ol className="mt-4 divide-y divide-slate-200">
                  {data.order.events.map((event) => (
                    <li key={event.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <p className="font-medium text-slate-900">
                          <span className="font-semibold">{event.action}</span>:{" "}
                          {STAGE_LABELS[event.fromStage]} &rarr; {STAGE_LABELS[event.toStage]}
                        </p>
                        <span className="text-xs text-slate-500">
                          {formatEventTimestamp(event.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">By {event.actorName}</p>
                      {event.reason ? (
                        <p className="mt-1 text-sm text-slate-700">Reason: {event.reason}</p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
