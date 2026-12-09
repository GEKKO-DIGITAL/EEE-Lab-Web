/** Resolve which supervisor id to use when approving a request. */
export function resolveApprovalSupervisorId(
  preferredId: string | null,
  pickedId: string | null | undefined,
): string {
  const id = pickedId ?? preferredId;
  if (!id) throw new Error("supervisor-required");
  return id;
}
