"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { TableSection, TransactionKind } from "@prisma/client";
import {
  formatCentsForInput,
  formatCurrencyFromCents,
  formatCurrencyInput,
  formatDate,
  toCents,
  toDateTimeLocalValue,
} from "@/lib/format";
import {
  buildSnapshots,
  buildValueTree,
  getLeafNodeIds,
  sortValueNodes,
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

type TransactionRecord = {
  id: string;
  sequence: number;
  kind: TransactionKind;
  date: string;
  description: string;
  amountCents: number;
  allocations: Array<{
    id: string;
    nodeId: string;
    amountCents: number;
    node: {
      id: string;
      label: string;
      code: string;
      section: TableSection;
    };
  }>;
};

type TransactionFormState = {
  date: string;
  description: string;
  amount: string;
  /** Importi di ripartizione per categorie foglia (id nodo → stringa formattata). */
  fontiLeafAmounts: Record<string, string>;
  impieghiLeafAmounts: Record<string, string>;
};

const emptyTransactionForm = (): TransactionFormState => ({
  date: toDateTimeLocalValue(new Date()),
  description: "",
  amount: "",
  fontiLeafAmounts: {},
  impieghiLeafAmounts: {},
});

function collectParentIdsForTree(roots: ValueTreeNode<ValueNode>[]) {
  const set = new Set<string>();
  const walk = (n: ValueTreeNode<ValueNode>) => {
    if (n.children.length > 0) {
      set.add(n.id);
      for (const child of n.children) {
        walk(child);
      }
    }
  };
  for (const n of roots) {
    walk(n);
  }
  return set;
}

function flattenVisibleTree(roots: ValueTreeNode<ValueNode>[], expandedIds: Set<string>) {
  const rows: ValueTreeNode<ValueNode>[] = [];
  const walk = (n: ValueTreeNode<ValueNode>) => {
    rows.push(n);
    if (n.children.length > 0 && expandedIds.has(n.id)) {
      for (const child of n.children) {
        walk(child);
      }
    }
  };
  for (const root of roots) {
    walk(root);
  }
  return rows;
}

function macroCategoryCode(code: string) {
  return code.split(".")[0] ?? code;
}

function isMacroBoundaryDashedTop(prevMacro: string | null, currMacro: string) {
  return (prevMacro === "4" && currMacro === "5") || (prevMacro === "9" && currMacro === "10");
}

export function TransactionManager({
  exerciseId,
  exercisePeriodId,
  periodStatus,
  periodYear,
  initialNodes,
  initialTransactions,
  initialOpenModal = false,
  showCreateButton = true,
}: {
  exerciseId: string;
  exercisePeriodId: string;
  periodStatus: "OPEN" | "CLOSED";
  periodYear: number;
  initialNodes: ExerciseNodeRecord[];
  initialTransactions: TransactionRecord[];
  initialOpenModal?: boolean;
  showCreateButton?: boolean;
}) {
  const sortedNodes = useMemo(() => sortValueNodes(initialNodes), [initialNodes]);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [form, setForm] = useState<TransactionFormState>(emptyTransactionForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(initialOpenModal);
  const [selectedTransaction, setSelectedTransaction] = useState<TransactionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dateSortDirection, setDateSortDirection] = useState<"desc" | "asc">("desc");

  const leafIdsBySection = useMemo(
    () => ({
      IMPIEGHI: new Set(getLeafNodeIds(sortedNodes, "IMPIEGHI")),
      FONTI: new Set(getLeafNodeIds(sortedNodes, "FONTI")),
    }),
    [sortedNodes],
  );

  const leafOptionsBySection = useMemo(
    () => ({
      FONTI: sortedNodes.filter((node) => leafIdsBySection.FONTI.has(node.id)),
      IMPIEGHI: sortedNodes.filter((node) => leafIdsBySection.IMPIEGHI.has(node.id)),
    }),
    [leafIdsBySection, sortedNodes],
  );

  const treeBySection = useMemo(
    () => ({
      FONTI: buildValueTree(sortedNodes.filter((node) => node.section === "FONTI")),
      IMPIEGHI: buildValueTree(sortedNodes.filter((node) => node.section === "IMPIEGHI")),
    }),
    [sortedNodes],
  );

  const [expandedIdsBySection, setExpandedIdsBySection] = useState(() => ({
    FONTI: collectParentIdsForTree(treeBySection.FONTI),
    IMPIEGHI: collectParentIdsForTree(treeBySection.IMPIEGHI),
  }));

  const totals = useMemo(
    () => ({
      FONTI: leafOptionsBySection.FONTI.reduce((sum, node) => {
        const cents = toCents(form.fontiLeafAmounts[node.id] ?? "");
        return sum + (Number.isNaN(cents) ? 0 : cents);
      }, 0),
      IMPIEGHI: leafOptionsBySection.IMPIEGHI.reduce((sum, node) => {
        const cents = toCents(form.impieghiLeafAmounts[node.id] ?? "");
        return sum + (Number.isNaN(cents) ? 0 : cents);
      }, 0),
    }),
    [form.fontiLeafAmounts, form.impieghiLeafAmounts, leafOptionsBySection],
  );

  const latestSnapshot = useMemo(() => {
    const snapshotInput = transactions.map((transaction) => ({
      id: transaction.id,
      sequence: transaction.sequence,
      kind: transaction.kind,
      date: transaction.date,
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

    const snapshotResult = buildSnapshots(sortedNodes, snapshotInput);
    return snapshotResult.snapshots[snapshotResult.snapshots.length - 1] ?? {};
  }, [sortedNodes, transactions]);

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((left, right) => {
      const leftTime = new Date(left.date).getTime();
      const rightTime = new Date(right.date).getTime();

      return dateSortDirection === "desc" ? rightTime - leftTime : leftTime - rightTime;
    });
  }, [dateSortDirection, transactions]);

  const openCreateModal = useCallback(() => {
    setForm(emptyTransactionForm());
    setEditingId(null);
    setError(null);
    setExpandedIdsBySection({
      FONTI: collectParentIdsForTree(treeBySection.FONTI),
      IMPIEGHI: collectParentIdsForTree(treeBySection.IMPIEGHI),
    });
    setIsModalOpen(true);
  }, [treeBySection]);

  function resetForm() {
    setForm(emptyTransactionForm());
    setEditingId(null);
    setError(null);
    setIsModalOpen(false);
    setExpandedIdsBySection({ FONTI: new Set(), IMPIEGHI: new Set() });
  }

  function toggleExpandSection(section: TableSection, nodeId: string) {
    setExpandedIdsBySection((prev) => {
      const nextSet = new Set(prev[section]);
      if (nextSet.has(nodeId)) {
        nextSet.delete(nodeId);
      } else {
        nextSet.add(nodeId);
      }
      return { ...prev, [section]: nextSet };
    });
  }

  useEffect(() => {
    if (!isModalOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isModalOpen]);

  async function refreshTransactions() {
    const response = await fetch(
      `/api/exercises/${exerciseId}/transactions?periodId=${encodeURIComponent(exercisePeriodId)}`,
    );
    const payload = (await response.json()) as {
      transactions?: TransactionRecord[];
      error?: string;
    };

    if (!response.ok || !payload.transactions) {
      setError(payload.error ?? "Impossibile ricaricare le transazioni.");
      return;
    }

    setTransactions(payload.transactions);
  }

  function updateLeafAmount(section: TableSection, nodeId: string, value: string) {
    setForm((current) =>
      section === "FONTI"
        ? {
            ...current,
            fontiLeafAmounts: {
              ...current.fontiLeafAmounts,
              [nodeId]: formatCurrencyInput(value),
            },
          }
        : {
            ...current,
            impieghiLeafAmounts: {
              ...current.impieghiLeafAmounts,
              [nodeId]: formatCurrencyInput(value),
            },
          },
    );
  }

  function parseLeafAllocations(
    section: TableSection,
    map: Record<string, string>,
  ): { ok: true; allocations: { nodeId: string; amountCents: number }[] } | { ok: false; message: string } {
    const leafIds = leafIdsBySection[section];
    const allocations: { nodeId: string; amountCents: number }[] = [];

    for (const node of sortedNodes) {
      if (!leafIds.has(node.id) || node.section !== section) {
        continue;
      }
      const raw = map[node.id];
      if (!raw?.trim()) {
        continue;
      }
      const amountCents = toCents(raw);
      if (Number.isNaN(amountCents)) {
        return {
          ok: false,
          message: `Importo non valido per la voce ${node.code} (${section === "FONTI" ? "Fonti" : "Impieghi"}).`,
        };
      }
      if (amountCents === 0) {
        continue;
      }
      allocations.push({ nodeId: node.id, amountCents });
    }

    return { ok: true, allocations };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const fontiResult = parseLeafAllocations("FONTI", form.fontiLeafAmounts);
    if (!fontiResult.ok) {
      setError(fontiResult.message);
      return;
    }
    const impieghiResult = parseLeafAllocations("IMPIEGHI", form.impieghiLeafAmounts);
    if (!impieghiResult.ok) {
      setError(impieghiResult.message);
      return;
    }

    const fontiAllocations = fontiResult.allocations;
    const impieghiAllocations = impieghiResult.allocations;
    const amountCents = toCents(form.amount);

    if (Number.isNaN(amountCents) || amountCents <= 0) {
      setError("Inserisci un valore valido per la transazione.");
      return;
    }

    if (fontiAllocations.length + impieghiAllocations.length === 0) {
      setError("Inserisci almeno una categoria per la transazione.");
      return;
    }

    const validateDuplicates = (allocations: typeof fontiAllocations) => {
      const duplicatedIds = new Set<string>();
      for (const allocation of allocations) {
        if (duplicatedIds.has(allocation.nodeId)) {
          return false;
        }
        duplicatedIds.add(allocation.nodeId);
      }
      return true;
    };

    if (!validateDuplicates(fontiAllocations) || !validateDuplicates(impieghiAllocations)) {
      setError("Ogni sottocategoria puo' apparire una sola volta per sezione.");
      return;
    }

    const movementBuckets = [
      fontiAllocations
        .filter((allocation) => allocation.amountCents > 0)
        .reduce((sum, allocation) => sum + allocation.amountCents, 0),
      fontiAllocations
        .filter((allocation) => allocation.amountCents < 0)
        .reduce((sum, allocation) => sum + Math.abs(allocation.amountCents), 0),
      impieghiAllocations
        .filter((allocation) => allocation.amountCents > 0)
        .reduce((sum, allocation) => sum + allocation.amountCents, 0),
      impieghiAllocations
        .filter((allocation) => allocation.amountCents < 0)
        .reduce((sum, allocation) => sum + Math.abs(allocation.amountCents), 0),
    ].filter((bucket) => bucket > 0);

    if (movementBuckets.length === 0) {
      setError("Gli importi delle categorie devono essere diversi da zero.");
      return;
    }

    if (!movementBuckets.every((bucket) => bucket === amountCents)) {
      setError(
        "Il valore della transazione deve coincidere con ogni gruppo di aumenti o diminuzioni coinvolto nella categorizzazione.",
      );
      return;
    }

    const existingKind = editingId
      ? transactions.find((transaction) => transaction.id === editingId)?.kind
      : undefined;
    if (editingId && !existingKind) {
      setError("Transazione non trovata.");
      return;
    }

    const kind: TransactionKind =
      editingId && existingKind ? existingKind : periodStatus === "OPEN" ? "ORDINARY" : "ADJUSTMENT";

    setIsSubmitting(true);

    try {
      const response = await fetch(
        editingId ? `/api/transactions/${editingId}` : `/api/exercises/${exerciseId}/transactions`,
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            exercisePeriodId,
            kind,
            date: form.date,
            description: form.description,
            amountCents,
            fontiAllocations,
            impieghiAllocations,
          }),
        },
      );

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Salvataggio non riuscito.");
        return;
      }

      await refreshTransactions();
      resetForm();
    } catch {
      setError("Si e' verificato un problema durante il salvataggio della transazione.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function startEdit(transaction: TransactionRecord) {
    const fontiLeafAmounts: Record<string, string> = {};
    for (const allocation of transaction.allocations.filter((a) => a.node.section === "FONTI")) {
      fontiLeafAmounts[allocation.nodeId] = formatCentsForInput(allocation.amountCents);
    }
    const impieghiLeafAmounts: Record<string, string> = {};
    for (const allocation of transaction.allocations.filter((a) => a.node.section === "IMPIEGHI")) {
      impieghiLeafAmounts[allocation.nodeId] = formatCentsForInput(allocation.amountCents);
    }

    setEditingId(transaction.id);
    setForm({
      date: toDateTimeLocalValue(transaction.date),
      description: transaction.description,
      amount: formatCentsForInput(transaction.amountCents),
      fontiLeafAmounts,
      impieghiLeafAmounts,
    });
    setExpandedIdsBySection({
      FONTI: collectParentIdsForTree(treeBySection.FONTI),
      IMPIEGHI: collectParentIdsForTree(treeBySection.IMPIEGHI),
    });
    setError(null);
    setIsModalOpen(true);
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm("Eliminare questa transazione?");
    if (!confirmed) {
      return;
    }

    setError(null);

    try {
      const response = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Eliminazione non riuscita.");
        return;
      }

      await refreshTransactions();
      if (editingId === id) {
        resetForm();
      }
    } catch {
      setError("Si e' verificato un problema durante l'eliminazione.");
    }
  }

  return (
    <>
      <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Transazioni inserite</h2>
            <p className="text-sm text-slate-600">
              Anno contabile {periodYear}
              {periodStatus === "CLOSED"
                ? " · periodo chiuso: puoi aggiungere solo registrazioni di assestamento."
                : " · periodo aperto: transazioni ordinarie."}
              {" "}L&apos;ordine nella tavola dei valori segue il progressivo del periodo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
              {transactions.length} transazioni
            </p>
            {showCreateButton ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
              >
                Nuova transazione
              </button>
            ) : null}
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
            Nessuna transazione registrata per questo esercizio.
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full border-separate border-spacing-0">
              <thead>
                <tr className="bg-slate-50 text-left">
                  <th className="px-4 py-3 text-sm font-semibold text-slate-700">
                    <button
                      type="button"
                      onClick={() =>
                        setDateSortDirection((current) => (current === "desc" ? "asc" : "desc"))
                      }
                      className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 transition hover:text-slate-900"
                    >
                      <span>Istante</span>
                      <span className="text-slate-400">
                        {dateSortDirection === "desc" ? "↓" : "↑"}
                      </span>
                    </button>
                  </th>
                  <th className="px-4 py-3 text-sm font-semibold text-slate-700">Descrizione</th>
                  <th className="px-4 py-3 text-sm font-semibold text-slate-700">Valore</th>
                  <th className="px-4 py-3 text-sm font-semibold text-slate-700">Azioni</th>
                </tr>
              </thead>
              <tbody>
                {sortedTransactions.map((transaction) => {
                  const ordinaryLocked = periodStatus === "CLOSED" && transaction.kind === "ORDINARY";
                  return (
                    <tr key={transaction.id} className="border-t border-slate-200">
                    <td className="px-4 py-4 text-sm text-slate-700 whitespace-nowrap">
                      {formatDate(transaction.date)}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-900">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>{transaction.description}</span>
                        {transaction.kind === "ADJUSTMENT" ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
                            Assestamento
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrencyFromCents(transaction.amountCents)}
                    </td>
                    <td className="px-4 py-4 text-sm">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTransaction(transaction)}
                          aria-label={`Dettaglio ripartizione ${transaction.description}`}
                          title="Dettaglio ripartizione"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 10v6" />
                            <path d="M12 7h.01" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(transaction)}
                          disabled={ordinaryLocked}
                          aria-label={`Modifica ${transaction.description}`}
                          title={
                            ordinaryLocked
                              ? "Non modificabile dopo la chiusura del periodo"
                              : "Modifica"
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M12 20h9" />
                            <path d="m16.5 3.5 4 4L7 21H3v-4z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(transaction.id)}
                          disabled={ordinaryLocked}
                          aria-label={`Elimina ${transaction.description}`}
                          title={
                            ordinaryLocked
                              ? "Non eliminabile dopo la chiusura del periodo"
                              : "Elimina"
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4h8v2" />
                            <path d="M19 6l-1 14H6L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {selectedTransaction ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transaction-detail-title"
          onClick={() => setSelectedTransaction(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl ring-1 ring-slate-200"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 id="transaction-detail-title" className="text-2xl font-semibold text-slate-900">
                  Ripartizione transazione
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  {selectedTransaction.description} · {formatDate(selectedTransaction.date)}
                  {selectedTransaction.kind === "ADJUSTMENT" ? " · Assestamento" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransaction(null)}
                className="rounded-full bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
              >
                Chiudi
              </button>
            </div>

            <div className="mt-6 space-y-4">
              {(["FONTI", "IMPIEGHI"] as TableSection[]).map((section) => {
                const sectionAllocations = selectedTransaction.allocations.filter(
                  (allocation) => allocation.node.section === section,
                );

                return (
                  <section key={section} className="rounded-2xl bg-slate-50 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-slate-900">
                        {section === "FONTI" ? "Fonti" : "Impieghi"}
                      </h3>
                      <span className="rounded-full bg-white px-3 py-2 text-sm font-medium text-slate-700">
                        {formatCurrencyFromCents(
                          sectionAllocations.reduce((sum, allocation) => sum + allocation.amountCents, 0),
                        )}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {sectionAllocations.map((allocation) => (
                        <div
                          key={allocation.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm"
                        >
                          <span className="text-slate-700">
                            {allocation.node.code} - {allocation.node.label}
                          </span>
                          <span className="font-medium text-slate-900">
                            {formatCurrencyFromCents(allocation.amountCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transaction-modal-title"
          onClick={resetForm}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl ring-1 ring-slate-200"
            onClick={(event) => event.stopPropagation()}
          >
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 id="transaction-modal-title" className="text-2xl font-semibold text-slate-900">
                    {editingId ? "Modifica transazione" : "Nuova transazione"}
                  </h2>
                  <p className="text-sm leading-6 text-slate-600">
                    Anno contabile {periodYear}: la data deve essere nello stesso anno.
                    {periodStatus === "CLOSED" && !editingId
                      ? " Il periodo e' chiuso: questa registrazione e' di assestamento o rettifica."
                      : null}{" "}
                    Inserisci importo totale e descrizione; poi ripartisci su Fonti e Impieghi (solo voci foglia).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-full bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
                >
                  Chiudi
                </button>
              </div>

              <div className="grid gap-5 md:grid-cols-[220px_220px_minmax(0,1fr)]">
                <div className="space-y-2">
                  <label htmlFor="transaction-date" className="text-sm font-medium text-slate-700">
                    Data e ora
                  </label>
                  <input
                    id="transaction-date"
                    type="datetime-local"
                    value={form.date}
                    onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="transaction-amount" className="text-sm font-medium text-slate-700">
                    Valore
                  </label>
                  <input
                    id="transaction-amount"
                    inputMode="decimal"
                    value={form.amount}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        amount: formatCurrencyInput(event.target.value),
                      }))
                    }
                    placeholder="1.000,00"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="transaction-description" className="text-sm font-medium text-slate-700">
                    Descrizione
                  </label>
                  <input
                    id="transaction-description"
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                    placeholder="Versamento iniziale soci"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-5">
                {(["FONTI", "IMPIEGHI"] as TableSection[]).map((section) => {
                  const roots = treeBySection[section];
                  const expanded = expandedIdsBySection[section];
                  const total = totals[section];
                  const amountMap = section === "FONTI" ? form.fontiLeafAmounts : form.impieghiLeafAmounts;

                  return (
                    <div key={section} className="space-y-3 rounded-3xl border border-slate-200 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {section === "FONTI" ? "Fonti" : "Impieghi"}
                          </h3>
                          <p className="text-sm text-slate-600">
                            Stessa struttura della tavola: espandi i gruppi con la freccia, controlla il saldo
                            cumulato e digita l&apos;importo solo sulle righe foglia (positivo o negativo).
                          </p>
                        </div>
                        <div className="shrink-0 rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                          Totale sezione: {formatCurrencyFromCents(total)}
                        </div>
                      </div>
                      <AllocationTreeTable
                        roots={roots}
                        expandedIds={expanded}
                        leafIds={leafIdsBySection[section]}
                        latestSnapshot={latestSnapshot}
                        amountByNodeId={amountMap}
                        onToggleExpand={(nodeId) => toggleExpandSection(section, nodeId)}
                        onAmountChange={(nodeId, value) => updateLeafAmount(section, nodeId, value)}
                      />
                    </div>
                  );
                })}
              </div>

              {error ? (
                <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-full bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  {isSubmitting ? "Salvataggio..." : editingId ? "Aggiorna transazione" : "Salva transazione"}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-full bg-white px-5 py-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  Annulla
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}

function AllocationTreeTable({
  roots,
  expandedIds,
  leafIds,
  latestSnapshot,
  amountByNodeId,
  onToggleExpand,
  onAmountChange,
}: {
  roots: ValueTreeNode<ValueNode>[];
  expandedIds: Set<string>;
  leafIds: Set<string>;
  latestSnapshot: Record<string, number>;
  amountByNodeId: Record<string, string>;
  onToggleExpand: (nodeId: string) => void;
  onAmountChange: (nodeId: string, value: string) => void;
}) {
  const rows = useMemo(() => flattenVisibleTree(roots, expandedIds), [roots, expandedIds]);

  return (
    <div className="overflow-x-auto border border-slate-300 bg-white">
      <table className="w-full min-w-[520px] border-collapse text-sm">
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
            <th className="border-r border-slate-200 px-3 py-2 text-right" scope="col">
              Saldo attuale
            </th>
            <th className="min-w-[10rem] px-3 py-2 text-right" scope="col">
              Importo
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((node, rowIndex) => {
            const isLeaf = leafIds.has(node.id);
            const currMacro = macroCategoryCode(node.code);
            const prevMacro = rowIndex > 0 ? macroCategoryCode(rows[rowIndex - 1]!.code) : null;
            const dashedTop = isMacroBoundaryDashedTop(prevMacro, currMacro);

            return (
              <AllocationTreeRow
                key={node.id}
                node={node}
                isLeaf={isLeaf}
                dashedSectionTop={dashedTop}
                saldoCents={latestSnapshot[node.id] ?? 0}
                amountValue={amountByNodeId[node.id] ?? ""}
                expanded={expandedIds.has(node.id)}
                onToggleExpand={() => onToggleExpand(node.id)}
                onAmountChange={(value) => onAmountChange(node.id, value)}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AllocationTreeRow({
  node,
  isLeaf,
  dashedSectionTop,
  saldoCents,
  amountValue,
  expanded,
  onToggleExpand,
  onAmountChange,
}: {
  node: ValueTreeNode<ValueNode>;
  isLeaf: boolean;
  dashedSectionTop: boolean;
  saldoCents: number;
  amountValue: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onAmountChange: (value: string) => void;
}) {
  const hasChildren = node.children.length > 0;
  const labelIndentPx = 12 + node.depth * 14;
  const topCellClass = dashedSectionTop ? "border-t-2 border-t-dashed border-t-slate-500" : "";

  return (
    <tr className="border-b border-slate-200 odd:bg-white even:bg-slate-50/60 hover:bg-slate-100/80">
      <td className={`border-r border-slate-200 px-0 py-1.5 align-middle text-center ${topCellClass}`}>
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
      <td
        className={`border-r border-slate-200 px-3 py-1.5 text-right align-middle tabular-nums text-slate-700 ${topCellClass}`}
      >
        {formatCurrencyFromCents(saldoCents)}
      </td>
      <td className={`px-2 py-1 align-middle ${topCellClass}`}>
        {isLeaf ? (
          <input
            inputMode="decimal"
            value={amountValue}
            onChange={(event) => onAmountChange(event.target.value)}
            placeholder="—"
            aria-label={`Importo per ${node.code} ${node.label}`}
            className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums outline-none transition focus:border-slate-500"
          />
        ) : (
          <span className="block px-2 py-1.5 text-right text-slate-400">—</span>
        )}
      </td>
    </tr>
  );
}
