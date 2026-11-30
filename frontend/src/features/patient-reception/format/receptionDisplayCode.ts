export type ReceptionDisplayCodePrefix = "AP" | "BN";

export function formatReceptionDisplayCode(
  prefix: ReceptionDisplayCodePrefix,
  value: string | null | undefined,
) {
  const code = value?.trim();
  if (!code) return "—";

  const normalized = code.toUpperCase();
  if (normalized.startsWith(`${prefix}-`)) return normalized;

  return `${prefix}-${normalized.slice(0, 8)}`;
}
