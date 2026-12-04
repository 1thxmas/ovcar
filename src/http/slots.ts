import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { clicks, slotVersions } from "@/db/schema";

export const SwapInput = z
  .object({
    streamId: z.uuid(),
    slotNo: z.number().int().positive(),
    landerId: z.uuid().nullable().default(null),
    targetPath: z.string().startsWith("/").nullable().default(null),
    at: z.date(),
  })
  .refine((v) => (v.landerId === null) !== (v.targetPath === null), "exactly one of landerId and targetPath");
export type SwapInput = z.input<typeof SwapInput>;

export interface Swapped {
  closedId: string;
  openedId: string;
  version: number;
}

/**
 * Swap what a slot serves. Slot versions are immutable: the open version is closed (valid_to = at)
 * and a new version is inserted. lander_id is never updated, so clicks keyed by slot_version_id keep
 * the lander they actually saw (trap 9).
 */
export async function swapSlot(db: Db, raw: SwapInput): Promise<Swapped> {
  const input = SwapInput.parse(raw);
  return db.transaction(async (tx) => {
    const [open] = await tx
      .select()
      .from(slotVersions)
      .where(and(eq(slotVersions.streamId, input.streamId), eq(slotVersions.slotNo, input.slotNo), isNull(slotVersions.validTo)))
      .orderBy(desc(slotVersions.version))
      .limit(1)
      .for("update");
    if (!open) throw new Error(`no open version for slot ${input.slotNo} of stream ${input.streamId}`);
    await tx.update(slotVersions).set({ validTo: input.at }).where(eq(slotVersions.id, open.id));
    const [next] = await tx
      .insert(slotVersions)
      .values({
        streamId: input.streamId,
        slotNo: input.slotNo,
        version: open.version + 1,
        landerId: input.landerId,
        targetPath: input.targetPath,
        validFrom: input.at,
      })
      .returning({ id: slotVersions.id });
    if (!next) throw new Error("slot version insert returned nothing");
    return { closedId: open.id, openedId: next.id, version: open.version + 1 };
  });
}

/** Clicks per slot version of a stream: the only honest key once a slot has been swapped. */
export async function clicksBySlotVersion(db: Db, streamId: string) {
  return db
    .select({ slotVersionId: slotVersions.id, slotNo: slotVersions.slotNo, version: slotVersions.version, landerId: slotVersions.landerId, clicks: count(clicks.id) })
    .from(slotVersions)
    .leftJoin(clicks, eq(clicks.slotVersionId, slotVersions.id))
    .where(eq(slotVersions.streamId, streamId))
    .groupBy(slotVersions.id)
    .orderBy(asc(slotVersions.slotNo), asc(slotVersions.version));
}
