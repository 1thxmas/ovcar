"use client";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";

/** shadcn-style Sheet (the kit styles h2 and bare buttons for its pages, so the title and close carry their own)  on Radix Dialog: a right drawer on desktop, full width on a phone. */
export function Sheet({ open, onOpenChange, title, closeLabel, children }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; closeLabel: string; children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/40" />
        <Dialog.Content data-tour="trap-sheet" className="fixed inset-y-0 right-0 z-[101] flex w-full max-w-xl flex-col bg-background text-foreground shadow-xl outline-none" aria-describedby={undefined}>
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
            <Dialog.Title className="text-lg font-medium" style={{ fontSize: "1.25rem", lineHeight: 1.3, margin: 0, letterSpacing: 0 }}>{title}</Dialog.Title>
            <Dialog.Close className="btn btn--secondary btn--sm min-h-11 shrink-0">{closeLabel}</Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
