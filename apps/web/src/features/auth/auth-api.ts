// Sign-in and sign-out are Better Auth's own endpoints under /api/auth (ADR-006), not our /api/v1
// contract, so they use fetch directly. Sign-up is ours: POST /api/v1/sign-up through apiClient.

/** Better Auth answers with its own error body, so only the status is used. */
export class SignInError extends Error {
  constructor(readonly status: number) {
    super(`Sign-in failed with status ${status}`);
    this.name = "SignInError";
  }
}

export async function signIn(input: { email: string; password: string }): Promise<void> {
  const response = await fetch("/api/auth/sign-in/email", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new SignInError(response.status);
}

export async function signOut(): Promise<void> {
  await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
}
