import type { ReactNode } from "react";

import librioIcon from "../../assets/librio-icon.png";

/** Capa à esquerda, formulário à direita: duas páginas de um livro aberto. */
export function AuthLayout({ art, title, intro, children, footer }: { art: string; title: string; intro?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid h-[calc(100dvh-var(--titlebar))] bg-canvas lg:grid-cols-[minmax(0,1.35fr)_minmax(26rem,1fr)]">
      <img src={art} alt="" className="hidden size-full min-h-0 object-cover object-[68%_center] lg:block" />
      <div className="flex min-h-0 overflow-y-auto px-6 py-8 sm:px-12">
        <div className="m-auto w-full max-w-sm">
          <p className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
            <img src={librioIcon} alt="" className="size-9 rounded-lg" />
            Librio
          </p>
          <h1 className="mt-8 text-3xl font-extrabold tracking-tight">{title}</h1>
          {intro && <p className="mt-2 text-sm leading-relaxed text-mute">{intro}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-7 border-t border-line pt-5 text-sm text-mute">{footer}</div>}
        </div>
      </div>
    </main>
  );
}
