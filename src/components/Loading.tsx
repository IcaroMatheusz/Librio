import { LoaderCircle } from "lucide-react";

export function Loading() {
  return (
    <main role="status" aria-label="Abrindo o Librio" className="flex h-[calc(100dvh-var(--titlebar))] items-center justify-center text-accent-text">
      <LoaderCircle aria-hidden="true" size={28} className="animate-spin" />
    </main>
  );
}
