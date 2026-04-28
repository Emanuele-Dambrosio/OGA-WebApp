"use client";

import { useEffect, useMemo, useState } from "react";
import type { TableSection } from "@prisma/client";
import {
  formatCentsForInput,
  formatCurrencyFromCents,
  formatCurrencyInput,
  formatDate,
  toCents,
  toDateTimeLocalValue,
} from "@/lib/format";
import { buildSnapshots, getLeafNodeIds, sortValueNodes } from "@/lib/value-table";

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

type AllocationFormRow = {
  nodeId: string;
  amount: string;
};

type TransactionFormState = {
  date: string;
  description: string;
  amount: string;
  fontiAllocations: AllocationFormRow[];
  impieghiAllocations: AllocationFormRow[];
};

const emptyTransactionForm = (): TransactionFormState => ({
  date: toDateTimeLocalValue(new Date()),
  description: "",
  amount: "",
  fontiAllocations: [{ nodeId: "", amount: "" }],
  impieghiAllocations: [{ nodeId: "", amount: "" }],
});

export function TransactionManager({
  exerciseId,
  initialNodes,
  initialTransactions,
  initialOpenModal = false,
  showCreateButton = true,
}: {
  exerciseId: string;
  initialNodes: ExerciseNodeRecord[];
  initialTransactions: TransactionRecord[];
  initialOpenModal?: boolean;
  showCreateButton?: boolean;
}) {
  const sortedNodes = useMemo(() => sortValueNodes(initialNodes), [initialNodes]);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [form, setForm] = useState<TransactionFormState>(emptyTransactionForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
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

  const totals = useMemo(
    () => ({
      FONTI: form.fontiAllocations.reduce((sum, allocation) => {
        const cents = toCents(allocation.amount);
        return sum + (Number.isNaN(cents) ? 0 : cents);
      }, 0),
      IMPIEGHI: form.impieghiAllocations.reduce((sum, allocation) => {
        const cents = toCents(allocation.amount);
        return sum + (Number.isNaN(cents) ? 0 : cents);
      }, 0),
    }),
    [form.fontiAllocations, form.impieghiAllocations],
  );

  const latestSnapshot = useMemo(() => {
    const snapshotInput = transactions.map((transaction) => ({
      id: transaction.id,
      sequence: transaction.sequence,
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

  useEffect(() => {
    if (initialOpenModal) {
      openCreateModal();
    }
  }, [initialOpenModal]);

  function resetForm() {
    setForm(emptyTransactionForm());
    setEditingId(null);
    setError(null);
    setIsModalOpen(false);
  }

  function openCreateModal() {
    setForm(emptyTransactionForm());
    setEditingId(null);
    setError(null);
    setIsModalOpen(true);
  }

  async function refreshTransactions() {
    const response = await fetch(`/api/exercises/${exerciseId}/transactions`);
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

  function updateAllocation(
    section: TableSection,
    index: number,
    key: keyof AllocationFormRow,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      [section === "FONTI" ? "fontiAllocations" : "impieghiAllocations"]: (
        section === "FONTI" ? current.fontiAllocations : current.impieghiAllocations
      ).map((allocation, allocationIndex) =>
        allocationIndex === index
          ? {
              ...allocation,
              [key]: key === "amount" ? formatCurrencyInput(value) : value,
            }
          : allocation,
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parseAllocations = (allocations: AllocationFormRow[]) =>
      allocations
      .map((allocation) => ({
        nodeId: allocation.nodeId,
        amountCents: toCents(allocation.amount),
      }))
      .filter((allocation) => allocation.nodeId || !Number.isNaN(allocation.amountCents));

    const fontiAllocations = parseAllocations(form.fontiAllocations);
    const impieghiAllocations = parseAllocations(form.impieghiAllocations);
    const amountCents = toCents(form.amount);

    if (Number.isNaN(amountCents) || amountCents <= 0) {
      setError("Inserisci un valore valido per la transazione.");
      return;
    }

    if (fontiAllocations.length + impieghiAllocations.length === 0) {
      setError("Inserisci almeno una categoria per la transazione.");
      return;
    }

    if (
      [...fontiAllocations, ...impieghiAllocations].some(
        (allocation) => !allocation.nodeId || Number.isNaN(allocation.amountCents),
      )
    ) {
      setError("Ogni allocazione deve avere sottocategoria e importo validi.");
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
    const fontiAllocations = transaction.allocations
      .filter((allocation) => allocation.node.section === "FONTI")
      .map((allocation) => ({
        nodeId: allocation.nodeId,
        amount: formatCentsForInput(allocation.amountCents),
      }));
    const impieghiAllocations = transaction.allocations
      .filter((allocation) => allocation.node.section === "IMPIEGHI")
      .map((allocation) => ({
        nodeId: allocation.nodeId,
        amount: formatCentsForInput(allocation.amountCents),
      }));

    setEditingId(transaction.id);
    setForm({
      date: toDateTimeLocalValue(transaction.date),
      description: transaction.description,
      amount: formatCentsForInput(transaction.amountCents),
      fontiAllocations: fontiAllocations.length > 0 ? fontiAllocations : [{ nodeId: "", amount: "" }],
      impieghiAllocations:
        impieghiAllocations.length > 0 ? impieghiAllocations : [{ nodeId: "", amount: "" }],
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
              L&apos;ordine temporale della tavola live segue il numero progressivo di inserimento.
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
                {sortedTransactions.map((transaction) => (
                  <tr key={transaction.id} className="border-t border-slate-200">
                    <td className="px-4 py-4 text-sm text-slate-700 whitespace-nowrap">
                      {formatDate(transaction.date)}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-900">{transaction.description}</td>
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
                          aria-label={`Modifica ${transaction.description}`}
                          title="Modifica"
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
                            <path d="M12 20h9" />
                            <path d="m16.5 3.5 4 4L7 21H3v-4z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(transaction.id)}
                          aria-label={`Elimina ${transaction.description}`}
                          title="Elimina"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-700 transition hover:bg-rose-100"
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
                ))}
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
                    Ogni transazione ha un istante, una descrizione e un valore; poi puoi ripartirla su sole categorie foglia, con importi positivi o negativi.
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
                  const allocations =
                    section === "FONTI" ? form.fontiAllocations : form.impieghiAllocations;
                  const total = totals[section];

                  return (
                    <div key={section} className="space-y-4 rounded-3xl border border-slate-200 p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            {section === "FONTI" ? "Fonti" : "Impieghi"}
                          </h3>
                          <p className="text-sm text-slate-600">
                            {section === "FONTI"
                              ? "Puoi lasciare vuota questa sezione oppure usare importi positivi/negativi per rappresentare entrate e spostamenti."
                              : "Puoi lasciare vuota questa sezione oppure usare importi positivi/negativi per rappresentare uscite e spostamenti."}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                            {formatCurrencyFromCents(total)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((current) => ({
                                ...current,
                                [section === "FONTI" ? "fontiAllocations" : "impieghiAllocations"]: [
                                  ...(section === "FONTI"
                                    ? current.fontiAllocations
                                    : current.impieghiAllocations),
                                  { nodeId: "", amount: "" },
                                ],
                              }))
                            }
                            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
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
                              <path d="M12 5v14" />
                              <path d="M5 12h14" />
                            </svg>
                            <span>Aggiungi riga</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {allocations.map((allocation, index) => (
                          <div
                            key={`${section}-${allocation.nodeId}-${index}`}
                            className="grid gap-3 rounded-2xl border border-slate-200 p-4 xl:grid-cols-[minmax(0,1fr)_180px_auto]"
                          >
                            <select
                              value={allocation.nodeId}
                              onChange={(event) =>
                                updateAllocation(section, index, "nodeId", event.target.value)
                              }
                              className="min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                            >
                              <option value="">Seleziona sottocategoria</option>
                              {leafOptionsBySection[section].map((node) => (
                                <option key={node.id} value={node.id}>
                                  {node.code} - {node.label} ({formatCurrencyFromCents(latestSnapshot[node.id] ?? 0)})
                                </option>
                              ))}
                            </select>

                            <input
                              value={allocation.amount}
                              onChange={(event) =>
                                updateAllocation(section, index, "amount", event.target.value)
                              }
                              placeholder="es. -10.000,00 o 10.000,00"
                              className="min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                            />

                            <button
                              type="button"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  [section === "FONTI" ? "fontiAllocations" : "impieghiAllocations"]:
                                    (section === "FONTI"
                                      ? current.fontiAllocations
                                      : current.impieghiAllocations
                                    ).length === 1
                                      ? section === "FONTI"
                                        ? current.fontiAllocations
                                        : current.impieghiAllocations
                                      : (section === "FONTI"
                                          ? current.fontiAllocations
                                          : current.impieghiAllocations
                                        ).filter((_, allocationIndex) => allocationIndex !== index),
                                }))
                              }
                              className="rounded-full bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 hover:bg-rose-100"
                            >
                              Rimuovi
                            </button>
                          </div>
                        ))}
                      </div>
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
