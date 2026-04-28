"use client";

import { useEffect, useMemo, useState } from "react";
import type { TableSection } from "@prisma/client";
import {
  buildValueTree,
  findNodeDescendantIds,
  sortValueNodes,
  type ValueTreeNode,
} from "@/lib/value-table";

type TemplateNodeRecord = {
  id: string;
  label: string;
  code: string;
  sortOrder: number;
  section: TableSection;
  parentId: string | null;
};

type TemplateTreeNode = ValueTreeNode<TemplateNodeRecord>;

type FormState = {
  label: string;
  code: string;
  section: TableSection;
  parentId: string;
};

const emptyForm: FormState = {
  label: "",
  code: "",
  section: "IMPIEGHI",
  parentId: "",
};

const sectionLabels: Record<TableSection, string> = {
  IMPIEGHI: "Impieghi",
  FONTI: "Fonti",
};

export function TemplateEditor({ initialNodes }: { initialNodes: TemplateNodeRecord[] }) {
  const [nodes, setNodes] = useState(initialNodes);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sortedNodes = useMemo(() => sortValueNodes(nodes), [nodes]);
  const tree = useMemo(() => buildValueTree(sortedNodes), [sortedNodes]);
  const descendants = useMemo(
    () => (editingId ? new Set(findNodeDescendantIds(nodes, editingId)) : new Set<string>()),
    [editingId, nodes],
  );

  const selectableParents = sortedNodes.filter((node) => {
    if (!editingId) {
      return true;
    }

    return node.id !== editingId && !descendants.has(node.id);
  });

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

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
    setError(null);
    setIsModalOpen(false);
  }

  function openCreateModal(section: TableSection = "IMPIEGHI") {
    setForm({
      label: "",
      code: "",
      section,
      parentId: "",
    });
    setEditingId(null);
    setError(null);
    setIsModalOpen(true);
  }

  async function refreshNodes() {
    const response = await fetch("/api/template-nodes");
    const payload = (await response.json()) as { nodes?: TemplateNodeRecord[]; error?: string };

    if (!response.ok || !payload.nodes) {
      setError(payload.error ?? "Impossibile aggiornare la tavola base.");
      return;
    }

    setNodes(payload.nodes);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(
        editingId ? `/api/template-nodes/${editingId}` : "/api/template-nodes",
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...form,
            parentId: form.parentId || null,
          }),
        },
      );

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Salvataggio non riuscito.");
        return;
      }

      await refreshNodes();
      resetForm();
    } catch {
      setError("Si e' verificato un problema durante il salvataggio.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Eliminare questa categoria? Verranno eliminate anche eventuali sottocategorie collegate.",
    );
    if (!confirmed) {
      return;
    }

    setError(null);

    try {
      const response = await fetch(`/api/template-nodes/${id}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Eliminazione non riuscita.");
        return;
      }

      await refreshNodes();
      if (editingId === id) {
        resetForm();
      }
    } catch {
      setError("Si e' verificato un problema durante l'eliminazione.");
    }
  }

  function startEdit(node: TemplateNodeRecord) {
    setEditingId(node.id);
    setForm({
      label: node.label,
      code: node.code,
      section: node.section,
      parentId: node.parentId ?? "",
    });
    setError(null);
    setIsModalOpen(true);
  }

  return (
    <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-slate-900">Struttura della tavola</h2>
          <p className="max-w-3xl text-sm leading-6 text-slate-600">
            In questa pagina vedi solo la tavola dei valori completa, con tutte le categorie e
            sottocategorie suddivise tra `Impieghi` e `Fonti`.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreateModal("IMPIEGHI")}
          className="rounded-full bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700"
        >
          Nuova categoria
        </button>
      </div>

      <div className="mt-6 rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
        <div className="grid gap-5 xl:grid-cols-2">
          {(["IMPIEGHI", "FONTI"] as TableSection[]).map((section) => (
            <section
              key={section}
              className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5"
            >
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{sectionLabels[section]}</h3>
                <p className="text-sm text-slate-600">
                  {section === "IMPIEGHI"
                    ? "Categorie visualizzate nella colonna di sinistra."
                    : "Categorie visualizzate nella colonna di destra."}
                </p>
              </div>

              <div className="mt-5 space-y-3">
                {tree.filter((node) => node.section === section).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                    Nessuna categoria configurata in questa sezione.
                  </div>
                ) : (
                  tree
                    .filter((node) => node.section === section)
                    .map((node) => (
                      <NodeCard
                        key={node.id}
                        node={node}
                        onEdit={startEdit}
                        onDelete={handleDelete}
                      />
                    ))
                )}
              </div>
            </section>
          ))}
        </div>
      </div>

      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-node-modal-title"
          onClick={resetForm}
        >
          <div
            className="w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl ring-1 ring-slate-200"
            onClick={(event) => event.stopPropagation()}
          >
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3
                    id="template-node-modal-title"
                    className="text-2xl font-semibold text-slate-900"
                  >
                    {editingId ? "Modifica categoria" : "Nuova categoria"}
                  </h3>
                  <p className="text-sm leading-6 text-slate-600">
                    Inserisci codice, sezione e categoria padre per aggiornare la tavola dei valori.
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

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="node-label" className="text-sm font-medium text-slate-700">
                    Nome categoria
                  </label>
                  <input
                    id="node-label"
                    value={form.label}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, label: event.target.value }))
                    }
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                    placeholder="Liquidita'"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="node-code" className="text-sm font-medium text-slate-700">
                    Codice
                  </label>
                  <input
                    id="node-code"
                    value={form.code}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, code: event.target.value }))
                    }
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                    placeholder="1.1"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="node-section" className="text-sm font-medium text-slate-700">
                    Sezione
                  </label>
                  <select
                    id="node-section"
                    value={form.section}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        section: event.target.value as TableSection,
                        parentId: "",
                      }))
                    }
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                  >
                    <option value="IMPIEGHI">Impieghi</option>
                    <option value="FONTI">Fonti</option>
                  </select>
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="node-parent" className="text-sm font-medium text-slate-700">
                    Categoria padre
                  </label>
                  <select
                    id="node-parent"
                    value={form.parentId}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, parentId: event.target.value }))
                    }
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
                  >
                    <option value="">Nessuna (categoria radice)</option>
                    {selectableParents
                      .filter((node) => node.section === form.section)
                      .map((node) => (
                        <option key={node.id} value={node.id}>
                          {node.code} - {node.label}
                        </option>
                      ))}
                  </select>
                </div>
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
                  {isSubmitting
                    ? "Salvataggio..."
                    : editingId
                      ? "Aggiorna categoria"
                      : "Aggiungi categoria"}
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
    </section>
  );
}

function NodeCard({
  node,
  onEdit,
  onDelete,
}: {
  node: TemplateTreeNode;
  onEdit: (node: TemplateNodeRecord) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <p className="shrink-0 text-sm font-semibold text-slate-500">{node.code}</p>
          <h3 className="truncate text-base font-semibold text-slate-900">{node.label}</h3>
        </div>

        <div className="flex shrink-0 items-center gap-1 opacity-0 pointer-events-none transition group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onEdit(node)}
            aria-label={`Modifica ${node.label}`}
            title="Modifica"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-transparent text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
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
            onClick={() => onDelete(node.id)}
            aria-label={`Elimina ${node.label}`}
            title="Elimina"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-transparent text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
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
      </div>

      {node.children.length > 0 ? (
        <div className="mt-4 space-y-3 border-l border-slate-200 pl-4">
          {node.children.map((child) => (
            <NodeCard key={child.id} node={child} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
