import Link from "next/link";
import { redirect } from "next/navigation";
import { PasscodeForm } from "@/components/PasscodeForm";
import { hasValidTeamSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TeamLoginPage() {
  if (await hasValidTeamSession()) {
    redirect("/team");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            PaperTrail Operations
          </p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">Team sign in</h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter the shared team passcode to view and update orders.
          </p>
        </div>

        <PasscodeForm />

        <div className="mt-6 border-t border-slate-100 pt-4 text-center">
          <Link
            href="/"
            className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
          >
            Customer order status lookup
          </Link>
        </div>
      </div>
    </main>
  );
}
