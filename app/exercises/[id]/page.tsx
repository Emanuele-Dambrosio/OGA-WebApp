import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteExerciseButton } from "@/components/delete-exercise-button";
import { ExercisePeriodBar } from "@/components/exercise-period-bar";
import { LiveTableView } from "@/components/live-table-view";
import { PageShell } from "@/components/page-shell";
import { TransactionManager } from "@/components/transaction-manager";
import { db } from "@/lib/db";
import { resolveSelectedExercisePeriodId } from "@/lib/exercise-period";
import { formatDate } from "@/lib/format";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseOverviewPage(props: PageProps<"/exercises/[id]">) {
  const { id } = await props.params;
  const searchParams = await props.searchParams;
  const selectedView = searchParams.view === "table" ? "table" : "transactions";
  const openComposer = searchParams.new === "1";
  const periodQuery = typeof searchParams.period === "string" ? searchParams.period : undefined;

  const exerciseBase = await db.exercise.findUnique({
    where: { id },
    include: {
      periods: {
        orderBy: { year: "desc" },
        include: { _count: { select: { transactions: true } } },
      },
    },
  });

  if (!exerciseBase) {
    notFound();
  }

  const selectedPeriodId = resolveSelectedExercisePeriodId(exerciseBase.periods, periodQuery);

  const [exerciseNodes, transactions] = await Promise.all([
    db.exerciseNode.findMany({ where: { exerciseId: id } }),
    selectedPeriodId
      ? db.transaction.findMany({
          where: { exerciseId: id, exercisePeriodId: selectedPeriodId },
          orderBy: { sequence: "asc" },
          include: {
            allocations: {
              include: {
                node: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const exercise = {
    ...exerciseBase,
    nodes: exerciseNodes,
    transactions,
  };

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
    kind: transaction.kind,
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

  const periodSummaries = exercise.periods.map((p) => ({
    id: p.id,
    year: p.year,
    status: p.status,
    transactionCount: p._count.transactions,
  }));

  const selectedPeriod = selectedPeriodId
    ? exercise.periods.find((p) => p.id === selectedPeriodId)
    : null;

  const totalTxAllPeriods = exercise.periods.reduce((sum, p) => sum + p._count.transactions, 0);

  const newTransactionHref = selectedPeriodId
    ? `/exercises/${exercise.id}?view=transactions&new=1&period=${selectedPeriodId}`
    : null;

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
              {totalTxAllPeriods} transazioni totali
            </span>
            {selectedPeriod ? (
              <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                Anno {selectedPeriod.year}: {initialTransactions.length} transazioni
              </span>
            ) : null}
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
          {newTransactionHref ? (
            <Link
              href={newTransactionHref}
              className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium !text-white shadow-sm ring-1 ring-slate-900 transition hover:bg-slate-700"
            >
              Nuova transazione
            </Link>
          ) : null}
        </>
      }
    >
      <ExercisePeriodBar
        exerciseId={exercise.id}
        periods={periodSummaries}
        selectedPeriodId={selectedPeriodId}
        currentView={selectedView}
      />

      <section className="mt-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Visualizza esercizio</h2>
            <p className="mt-1 text-sm text-slate-600">
              Scegli se vedere la lista delle transazioni oppure la Tavola dei Valori aggiornata per l&apos;anno
              selezionato.
            </p>
          </div>
          <div className="inline-flex rounded-full bg-slate-100 p-1 ring-1 ring-slate-200">
            <Link
              href={`/exercises/${exercise.id}?view=transactions${selectedPeriodId ? `&period=${selectedPeriodId}` : ""}`}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                selectedView === "transactions"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lista transazioni
            </Link>
            <Link
              href={`/exercises/${exercise.id}?view=table${selectedPeriodId ? `&period=${selectedPeriodId}` : ""}`}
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
          {!selectedPeriodId ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
              Crea un periodo contabile sopra per inserire transazioni e visualizzare la tavola dei valori.
            </div>
          ) : selectedView === "transactions" ? (
            <TransactionManager
              key={`${openComposer ? "new-tx" : "tx-list"}-${selectedPeriodId}`}
              exerciseId={exercise.id}
              exercisePeriodId={selectedPeriodId}
              periodStatus={selectedPeriod?.status ?? "CLOSED"}
              periodYear={selectedPeriod?.year ?? new Date().getFullYear()}
              initialNodes={initialNodes}
              initialTransactions={initialTransactions}
              initialOpenModal={openComposer}
              showCreateButton={false}
            />
          ) : (
            <LiveTableView
              key={`${initialNodes.map((node) => node.id).join("|")}-${selectedPeriodId}`}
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
