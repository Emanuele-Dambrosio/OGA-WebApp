import type { ReactNode } from "react";

type PageShellProps = {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Se true, non mostra il blocco header (card) in cima — solo margini e contenuto. */
  hideHeader?: boolean;
};

export function PageShell({
  title,
  description,
  actions,
  children,
  hideHeader = false,
}: PageShellProps) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {!hideHeader ? (
        <header className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            {title ? (
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{title}</h1>
            ) : null}
            {description ? (
              <div className="max-w-3xl text-sm leading-6 text-slate-600">{description}</div>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-3">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </div>
  );
}
