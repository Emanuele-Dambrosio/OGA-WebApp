import Link from "next/link";
import { CreateExerciseModal } from "@/components/create-exercise-modal";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home() {
  const exercises = await db.exercise.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          transactions: true,
          nodes: true,
        },
      },
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-end gap-3">
        <CreateExerciseModal />
      </div>

      <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Lista esercizi</h2>
          </div>
          <div className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
            {exercises.length} esercizi
          </div>
        </div>

        {exercises.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
            Nessun esercizio presente. Crea il primo esercizio dal pulsante in alto.
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {exercises.map((exercise) => (
              <Link
                key={exercise.id}
                href={`/exercises/${exercise.id}`}
                className="block rounded-3xl border border-slate-200 bg-slate-50/60 p-5 shadow-sm transition hover:border-slate-300 hover:bg-white"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Esercizio
                    </p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900">{exercise.title}</h3>
                  </div>
                  <div className="rounded-full bg-white px-3 py-2 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                    {exercise._count.transactions} mov.
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {exercise._count.nodes} categorie copiate, {exercise._count.transactions} transazioni.
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
