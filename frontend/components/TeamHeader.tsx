import Link from "next/link";
import { logoutTeamAction } from "@/app/team/actions";

interface TeamHeaderProps {
  current: "orders" | "today" | "detail";
  today?: string;
}

export function TeamHeader({ current, today }: TeamHeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/team" className="text-base font-semibold text-slate-900">
            PaperTrail Team
          </Link>
          <nav aria-label="Team navigation" className="flex items-center gap-2 text-sm">
            <Link
              href="/team"
              className={`rounded-md px-3 py-1.5 font-medium ${
                current === "orders"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Orders
            </Link>
            <Link
              href="/team/today"
              className={`rounded-md px-3 py-1.5 font-medium ${
                current === "today"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Today&apos;s 10
            </Link>
            <Link
              href="/"
              className="rounded-md px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
            >
              Customer view
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 text-sm">
          {today ? (
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              Today: {today}
            </span>
          ) : null}
          <form action={logoutTeamAction}>
            <button
              type="submit"
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
