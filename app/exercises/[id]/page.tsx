import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteExerciseButton } from "@/components/delete-exercise-button";
import { LiveTableView } from "@/components/live-table-view";
import { PageShell } from "@/components/page-shell";
import { TransactionManager } from "@/components/transaction-manager";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseOverviewPage(props: PageProps<"/exercises/[id]">) {
  const { id } = await props.params;
  const searchParams = await props.searchParams;
  const selectedView = searchParams.view === "table" ? "table" : "transactions";
  const openComposer = searchParams.new === "1";

  const exercise = await db.exercise.findUnique({
    where: { id },
    include: {
      nodes: true,
      transactions: {
        orderBy: { sequence: "asc" },
        include: {
          allocations: {
            include: {
              node: true,
            },
          },
        },
      },
    },
  });

  if (!exercise) {
    notFound();
  }

  const initialNodes = sortValueNodes(exercise.nodes).map((node) => ({
    id: node.id,
    label: node.label,
    code: node.code,
    sortOrder: node.sortOrder,
    section: node.section,
    parentId: node.parentId,
  }));

  const initialTransactions = exercise.transactions.map((transaction) => ({
    id: transaction.id,
    sequence: transaction.sequence,
    date: transaction.date.toISOString(),
    description: transaction.description,
    amountCents: transaction.amountCents,
    allocations: transaction.allocations.map((allocation) => ({
      id: allocation.id,
      nodeId: allocation.nodeId,
      amountCents: allocation.amountCents,
      node: {
        id: allocation.node.id,
        label: allocation.node.label,
        code: allocation.node.code,
        section: allocation.node.section,
      },
    })),
  }));

  return (
    <PageShell
      title={exercise.title}
      description={
        <div className="space-y-3">
          <p className="max-w-3xl text-sm leading-6 text-slate-600">
            Panoramica dell&apos;esercizio e accesso rapido a inserimento transazioni e tavola dei valori live.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
              {exercise.transactions.length} transazioni
            </span>
            <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
              Creato il {formatDate(exercise.createdAt)}
            </span>
            {exercise.notes ? (
              <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                Note presenti
              </span>
            ) : null}
          </div>
        </div>
      }
      actions={
        <>
          <DeleteExerciseButton
            exerciseId={exercise.id}
            exerciseTitle={exercise.title}
          />
          <Link
            href={`/exercises/${exercise.id}?view=transactions&new=1`}
            className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium !text-white shadow-sm ring-1 ring-slate-900 transition hover:bg-slate-700"
          >
            Nuova transazione
          </Link>
        </>
      }
    >
      <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Visualizza esercizio</h2>
            <p className="mt-1 text-sm text-slate-600">
              Scegli se vedere la lista delle transazioni oppure la Tavola dei Valori aggiornata.
            </p>
          </div>
          <div className="inline-flex rounded-full bg-slate-100 p-1 ring-1 ring-slate-200">
            <Link
              href={`/exercises/${exercise.id}?view=transactions`}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                selectedView === "transactions"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lista transazioni
            </Link>
            <Link
              href={`/exercises/${exercise.id}?view=table`}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                selectedView === "table"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tavola dei Valori
            </Link>
          </div>
        </div>

        <div className="mt-6">
          {selectedView === "transactions" ? (
            <TransactionManager
              key={openComposer ? "new-tx" : "tx-list"}
              exerciseId={exercise.id}
              initialNodes={initialNodes}
              initialTransactions={initialTransactions}
              initialOpenModal={openComposer}
              showCreateButton={false}
            />
          ) : (
            <LiveTableView
              key={initialNodes.map((node) => node.id).join("|")}
              nodes={initialNodes}
              transactions={initialTransactions}
            />
          )}
        </div>

        {exercise.notes ? (
          <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
            <p className="font-medium text-slate-900">Note</p>
            <p className="mt-2">{exercise.notes}</p>
          </div>
        ) : null}
      </section>
    </PageShell>
  );
}
