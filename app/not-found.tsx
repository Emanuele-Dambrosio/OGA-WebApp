import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">404</p>
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold text-slate-900">Pagina non trovata</h1>
        <p className="text-sm leading-6 text-slate-600">
          L&apos;esercizio o la risorsa richiesta non esiste oppure e&apos; stata rimossa.
        </p>
      </div>
      <Link
        href="/"
        className="rounded-full bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700"
      >
        Torna alla home
      </Link>
    </div>
  );
}
