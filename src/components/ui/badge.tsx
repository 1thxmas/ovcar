import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "./cn";

const badge = cva("inline-flex items-center gap-1 px-2 py-0.5 text-[13px] font-medium leading-5", {
  variants: {
    tone: {
      neutral: "bg-surface text-foreground",
      ok: "bg-ok text-white",
      bad: "bg-bad text-white",
      outline: "border border-border-strong text-muted-foreground",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...p} />;
}
