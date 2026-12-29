import Link from "next/link";
import { CustomerStatusLookup } from "@/components/CustomerStatusLookup";

export default function CustomerStatusPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
      <div className="mb-6">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          PaperTrail
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Check your document order
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your order reference and the email address used when placing your order.
        </p>
      </div>

      <CustomerStatusLookup />

      <footer className="mt-8 text-center">
        <Link
          href="/team"
          className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
        >
          Operations team sign in
        </Link>
      </footer>
    </main>
  );
}
