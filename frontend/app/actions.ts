"use server";

import { BackendApiError, lookupCustomerStatus } from "@/lib/api";
import type { CustomerStatusResponse } from "@/lib/types";

export interface CustomerLookupState {
  result: CustomerStatusResponse | null;
  error: string | null;
  submittedReference: string;
  submittedEmail: string;
}

export async function checkCustomerOrderStatusAction(
  _prevState: CustomerLookupState,
  formData: FormData
): Promise<CustomerLookupState> {
  const reference = String(formData.get("reference") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();

  if (!reference || !email) {
    return {
      result: null,
      error: "Enter both your order reference and email address.",
      submittedReference: reference,
      submittedEmail: email,
    };
  }

  try {
    const status = await lookupCustomerStatus({ reference, email });
    return {
      result: status,
      error: null,
      submittedReference: reference,
      submittedEmail: email,
    };
  } catch (err) {
    if (err instanceof BackendApiError) {
      return {
        result: null,
        error: err.message,
        submittedReference: reference,
        submittedEmail: email,
      };
    }
    return {
      result: null,
      error: "Unable to check order status right now. Please try again.",
      submittedReference: reference,
      submittedEmail: email,
    };
  }
}
