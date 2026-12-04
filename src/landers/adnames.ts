import { buildAdName } from "@/domain/adname";

/** Editor code for ads the tool plans itself (PLAN D9: {ED} is a two-letter editor code). */
export const TOOL_EDITOR = "OV";

/** The first ad name planned for a lander: script 1, hook 1, version 1, breed token or ALL. */
export function landerAdName(marketCode: string, l: { productCode: string; type: string; breedCode: string | null }): string {
  return buildAdName({ market: marketCode, product: l.productCode, type: l.type, breed: l.breedCode ?? "ALL", script: 1, hook: 1, editor: TOOL_EDITOR, version: 1 });
}
