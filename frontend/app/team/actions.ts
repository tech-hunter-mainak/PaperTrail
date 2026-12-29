"use server";

import { redirect } from "next/navigation";
import {
  clearTeamSessionCookie,
  setTeamSessionCookie,
  verifyTeamPasscode,
} from "@/lib/session";

export interface LoginFormState {
  error: string | null;
}

export async function loginWithPasscodeAction(
  _prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const rawPasscode = formData.get("passcode");
  if (typeof rawPasscode !== "string" || rawPasscode.length === 0) {
    return { error: "Enter the team passcode." };
  }

  if (!verifyTeamPasscode(rawPasscode)) {
    return { error: "Incorrect passcode." };
  }

  try {
    await setTeamSessionCookie();
  } catch {
    return { error: "Team session is not configured on the server." };
  }

  redirect("/team");
}

export async function logoutTeamAction(): Promise<void> {
  await clearTeamSessionCookie();
  redirect("/team/login");
}
