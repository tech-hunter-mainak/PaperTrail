import Link from "next/link";
import { FlagBadge, StageBadge, WarningList } from "@/components/OrderBadges";
import { TeamHeader } from "@/components/TeamHeader";
import { BackendApiError, fetchOrders } from "@/lib/api";
import { requireTeamSession } from "@/lib/session";
import { STAGE_LABELS, STAGE_OPTIONS, type OrdersListResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

interface TeamOrdersPageProps {
  searchParams: Promise<{
    stage?: string;
    flag?: string;
  }>;
}

export default async function TeamOrdersPage({ searchParams }: TeamOrdersPageProps) {
  await requireTeamSession();

  const resolvedParams = await searchParams;
  const stageFilter = typeof resolvedParams.stage === "string" ? resolvedParams.stage.trim() : "";
  const flagFilter = typeof resolvedParams.flag === "string" ? resolvedParams.flag.trim() : "";

  let data: OrdersListResponse | null = null;
  let errorMessage: string | null = null;

  try {
    data = await fetchOrders({
      stage: stageFilter || undefined,
      flag: flagFilter || undefined,
    });
  } catch (err) {
    errorMessage =
      err instanceof BackendApiError ? err.message : "Failed to load orders.";
  }

  const hasFilters = Boolean(stageFilter || flagFilter);

  return (
    <div className="min-h-screen bg-slate-50">
      <TeamHeader current="orders" today={data?.today} />

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Orders</h1>
            <p className="mt-1 text-sm text-slate-600">
              Track open and delivered document orders, deadlines, and warnings.
            </p>
          </div>
          {data ? (
            <p className="text-sm font-medium text-slate-700">
              Showing {data.orders.length} {data.orders.length === 1 ? "order" : "orders"}
            </p>
          ) : null}
        </div>

        <form
          method="GET"
          action="/team"
          className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
            <div>
              <label
                htmlFor="stage-filter"
                className="block text-sm font-medium text-slate-800"
              >
                Stage
              </label>
              <select
                id="stage-filter"
                name="stage"
                defaultValue={stageFilter}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">All stages</option>
                {STAGE_OPTIONS.map((stage) => (
                  <option key={stage} value={stage}>
                    {STAGE_LABELS[stage]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="flag-filter"
                className="block text-sm font-medium text-slate-800"
              >
                Urgency flag
              </label>
              <select
                id="flag-filter"
                name="flag"
                defaultValue={flagFilter}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">All flags</option>
                <option value="LATE">Late</option>
                <option value="AT_RISK">At risk</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Apply filters
              </button>
              {hasFilters ? (
                <Link
                  href="/team"
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear
                </Link>
              ) : null}
            </div>
          </div>
        </form>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          >
            {errorMessage}
          </div>
        ) : data && data.orders.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
            <p className="text-base font-medium text-slate-900">No matching orders</p>
            <p className="mt-1 text-sm text-slate-600">
              {hasFilters
                ? "No orders match the selected stage and flag filters."
                : "There are no orders in the database yet."}
            </p>
            {hasFilters ? (
              <div className="mt-4">
                <Link
                  href="/team"
                  className="inline-block rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Reset filters
                </Link>
              </div>
            ) : null}
          </div>
        ) : data ? (
          <>
            {/* Mobile card list */}
            <div className="space-y-3 md:hidden">
              {data.orders.map((order) => (
                <article
                  key={order.reference}
                  className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/team/orders/${encodeURIComponent(order.reference)}`}
                        className="text-base font-semibold text-slate-900 underline"
                      >
                        {order.reference}
                      </Link>
                      <p className="text-sm font-medium text-slate-800">{order.customerName}</p>
                      <p className="text-xs text-slate-500">{order.serviceLabel}</p>
                    </div>
                    <FlagBadge flag={order.flag} />
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <dt className="font-medium text-slate-500">Stage</dt>
                      <dd className="mt-0.5">
                        <StageBadge stage={order.stage} />
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Due date</dt>
                      <dd className="mt-0.5 text-sm font-medium text-slate-800">
                        {order.dueDate}
                      </dd>
                    </div>
                  </dl>

                  {order.warnings.length > 0 ? (
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <WarningList warnings={order.warnings} />
                    </div>
                  ) : null}
                </article>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-xs md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Reference
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Service
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Stage
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Due date
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Flag
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Warnings
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.orders.map((order) => (
                    <tr key={order.reference} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold whitespace-nowrap text-slate-900">
                        <Link
                          href={`/team/orders/${encodeURIComponent(order.reference)}`}
                          className="underline hover:text-slate-700"
                        >
                          {order.reference}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{order.customerName}</div>
                        <div className="text-xs text-slate-500">{order.email}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        {order.serviceLabel}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StageBadge stage={order.stage} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">
                        {order.dueDate}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <FlagBadge flag={order.flag} />
                      </td>
                      <td className="px-4 py-3">
                        <WarningList warnings={order.warnings} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
