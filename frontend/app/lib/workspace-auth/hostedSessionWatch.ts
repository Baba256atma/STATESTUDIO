/**
 * NEM-HOST-02R — distinguish an ended hosted session from a temporary outage.
 *
 * The browser asks the existing principal route. It does not create a session.
 */

export const HOSTED_ACCOUNT_EPOCH_KEY = "nexora.hosted.account-epoch.v1" as const;

export type HostedSessionWatch =
  | Readonly<{ state: "confirmed"; userId: string | null }>
  | Readonly<{ state: "expired" }>
  | Readonly<{ state: "unavailable" }>;

export function publishHostedAccountEpoch(): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(HOSTED_ACCOUNT_EPOCH_KEY, String(Date.now()));
}

export async function readHostedSessionWatch(
  previousUserId: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<HostedSessionWatch> {
  try {
    const response = await fetchImpl("/api/nexora/principal", { cache: "no-store" });
    if (!response.ok) return Object.freeze({ state: "unavailable" });
    const body = await response.json() as { authenticated?: unknown; userId?: unknown };
    if (body.authenticated === true && typeof body.userId === "string" && body.userId.length > 0) {
      return Object.freeze({ state: "confirmed", userId: body.userId });
    }
    if (previousUserId) return Object.freeze({ state: "expired" });
    return Object.freeze({ state: "confirmed", userId: null });
  } catch {
    return Object.freeze({ state: "unavailable" });
  }
}
