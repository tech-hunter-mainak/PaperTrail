"use client";

import { useActionState } from "react";
import { loginWithPasscodeAction, type LoginFormState } from "@/app/team/actions";

const initialState: LoginFormState = {
  error: null,
};

export function PasscodeForm() {
  const [state, formAction, isPending] = useActionState(loginWithPasscodeAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label
          htmlFor="passcode"
          className="block text-sm font-medium text-slate-800"
        >
          Team passcode
        </label>
        <input
          id="passcode"
          name="passcode"
          type="password"
          required
          autoComplete="current-password"
          disabled={isPending}
          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-slate-900 focus:outline-none disabled:bg-slate-100"
        />
      </div>

      {state.error ? (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {state.error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Signing in..." : "Continue to team orders"}
      </button>
    </form>
  );
}
