"use client";

import { useMemo, useState } from "react";
import type { TableSection } from "@prisma/client";
import { formatCurrencyFromCents } from "@/lib/format";
import {
  buildSnapshots,
  buildValueTree,
  shouldRenderNode,
  sortValueNodes,
  type TransactionWithAllocations,
  type ValueNode,
  type ValueTreeNode,
} from "@/lib/value-table";

type ExerciseNodeRecord = {
  id: string;
  label: string;
  code: string;
  sortOrder: number;
  section: TableSection;
  parentId: string | null;
};

type TransactionRecord = TransactionWithAllocations & {
  date: string;
};

const sectionLabels: Record<TableSection, string> = {
  IMPIEGHI: "Impieghi",
  FONTI: "Fonti",
};

export function LiveTableView({
  nodes,
  transactions,
}: {
  nodes: ExerciseNodeRecord[];
  transactions: TransactionRecord[];
}) {
  const sortedNodes = useMemo(() => sortValueNodes(nodes), [nodes]);
  const tree = useMemo(() => buildValueTree(sortedNodes), [sortedNodes]);
  const { steps, snapshots } = useMemo(() => buildSnapshots(sortedNodes, transactions), [sortedNodes, transactions]);
  const [stepIndex, setStepIndex] = useState(steps.length - 1);
  const currentTotals = useMemo(() => snapshots[stepIndex] ?? {}, [snapshots, stepIndex]);
  const sectionTotals = useMemo(
    () => ({
      IMPIEGHI: tree
        .filter((node) => node.section === "IMPIEGHI")
        .reduce((sum, node) => sum + (currentTotals[node.id] ?? 0), 0),
      FONTI: tree
        .filter((node) => node.section === "FONTI")
        .reduce((sum, node) => sum + (currentTotals[node.id] ?? 0), 0),
    }),
    [currentTotals, tree],
  );

  return (
    <div className="space-y-6">
      {steps.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
            disabled={stepIndex === 0}
            className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Indietro
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              {steps[stepIndex]?.label}
            </p>
            <p className="mt-1 truncate text-base font-semibold text-slate-900">
              {steps[stepIndex]?.description}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setStepIndex((current) => Math.min(steps.length - 1, current + 1))}
            disabled={stepIndex === steps.length - 1}
            className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Avanti
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm text-slate-500">Totale Impieghi</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {formatCurrencyFromCents(sectionTotals.IMPIEGHI)}
          </p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-sm text-slate-500">Totale Fonti</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {formatCurrencyFromCents(sectionTotals.FONTI)}
          </p>
        </div>
      </div>

      <section className="grid gap-6 xl:grid-cols-2">
        {(["IMPIEGHI", "FONTI"] as TableSection[]).map((section) => (
          <div
            key={section}
            className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{sectionLabels[section]}</h2>
                <p className="text-sm text-slate-600">
                  Le categorie radice sono sempre mostrate. Le sottocategorie compaiono quando hanno valore positivo.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {tree.filter((node) => node.section === section).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                  Nessuna categoria presente in questa sezione.
                </div>
              ) : (
                tree
                  .filter((node) => node.section === section)
                  .map((node) => (
                    <LiveNodeCard
                      key={node.id}
                      node={node}
                      totals={currentTotals}
                    />
                  ))
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function LiveNodeCard({
  node,
  totals,
}: {
  node: ValueTreeNode<ValueNode>;
  totals: Record<string, number>;
}) {
  if (!shouldRenderNode(node, totals)) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <p className="shrink-0 text-sm font-semibold text-slate-500">{node.code}</p>
          <h3 className="truncate text-base font-semibold text-slate-900">{node.label}</h3>
        </div>
        <p className="text-base font-semibold text-slate-900">
          {formatCurrencyFromCents(totals[node.id] ?? 0)}
        </p>
      </div>

      {node.children.length > 0 ? (
        <div className="mt-4 space-y-3 border-l border-slate-200 pl-4">
          {node.children.map((child) => (
            <LiveNodeCard key={child.id} node={child} totals={totals} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
