"use client";

import { useEffect, useMemo, useState } from "react";
import type { TableSection } from "@prisma/client";
import { computeNextChildCode, isLockedTemplateRoot } from "@/lib/template-tree-ops";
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

type DraftRowMarker = {
  kind: "draft";
  parentId: string;
  section: TableSection;
  depth: number;
  suggestedCode: string;
};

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

const TREE_INDENT_STEP_PX = 22;
const TOGGLE_SLOT_PX = 28;

function macroCategoryCode(code: string) {
  return code.split(".")[0] ?? code;
}

function isMacroBoundaryDashedTop(prevMacro: string | null, currMacro: string) {
  return (prevMacro === "4" && currMacro === "5") || (prevMacro === "9" && currMacro === "10");
}

function appendVisibleTemplateRows(
  node: TemplateTreeNode,
  expandedIds: Set<string>,
  rows: Array<TemplateTreeNode | DraftRowMarker>,
  ancestorsExpanded: boolean,
  draft: { parentId: string; section: TableSection; suggestedCode: string } | null,
) {
  if (!ancestorsExpanded) {
    return;
  }
  rows.push(node);
  const showChildren = node.children.length > 0 && expandedIds.has(node.id);
  for (const child of node.children) {
    appendVisibleTemplateRows(child, expandedIds, rows, showChildren, draft);
  }
  if (
    draft &&
    draft.parentId === node.id &&
    expandedIds.has(node.id)
  ) {
    rows.push({
      kind: "draft",
      parentId: node.id,
      section: draft.section,
      depth: node.depth + 1,
      suggestedCode: draft.suggestedCode,
    });
  }
}

function buildVisibleRowsForSection(
  roots: TemplateTreeNode[],
  expandedIds: Set<string>,
  draft: { parentId: string; section: TableSection; suggestedCode: string } | null,
) {
  const rows: Array<TemplateTreeNode | DraftRowMarker> = [];
  for (const root of roots) {
    appendVisibleTemplateRows(root, expandedIds, rows, true, draft);
  }
  return rows;
}

export function TemplateEditor({ initialNodes }: { initialNodes: TemplateNodeRecord[] }) {
  const [nodes, setNodes] = useState(initialNodes);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<{
    parentId: string;
    section: TableSection;
    suggestedCode: string;
    label: string;
  } | null>(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const [dragOver, setDragOver] = useState<{
    targetId: string;
    placement: "before" | "child";
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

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

  function resetModalForm() {
    setForm(emptyForm);
    setEditingId(null);
    setError(null);
    setIsModalOpen(false);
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

  function startDraftFromParent(parent: TemplateTreeNode) {
    const directChildren = nodes.filter((n) => n.parentId === parent.id && n.section === parent.section);
    const suggestedCode = computeNextChildCode(parent.code, directChildren);
    setExpandedIds((prev) => new Set(prev).add(parent.id));
    setDraft({
      parentId: parent.id,
      section: parent.section,
      suggestedCode,
      label: "",
    });
    setError(null);
    requestAnimationFrame(() => {
      document.getElementById("template-draft-label")?.focus();
    });
  }

  function cancelDraft() {
    setDraft(null);
  }

  async function submitDraft() {
    if (!draft) {
      return;
    }
    const label = draft.label.trim();
    if (!label) {
      setError("Inserisci il nome della nuova categoria.");
      return;
    }

    setDraftSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/template-nodes/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          parentId: draft.parentId,
          section: draft.section,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Creazione non riuscita.");
        return;
      }

      await refreshNodes();
      setDraft(null);
    } catch {
      setError("Si e' verificato un problema durante la creazione.");
    } finally {
      setDraftSaving(false);
    }
  }

  async function handleEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) {
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/template-nodes/${editingId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          parentId: form.parentId || null,
        }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Salvataggio non riuscito.");
        return;
      }

      await refreshNodes();
      resetModalForm();
    } catch {
      setError("Si e' verificato un problema durante il salvataggio.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMove(
    section: TableSection,
    draggedId: string,
    targetId: string,
    placement: "before" | "child",
  ) {
    setError(null);
    try {
      const response = await fetch("/api/template-nodes/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draggedId, targetId, placement, section }),
      });
      const payload = (await response.json()) as { nodes?: TemplateNodeRecord[]; error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Spostamento non riuscito.");
        return;
      }
      if (payload.nodes) {
        setNodes(payload.nodes);
      } else {
        await refreshNodes();
      }
      setDraft(null);
    } catch {
      setError("Si e' verificato un problema durante lo spostamento.");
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
        resetModalForm();
      }
      setDraft(null);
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
    <div className="space-y-4">
      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {(["IMPIEGHI", "FONTI"] as TableSection[]).map((section) => {
          const roots = tree.filter((node) => node.section === section);
          const draftForSection =
            draft?.section === section
              ? { parentId: draft.parentId, section: draft.section, suggestedCode: draft.suggestedCode }
              : null;
          const rows = buildVisibleRowsForSection(roots, expandedIds, draftForSection);

          return (
            <div key={section} className="overflow-x-auto border border-slate-300 bg-white shadow-sm">
              <div className="border-b border-slate-300 bg-slate-100 px-3 py-2">
                <h2 className="text-sm font-semibold text-slate-900">{sectionLabels[section]}</h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Trascina le righe dal pulsante ⠿ per riordinare o cambiare genitore (meta superiore = prima del
                  target; inferiore = ultima sottovoce). Le radici 1–10 non si spostano. + aggiunge una riga di
                  inserimento.
                </p>
              </div>

              <table className="w-full min-w-[400px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="border-r border-slate-200 px-3 py-2" scope="col">
                      Voce
                    </th>
                    <th className="px-3 py-2 text-right" scope="col">
                      Azioni
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rowIndex) => {
                    if ("kind" in row && row.kind === "draft") {
                      return (
                        <DraftTemplateRow
                          key={`draft-${row.parentId}`}
                          marker={row}
                          draft={draft}
                          draftSaving={draftSaving}
                          onLabelChange={(value) =>
                            setDraft((current) => (current ? { ...current, label: value } : null))
                          }
                          onSubmit={() => void submitDraft()}
                          onCancel={cancelDraft}
                        />
                      );
                    }

                    const node = row as TemplateTreeNode;
                    const currMacro = macroCategoryCode(node.code);
                    const prevRow = rowIndex > 0 ? rows[rowIndex - 1] : undefined;
                    let prevMacroSafe: string | null = null;
                    if (prevRow && !("kind" in prevRow && prevRow.kind === "draft")) {
                      prevMacroSafe = macroCategoryCode((prevRow as TemplateTreeNode).code);
                    }
                    const dashedSectionTop = isMacroBoundaryDashedTop(prevMacroSafe, currMacro);

                    const dropHighlight =
                      dragOver !== null && dragOver.targetId === node.id ? dragOver.placement : null;

                    return (
                      <TemplateTableRow
                        key={node.id}
                        node={node}
                        expanded={expandedIds.has(node.id)}
                        dashedSectionTop={dashedSectionTop}
                        dropHighlight={dropHighlight}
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
                        onEdit={() => startEdit(node)}
                        onDelete={() => handleDelete(node.id)}
                        onAddChild={() => startDraftFromParent(node)}
                        onDragStart={(e) => {
                          if (isLockedTemplateRoot(node)) {
                            return;
                          }
                          e.dataTransfer.setData("text/plain", node.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDraggingId(node.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOver(null);
                        }}
                        onDragOver={(e, draggingFromId) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (!draggingFromId || draggingFromId === node.id) {
                            setDragOver(null);
                            return;
                          }
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "child";
                          setDragOver({ targetId: node.id, placement });
                        }}
                        onDragLeave={() => {
                          setDragOver(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const draggedId = e.dataTransfer.getData("text/plain");
                          setDragOver(null);
                          setDraggingId(null);
                          if (!draggedId || draggedId === node.id) {
                            return;
                          }
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          const placement = e.clientY < rect.top + rect.height / 2 ? "before" : "child";
                          void handleMove(section, draggedId, node.id, placement);
                        }}
                        draggingId={draggingId}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>

      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-node-modal-title"
          onClick={resetModalForm}
        >
          <div
            className="w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl ring-1 ring-slate-200"
            onClick={(event) => event.stopPropagation()}
          >
            <form onSubmit={handleEditSubmit} className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3
                    id="template-node-modal-title"
                    className="text-2xl font-semibold text-slate-900"
                  >
                    Modifica categoria
                  </h3>
                  <p className="text-sm leading-6 text-slate-600">
                    Aggiorna nome, codice e posizione nella gerarchia (se senza sottovoci).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetModalForm}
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
                  {isSubmitting ? "Salvataggio..." : "Aggiorna categoria"}
                </button>
                <button
                  type="button"
                  onClick={resetModalForm}
                  className="rounded-full bg-white px-5 py-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  Annulla
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DraftTemplateRow({
  marker,
  draft,
  draftSaving,
  onLabelChange,
  onSubmit,
  onCancel,
}: {
  marker: DraftRowMarker;
  draft: {
    parentId: string;
    section: TableSection;
    suggestedCode: string;
    label: string;
  } | null;
  draftSaving: boolean;
  onLabelChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const indentPx = marker.depth * TREE_INDENT_STEP_PX + TOGGLE_SLOT_PX;

  if (!draft || draft.parentId !== marker.parentId) {
    return null;
  }

  return (
    <tr className="border-b border-slate-200 bg-emerald-50/50">
      <td className="border-r border-slate-200 py-2 pl-1 pr-3 align-middle" colSpan={1}>
        <div className="flex min-h-9 flex-wrap items-center gap-2" style={{ paddingLeft: indentPx }}>
          <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-slate-500">
            {marker.suggestedCode}
          </span>
          <span className="text-slate-300" aria-hidden>
            ·
          </span>
          <input
            id="template-draft-label"
            value={draft.label}
            onChange={(e) => onLabelChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSubmit();
              }
              if (e.key === "Escape") {
                onCancel();
              }
            }}
            placeholder="Nome della nuova categoria"
            className="min-w-[8rem] flex-1 rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-emerald-500"
          />
          <span className="text-xs text-slate-500">Sottovoce automatica</span>
        </div>
      </td>
      <td className="px-2 py-2 align-middle">
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            type="button"
            onClick={onSubmit}
            disabled={draftSaving}
            className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {draftSaving ? "..." : "Salva"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
          >
            Annulla
          </button>
        </div>
      </td>
    </tr>
  );
}

function TemplateTableRow({
  node,
  expanded,
  dashedSectionTop,
  dropHighlight,
  onToggleExpand,
  onEdit,
  onDelete,
  onAddChild,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  draggingId,
}: {
  node: TemplateTreeNode;
  expanded: boolean;
  dashedSectionTop: boolean;
  dropHighlight: "before" | "child" | null;
  onToggleExpand: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddChild: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent, draggingFromId: string | null) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  draggingId: string | null;
}) {
  const hasChildren = node.children.length > 0;
  const indentPx = node.depth * TREE_INDENT_STEP_PX + (hasChildren ? 0 : TOGGLE_SLOT_PX);
  const topCellClass = dashedSectionTop ? "border-t-2 border-t-dashed border-t-slate-500" : "";
  const rootLocked = isLockedTemplateRoot(node);

  const dropBeforeClass =
    dropHighlight === "before" ? "border-t-2 border-t-sky-500 bg-sky-50/40" : "";
  const dropAfterClass =
    dropHighlight === "child" ? "border-b-2 border-b-sky-500 bg-sky-50/40" : "";

  return (
    <tr
      className={`group border-b border-slate-200 odd:bg-white even:bg-slate-50/60 hover:bg-slate-100/80 text-slate-900 ${dropBeforeClass} ${dropAfterClass}`}
      onDragOver={(e) => onDragOver(e, draggingId)}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <td className={`border-r border-slate-200 py-1.5 pl-1 pr-3 align-middle ${topCellClass}`}>
        <div
          className="flex min-h-8 items-center gap-1 text-slate-900"
          style={{ paddingLeft: indentPx }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={expanded}
              aria-label={expanded ? "Comprimi sottovoci" : "Espandi sottovoci"}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-600 transition hover:bg-slate-200/90 hover:text-slate-900"
            >
              <span
                className="inline-block text-xs transition-transform"
                style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
                aria-hidden
              >
                ▶
              </span>
            </button>
          ) : null}
          <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-slate-600">
            {node.code}
          </span>
          <span className="shrink-0 text-slate-300" aria-hidden>
            ·
          </span>
          <span className="min-w-0 flex-1 font-medium leading-snug text-slate-900">{node.label}</span>
        </div>
      </td>
      <td className={`px-2 py-1.5 align-middle ${topCellClass}`}>
        <div className="flex flex-wrap items-center justify-end gap-0.5 sm:gap-1">
          {!rootLocked ? (
            <button
              type="button"
              draggable
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              aria-label="Trascina per spostare"
              title="Trascina per spostare (rilascia sulla meta superiore o inferiore di un'altra riga)"
              className="inline-flex h-9 w-9 cursor-grab items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 active:cursor-grabbing"
            >
              <span aria-hidden className="text-lg leading-none">
                ⠿
              </span>
            </button>
          ) : (
            <span
              className="inline-flex h-9 w-9 items-center justify-center text-slate-300"
              title="Radice non spostabile"
              aria-hidden
            >
              ·
            </span>
          )}
          <button
            type="button"
            onClick={onAddChild}
            aria-label={`Aggiungi sottovoce sotto ${node.code}`}
            title="Nuova sottovoce"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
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
          </button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Modifica ${node.label}`}
            title="Modifica"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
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
            onClick={onDelete}
            aria-label={`Elimina ${node.label}`}
            title="Elimina"
            disabled={rootLocked}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30"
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
}
