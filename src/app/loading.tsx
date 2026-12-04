import { sl } from "@/messages/sl";

export default function Loading() {
  return (
    <main className="tool wrap" aria-busy="true">
      <p className="text-muted-foreground" role="status">{sl.states.waking}</p>
      <div className="mt-6 flex flex-col gap-3" aria-hidden="true">
        {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse bg-surface" />)}
      </div>
    </main>
  );
}
