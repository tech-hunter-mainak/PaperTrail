"use client";

import { useActionState, useState } from "react";
import {
  mutateOrderStageFormAction,
  type StageMutationState,
} from "@/app/team/orders/[reference]/actions";
import { STAGE_LABELS, type OrderAction, type Stage } from "@/lib/types";

interface OrderActionPanelProps {
  reference: string;
  stage: Stage;
  heldFrom: Stage | null;
  allowedActions: OrderAction[];
}

const initialState: StageMutationState = {
  error: null,
  success: null,
};

export function OrderActionPanel({
  reference,
  stage,
  heldFrom,
  allowedActions,
}: OrderActionPanelProps) {
  const [actorName, setActorName] = useState("");
  const [holdReason, setHoldReason] = useState("");

  const [state, formAction, isPending] = useActionState(
    mutateOrderStageFormAction,
    initialState
  );

  const canAdvance = allowedActions.includes("ADVANCE");
  const canHold = allowedActions.includes("HOLD");
  const canRelease = allowedActions.includes("RELEASE");

  return (
    <section
      aria-labelledby="order-actions-heading"
      className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
    >
      <h2 id="order-actions-heading" className="text-base font-semibold text-slate-900">
        Update order stage
      </h2>

      {state.error ? (
        <div
          role="alert"
          className="mt-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {state.error}
        </div>
      ) : null}

      {state.success ? (
        <div
          role="status"
          className="mt-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {state.success}
        </div>
      ) : null}

      {allowedActions.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          This order has been delivered. No further stage changes are available.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          <div>
            <label
              htmlFor="staff-actor-name"
              className="block text-sm font-medium text-slate-800"
            >
              Staff name (recorded in history)
            </label>
            <input
              id="staff-actor-name"
              type="text"
              value={actorName}
              onChange={(event) => setActorName(event.target.value)}
              placeholder="e.g. Asha Patel"
              disabled={isPending}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-slate-900 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          {canAdvance ? (
            <form action={formAction} className="border-t border-slate-100 pt-4">
              <input type="hidden" name="intent" value="ADVANCE" />
              <input type="hidden" name="reference" value={reference} />
              <input type="hidden" name="expectedStage" value={stage} />
              <input type="hidden" name="actorName" value={actorName} />
              <button
                type="submit"
                disabled={isPending}
                className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isPending ? "Saving..." : "Advance to next stage"}
              </button>
            </form>
          ) : null}

          {canHold ? (
            <form action={formAction} className="space-y-3 border-t border-slate-100 pt-4">
              <input type="hidden" name="intent" value="HOLD" />
              <input type="hidden" name="reference" value={reference} />
              <input type="hidden" name="expectedStage" value={stage} />
              <input type="hidden" name="actorName" value={actorName} />

              <div>
                <label
                  htmlFor="hold-reason"
                  className="block text-sm font-medium text-slate-800"
                >
                  Hold reason
                </label>
                <textarea
                  id="hold-reason"
                  name="reason"
                  rows={2}
                  value={holdReason}
                  onChange={(event) => setHoldReason(event.target.value)}
                  placeholder="Explain why this order is paused"
                  disabled={isPending}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-slate-900 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="w-full rounded-md border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-950 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isPending ? "Saving..." : "Place on hold"}
              </button>
            </form>
          ) : null}

          {canRelease ? (
            <form action={formAction} className="border-t border-slate-100 pt-4">
              <input type="hidden" name="intent" value="RELEASE" />
              <input type="hidden" name="reference" value={reference} />
              <input type="hidden" name="expectedStage" value={stage} />
              <input type="hidden" name="actorName" value={actorName} />
              <button
                type="submit"
                disabled={isPending}
                className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isPending
                  ? "Saving..."
                  : heldFrom
                    ? `Release hold (return to ${STAGE_LABELS[heldFrom]})`
                    : "Release hold"}
              </button>
            </form>
          ) : null}
        </div>
      )}
    </section>
  );
}
