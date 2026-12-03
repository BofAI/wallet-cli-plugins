import type { TypedDataPayload } from "@tron-walletcli/plugin-sdk/domain";

type TypedDataTypes = TypedDataPayload["types"];

function elementType(type: string): string {
  return type.replace(/(\[\d*\])+$/, "");
}

function isReferencedType(types: TypedDataTypes, name: string): boolean {
  return Object.values(types).some((fields) => fields.some((f) => elementType(f.type) === name));
}

// Returns the declared or unique root; callers requiring a signing guard must reject undefined.
export function resolvePrimaryType(
  payload: Pick<TypedDataPayload, "types" | "primaryType">,
): string | undefined {
  if (payload.primaryType !== undefined) return payload.primaryType;
  const roots = Object.keys(payload.types).filter((name) => !isReferencedType(payload.types, name));
  return roots.length === 1 ? roots[0] : undefined;
}
