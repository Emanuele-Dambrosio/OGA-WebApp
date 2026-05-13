import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { TransactionManager } from "@/components/transaction-manager";
import { db } from "@/lib/db";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseTransactionsPage(
  props: PageProps<"/exercises/[id]/transactions">,
) {
  const { id } = await props.params;
  const query = await props.searchParams;
  const openComposer = query.new === "1";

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
      title={`Transazioni · ${exercise.title}`}
      description="Inserisci i movimenti dell'esercizio e assegna ogni totale alle sottocategorie corrette."
      actions={
        <>
          <Link
            href={`/exercises/${exercise.id}`}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Panoramica
          </Link>
          <Link
            href={`/exercises/${exercise.id}/table`}
            className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium !text-white shadow-sm ring-1 ring-slate-900 transition hover:bg-slate-700"
          >
            Tavola dei Valori
          </Link>
        </>
      }
    >
      <TransactionManager
        key={openComposer ? "new-tx" : "tx-list"}
        exerciseId={exercise.id}
        initialNodes={initialNodes}
        initialTransactions={initialTransactions}
        initialOpenModal={openComposer}
      />
    </PageShell>
  );
}
