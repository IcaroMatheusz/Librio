import { Wizard } from "./Wizard";

export function Loading() {
  return (
    <main role="status" aria-label="Abrindo o Librio" className="flex h-[calc(100dvh-var(--titlebar))] items-center justify-center">
      <Wizard mood="reading" className="enter w-28" />
    </main>
  );
}
