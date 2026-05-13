import Link from "next/link";
import { notFound } from "next/navigation";
import { ExercisePeriodBar } from "@/components/exercise-period-bar";
import { PageShell } from "@/components/page-shell";
import { TransactionManager } from "@/components/transaction-manager";
import { db } from "@/lib/db";
import { resolveSelectedExercisePeriodId } from "@/lib/exercise-period";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseTransactionsPage(
  props: PageProps<"/exercises/[id]/transactions">,
) {
  const { id } = await props.params;
  const query = await props.searchParams;
  const openComposer = query.new === "1";
  const periodQuery = typeof query.period === "string" ? query.period : undefined;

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

  const initialNodes = sortValueNodes(exerciseNodes).map((node) => ({
    id: node.id,
    label: node.label,
    code: node.code,
    sortOrder: node.sortOrder,
    section: node.section,
    parentId: node.parentId,
  }));

  const initialTransactions = transactions.map((transaction) => ({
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

  const periodSummaries = exerciseBase.periods.map((p) => ({
    id: p.id,
    year: p.year,
    status: p.status,
    transactionCount: p._count.transactions,
  }));

  const selectedPeriod = selectedPeriodId
    ? exerciseBase.periods.find((p) => p.id === selectedPeriodId)
    : null;

  return (
    <PageShell
      title={`Transazioni · ${exerciseBase.title}`}
      description="Inserisci i movimenti del periodo selezionato e assegna ogni totale alle sottocategorie corrette."
      actions={
        <>
          <Link
            href={`/exercises/${exerciseBase.id}${selectedPeriodId ? `?period=${selectedPeriodId}` : ""}`}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Panoramica
          </Link>
          <Link
            href={`/exercises/${exerciseBase.id}/table${selectedPeriodId ? `?period=${selectedPeriodId}` : ""}`}
            className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium !text-white shadow-sm ring-1 ring-slate-900 transition hover:bg-slate-700"
          >
            Tavola dei Valori
          </Link>
        </>
      }
    >
      <ExercisePeriodBar
        exerciseId={exerciseBase.id}
        periods={periodSummaries}
        selectedPeriodId={selectedPeriodId}
        currentView="transactions"
      />
      {!selectedPeriodId ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          Crea un periodo contabile dalla panoramica o dal pannello sopra per lavorare sulle transazioni.
        </div>
      ) : (
        <TransactionManager
          key={`${openComposer ? "new-tx" : "tx-list"}-${selectedPeriodId}`}
          exerciseId={exerciseBase.id}
          exercisePeriodId={selectedPeriodId}
          periodStatus={selectedPeriod?.status ?? "CLOSED"}
          periodYear={selectedPeriod?.year ?? new Date().getFullYear()}
          initialNodes={initialNodes}
          initialTransactions={initialTransactions}
          initialOpenModal={openComposer}
        />
      )}
    </PageShell>
  );
}
