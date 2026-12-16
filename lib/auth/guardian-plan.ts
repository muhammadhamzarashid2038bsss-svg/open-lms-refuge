import type { RoleName } from "./permissions";

export type LinkPlan = "hidden" | "create" | "reactivate" | "already";

/// Decides what a director may do with one parent and one child.
/// The database still checks the same centre again inside the transaction.
export function guardianLinkPlan(input: {
  actorActive: boolean;
  actorRole: RoleName;
  actorCenterId: string;
  parent: { role: RoleName; centerId: string } | null;
  learnerCenterId: string | null;
  existing: "missing" | "active" | "revoked";
}): LinkPlan {
  if (!input.actorActive || input.actorRole !== "CENTER_DIRECTOR") return "hidden";
  if (!input.parent || input.parent.role !== "PARENT") return "hidden";
  if (input.parent.centerId !== input.actorCenterId) return "hidden";
  if (!input.learnerCenterId || input.learnerCenterId !== input.actorCenterId) return "hidden";
  if (input.existing === "active") return "already";
  if (input.existing === "revoked") return "reactivate";
  return "create";
}
