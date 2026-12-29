"use client";

import { useActionState } from "react";
import {
  checkCustomerOrderStatusAction,
  type CustomerLookupState,
} from "@/app/actions";

const initialState: CustomerLookupState = {
  result: null,
  error: null,
  submittedReference: "",
  submittedEmail: "",
};

export function CustomerStatusLookup() {
  const [state, formAction, isPending] = useActionState(
    checkCustomerOrderStatusAction,
    initialState
  );

  return (
    <div className="space-y-6">
      <form
        action={formAction}
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div>
          <label
            htmlFor="customer-reference"
            className="block text-sm font-medium text-slate-800"
          >
            Order reference
          </label>
          <input
            id="customer-reference"
            name="reference"
            type="text"
            required
            defaultValue={state.submittedReference}
            placeholder="e.g. PT-1001"
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-slate-900 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="customer-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email address
          </label>
          <input
            id="customer-email"
            name="email"
            type="email"
            required
            defaultValue={state.submittedEmail}
            placeholder="you@example.com"
            disabled={isPending}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-slate-900 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        {state.error ? (
          <div
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-900"
          >
            {state.error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Checking status..." : "Check order status"}
        </button>
      </form>

      {state.result ? (
        <section
          aria-labelledby="customer-status-heading"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <p className="text-sm font-semibold text-slate-900">{state.result.reference}</p>
            <p className="text-xs font-medium text-slate-600">{state.result.serviceName}</p>
          </div>

          <h2
            id="customer-status-heading"
            className="mt-4 text-lg font-semibold text-slate-900"
          >
            {state.result.statusTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-700">{state.result.statusMessage}</p>
        </section>
      ) : null}
    </div>
  );
}
