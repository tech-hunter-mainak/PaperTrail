"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { advanceOrder, BackendApiError, holdOrder, releaseOrder } from "@/lib/api";
import { hasValidTeamSession } from "@/lib/session";
import { STAGE_LABELS, type OrderAction, type Stage } from "@/lib/types";

export interface StageMutationState {
  error: string | null;
  success: string | null;
}

function revalidateOrderViews(reference: string): void {
  revalidatePath("/team");
  revalidatePath(`/team/orders/${encodeURIComponent(reference)}`);
  revalidatePath("/team/today");
}

export async function mutateOrderStageFormAction(
  _prevState: StageMutationState,
  formData: FormData
): Promise<StageMutationState> {
  if (!(await hasValidTeamSession())) {
    redirect("/team/login");
  }

  const intent = String(formData.get("intent") ?? "") as OrderAction;
  const reference = String(formData.get("reference") ?? "").trim();
  const actorName = String(formData.get("actorName") ?? "");
  const expectedStage = String(formData.get("expectedStage") ?? "") as Stage;
  const reason = String(formData.get("reason") ?? "");

  try {
    if (intent === "ADVANCE") {
      const result = await advanceOrder(reference, { actorName, expectedStage });
      revalidateOrderViews(reference);
      return {
        error: null,
        success: `Advanced order to ${STAGE_LABELS[result.order.stage]}.`,
      };
    }

    if (intent === "HOLD") {
      await holdOrder(reference, { actorName, expectedStage, reason });
      revalidateOrderViews(reference);
      return {
        error: null,
        success: "Order placed on hold.",
      };
    }

    if (intent === "RELEASE") {
      const result = await releaseOrder(reference, { actorName, expectedStage });
      revalidateOrderViews(reference);
      return {
        error: null,
        success: `Released hold back to ${STAGE_LABELS[result.order.stage]}.`,
      };
    }

    return { error: "Unknown stage action.", success: null };
  } catch (err) {
    if (err instanceof BackendApiError) {
      revalidateOrderViews(reference);
      return { error: err.message, success: null };
    }
    return { error: "Unexpected error while updating order.", success: null };
  }
}
