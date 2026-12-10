export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function walletKey(address: string): string {
  return address.trim().toLowerCase();
}
