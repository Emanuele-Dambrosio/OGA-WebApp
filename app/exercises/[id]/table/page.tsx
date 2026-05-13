import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveTableView } from "@/components/live-table-view";
import { PageShell } from "@/components/page-shell";
import { db } from "@/lib/db";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ExerciseTablePage(props: PageProps<"/exercises/[id]/table">) {
  const { id } = await props.params;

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

  const nodes = sortValueNodes(exercise.nodes).map((node) => ({
    id: node.id,
    label: node.label,
    code: node.code,
    sortOrder: node.sortOrder,
    section: node.section,
    parentId: node.parentId,
  }));

  const transactions = exercise.transactions.map((transaction) => ({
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
        section: allocation.node.section,
        code: allocation.node.code,
        label: allocation.node.label,
      },
    })),
  }));

  return (
    <PageShell
      title={`Tavola dei Valori · ${exercise.title}`}
      description="La tavola viene calcolata in modo cumulato a partire dalle allocazioni delle transazioni registrate nell'esercizio."
      actions={
        <>
          <Link
            href={`/exercises/${exercise.id}`}
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            Panoramica
          </Link>
          <Link
            href={`/exercises/${exercise.id}/transactions`}
            className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            Transazioni
          </Link>
        </>
      }
    >
      <LiveTableView
        key={nodes.map((node) => node.id).join("|")}
        nodes={nodes}
        transactions={transactions}
      />
    </PageShell>
  );
}
