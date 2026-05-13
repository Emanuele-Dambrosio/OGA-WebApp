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

function collectParentIds(nodes: ValueTreeNode<ValueNode>[]) {
  const set = new Set<string>();
  const walk = (n: ValueTreeNode<ValueNode>) => {
    if (n.children.length > 0) {
      set.add(n.id);
      for (const child of n.children) {
        walk(child);
      }
    }
  };
  for (const n of nodes) {
    walk(n);
  }
  return set;
}

function appendVisibleRows(
  node: ValueTreeNode<ValueNode>,
  totals: Record<string, number>,
  expandedIds: Set<string>,
  rows: ValueTreeNode<ValueNode>[],
  ancestorsExpanded: boolean,
) {
  if (!shouldRenderNode(node, totals)) {
    return;
  }
  if (!ancestorsExpanded) {
    return;
  }
  rows.push(node);
  const showChildren = node.children.length > 0 && expandedIds.has(node.id);
  for (const child of node.children) {
    appendVisibleRows(child, totals, expandedIds, rows, showChildren);
  }
}

function buildVisibleRowsForSection(
  roots: ValueTreeNode<ValueNode>[],
  totals: Record<string, number>,
  expandedIds: Set<string>,
) {
  const rows: ValueTreeNode<ValueNode>[] = [];
  for (const root of roots) {
    appendVisibleRows(root, totals, expandedIds, rows, true);
  }
  return rows;
}

/** Primo livello del codice (es. "5.1" → "5", "10.2" → "10"). */
function macroCategoryCode(code: string) {
  return code.split(".")[0] ?? code;
}

/** Separazione tratteggiata solo tra macro 4|5 e 9|10 (tavola OGA). */
function isMacroBoundaryDashedTop(prevMacro: string | null, currMacro: string) {
  return (prevMacro === "4" && currMacro === "5") || (prevMacro === "9" && currMacro === "10");
}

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

  const expandableParentIds = useMemo(() => Array.from(collectParentIds(tree)).sort(), [tree]);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(expandableParentIds));

  return (
    <div className="space-y-4">
      {steps.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3 border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm">
          <button
            type="button"
            onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
            disabled={stepIndex === 0}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Indietro
          </button>

          <div className="min-w-0 flex-1 border-x border-slate-200 px-3 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {steps[stepIndex]?.label}
            </p>
            <p className="truncate font-medium text-slate-900">{steps[stepIndex]?.description}</p>
          </div>

          <button
            type="button"
            onClick={() => setStepIndex((current) => Math.min(steps.length - 1, current + 1))}
            disabled={stepIndex === steps.length - 1}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Avanti
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {(["IMPIEGHI", "FONTI"] as TableSection[]).map((section) => {
          const roots = tree.filter((node) => node.section === section);
          const rows = buildVisibleRowsForSection(roots, currentTotals, expandedIds);

          return (
            <div key={section} className="overflow-x-auto border border-slate-300 bg-white shadow-sm">
              <div className="border-b border-slate-300 bg-slate-100 px-3 py-2">
                <h2 className="text-sm font-semibold text-slate-900">{sectionLabels[section]}</h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Vista a griglia: usa la colonna a sinistra per mostrare o nascondere le sottovoci. Le righe con
                  importo zero restano nascoste salvo che una sottovoce abbia valore.
                </p>
              </div>

              {roots.length === 0 ? (
                <div className="p-4 text-sm text-slate-600">Nessuna categoria presente in questa sezione.</div>
              ) : (
                <table className="w-full min-w-[400px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="w-10 border-r border-slate-200 px-0 py-2 text-center" scope="col">
                        <span className="sr-only">Espandi</span>
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2" scope="col">
                        Codice
                      </th>
                      <th className="border-r border-slate-200 px-3 py-2" scope="col">
                        Voce
                      </th>
                      <th className="px-3 py-2 text-right" scope="col">
                        Importo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((node, rowIndex) => {
                      const currMacro = macroCategoryCode(node.code);
                      const prevMacro =
                        rowIndex > 0 ? macroCategoryCode(rows[rowIndex - 1]!.code) : null;
                      const dashedSectionTop = isMacroBoundaryDashedTop(prevMacro, currMacro);

                      return (
                        <LiveTableRow
                          key={node.id}
                          node={node}
                          amountCents={currentTotals[node.id] ?? 0}
                          expanded={expandedIds.has(node.id)}
                          dashedSectionTop={dashedSectionTop}
                          onToggleExpand={() => {
                            setExpandedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(node.id)) {
                                next.delete(node.id);
                              } else {
                                next.add(node.id);
                              }
                              return next;
                            });
                          }}
                        />
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-400 bg-slate-100 font-semibold text-slate-900">
                      <td colSpan={3} className="px-3 py-2">
                        Totale {sectionLabels[section]}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatCurrencyFromCents(sectionTotals[section])}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LiveTableRow({
  node,
  amountCents,
  expanded,
  dashedSectionTop,
  onToggleExpand,
}: {
  node: ValueTreeNode<ValueNode>;
  amountCents: number;
  expanded: boolean;
  dashedSectionTop: boolean;
  onToggleExpand: () => void;
}) {
  const hasChildren = node.children.length > 0;
  const labelIndentPx = 12 + node.depth * 14;
  const topCellClass = dashedSectionTop ? "border-t-2 border-t-dashed border-t-slate-500" : "";

  return (
    <tr className="border-b border-slate-200 odd:bg-white even:bg-slate-50/60 hover:bg-slate-100/80">
      <td
        className={`border-r border-slate-200 px-0 py-1.5 align-middle text-center ${topCellClass}`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            aria-label={expanded ? "Comprimi sottovoci" : "Espandi sottovoci"}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
          >
            <span
              className="inline-block text-xs transition-transform"
              style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
              aria-hidden
            >
              ▶
            </span>
          </button>
        ) : (
          <span className="inline-block h-8 w-8" aria-hidden />
        )}
      </td>
      <td className={`border-r border-slate-200 px-3 py-1.5 align-middle font-mono text-xs font-medium text-slate-700 tabular-nums ${topCellClass}`}>
        {node.code}
      </td>
      <td
        className={`border-r border-slate-200 py-1.5 pr-3 align-middle font-medium text-slate-900 ${topCellClass}`}
        style={{ paddingLeft: labelIndentPx }}
      >
        {node.label}
      </td>
      <td className={`px-3 py-1.5 text-right align-middle font-medium tabular-nums text-slate-900 ${topCellClass}`}>
        {formatCurrencyFromCents(amountCents)}
      </td>
    </tr>
  );
}
