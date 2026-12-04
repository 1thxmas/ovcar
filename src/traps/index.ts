import type { TrapDef } from "./types";
import { trap as t1 } from "./t1";
import { trap as t2 } from "./t2";
import { trap as t3 } from "./t3";
import { trap as t4 } from "./t4";
import { trap as t5 } from "./t5";
import { trap as t6 } from "./t6";
import { trap as t7 } from "./t7";
import { trap as t8 } from "./t8";
import { trap as t9 } from "./t9";

/** Trap number → definition, or null while it is not built. */
export const TRAPS: Record<number, TrapDef | null> = { 1: t1, 2: t2, 3: t3, 4: t4, 5: t5, 6: t6, 7: t7, 8: t8, 9: t9 };
