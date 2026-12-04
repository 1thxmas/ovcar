import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

// shadcn's Button API on the kit's one button look (.btn), so tool screens and full pages share it.
const button = cva("btn", {
  variants: {
    variant: { primary: "btn--primary", secondary: "btn--secondary" },
    size: { md: "", sm: "btn--sm" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

export function Button({ className, variant, size, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>) {
  return <button className={cn(button({ variant, size }), "min-h-11 disabled:opacity-60", className)} {...p} />;
}
