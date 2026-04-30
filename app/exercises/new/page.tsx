import Link from "next/link";
import { NewExerciseForm } from "@/components/new-exercise-form";
import { PageShell } from "@/components/page-shell";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewExercisePage() {
  const templateCount = await db.templateNode.count();

  return (
    <PageShell
      title="Nuovo esercizio"
      description="Ogni esercizio riceve una copia indipendente della tavola base corrente, cosi' le modifiche future al modello non alterano i lavori gia' creati."
      actions={
        <Link
          href="/"
          className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
        >
          Torna alla home
        </Link>
      }
    >
      <section className="grid gap-6 lg:grid-cols-[1fr_0.8fr]">
        <NewExerciseForm />

        <aside className="space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Prima di creare</h2>
          <ul className="space-y-3 text-sm leading-6 text-slate-600">
            <li>La tavola base contiene attualmente {templateCount} categorie/sottocategorie.</li>
            <li>Le sezioni Fonti e Impieghi restano sempre disponibili nell&apos;esercizio.</li>
            <li>Le transazioni saranno inserite in ordine cronologico di registrazione.</li>
          </ul>

          {templateCount === 0 ? (
            <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
              Non hai ancora categorie nella tavola base. Configurale prima di creare un esercizio.
            </div>
          ) : null}

          <Link
            href="/settings/value-table"
            className="inline-flex rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            Apri tavola base
          </Link>
        </aside>
      </section>
    </PageShell>
  );
}
