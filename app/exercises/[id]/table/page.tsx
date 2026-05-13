import Link from "next/link";
import { notFound } from "next/navigation";
import { ExercisePeriodBar } from "@/components/exercise-period-bar";
import { LiveTableView } from "@/components/live-table-view";
import { PageShell } from "@/components/page-shell";
import { db } from "@/lib/db";
import { resolveSelectedExercisePeriodId } from "@/lib/exercise-period";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseTablePage(props: PageProps<"/exercises/[id]/table">) {
  const { id } = await props.params;
  const searchParams = await props.searchParams;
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

  const nodes = sortValueNodes(exerciseNodes).map((node) => ({
    id: node.id,
    label: node.label,
    code: node.code,
    sortOrder: node.sortOrder,
    section: node.section,
    parentId: node.parentId,
  }));

  const transactionPayload = transactions.map((transaction) => ({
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
        section: allocation.node.section,
        code: allocation.node.code,
        label: allocation.node.label,
      },
    })),
  }));

  const periodSummaries = exerciseBase.periods.map((p) => ({
    id: p.id,
    year: p.year,
    status: p.status,
    transactionCount: p._count.transactions,
  }));

  return (
    <PageShell
      title={`Tavola dei Valori · ${exerciseBase.title}`}
      description="La tavola viene calcolata in modo cumulato sul periodo annuale selezionato."
      actions={
        <>
          <Link
            href={`/exercises/${exerciseBase.id}${selectedPeriodId ? `?period=${selectedPeriodId}` : ""}`}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Panoramica
          </Link>
          <Link
            href={`/exercises/${exerciseBase.id}/transactions${selectedPeriodId ? `?period=${selectedPeriodId}` : ""}`}
            className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            Transazioni
          </Link>
        </>
      }
    >
      <ExercisePeriodBar
        exerciseId={exerciseBase.id}
        periods={periodSummaries}
        selectedPeriodId={selectedPeriodId}
        currentView="table"
      />
      {!selectedPeriodId ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          Seleziona o crea un periodo contabile per visualizzare la tavola dei valori.
        </div>
      ) : (
        <div className="mt-6">
          <LiveTableView
            key={`${nodes.map((node) => node.id).join("|")}-${selectedPeriodId}`}
            nodes={nodes}
            transactions={transactionPayload}
          />
        </div>
      )}
    </PageShell>
  );
}
