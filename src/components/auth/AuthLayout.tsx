import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { BrandLogo } from "../Brand";

/** Capa à esquerda, formulário à direita: duas páginas de um livro aberto. */
export function AuthLayout({ art, artPosition = "68% center", title, intro, children, footer }: { art: string; artPosition?: string; title: string; intro?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid h-[calc(100dvh-var(--titlebar))] bg-canvas lg:grid-cols-[minmax(0,1.35fr)_minmax(26rem,1fr)]">
      <img src={art} alt="" style={{ objectPosition: artPosition }} className="hidden size-full min-h-0 object-cover lg:block" />
      <div className="flex min-h-0 overflow-y-auto px-6 py-8 sm:px-12">
        <div className="m-auto w-full max-w-sm">
          {window.librioDesktop ? (
            <BrandLogo className="h-14 w-auto" />
          ) : (
            <Link to="/" className="inline-block rounded">
              <BrandLogo className="h-14 w-auto" />
            </Link>
          )}
          <h1 className="mt-8 text-3xl font-extrabold tracking-tight">{title}</h1>
          {intro && <p className="mt-2 text-sm leading-relaxed text-mute">{intro}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-7 border-t border-line pt-5 text-sm text-mute">{footer}</div>}
        </div>
      </div>
    </main>
  );
}
