import type { TableSection } from "@prisma/client";
import type { ValueNode } from "@/lib/value-table";
import { compareCodes, deriveSortOrderFromCode } from "@/lib/value-table";

export type TemplateFlatNode = {
  id: string;
  parentId: string | null;
  code: string;
  section: TableSection;
};

export function isLockedTemplateRoot(node: Pick<TemplateFlatNode, "parentId">) {
  return node.parentId === null;
}

export function computeNextChildCode(parentCode: string, directChildren: Pick<TemplateFlatNode, "code">[]) {
  const parentPrefix = `${parentCode}.`;
  let max = 0;
  for (const node of directChildren) {
    const c = node.code;
    if (!c.startsWith(parentPrefix)) {
      continue;
    }
    const rest = c.slice(parentPrefix.length);
    if (rest.includes(".")) {
      continue;
    }
    const n = Number.parseInt(rest, 10);
    if (!Number.isNaN(n)) {
      max = Math.max(max, n);
    }
  }
  return `${parentCode}.${max + 1}`;
}

export function cloneChildOrderMap(nodes: TemplateFlatNode[]) {
  const map = new Map<string | null, string[]>();
  for (const n of nodes) {
    const key = n.parentId ?? null;
    const bucket = map.get(key) ?? [];
    bucket.push(n.id);
    map.set(key, bucket);
  }
  for (const [, list] of map) {
    const byId = new Map(nodes.map((x) => [x.id, x]));
    list.sort((a, b) => compareCodes(byId.get(a)!.code, byId.get(b)!.code));
  }
  return map;
}

function removeNodeFromOrder(map: Map<string | null, string[]>, nodeId: string): string | null {
  for (const [parentKey, list] of map) {
    const idx = list.indexOf(nodeId);
    if (idx >= 0) {
      list.splice(idx, 1);
      return parentKey;
    }
  }
  return null;
}

export function isDescendantOf(
  nodes: Pick<ValueNode, "id" | "parentId">[],
  ancestorId: string,
  nodeId: string,
) {
  let current: string | undefined = nodeId;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  while (current) {
    if (current === ancestorId) {
      return true;
    }
    const n = byId.get(current);
    current = n?.parentId ?? undefined;
  }
  return false;
}

/** placement: "before" = stesso genitore di target, prima di target; "child" = ultimo figlio di target */
export function applyTemplateMove(
  nodes: TemplateFlatNode[],
  section: TableSection,
  draggedId: string,
  targetId: string,
  placement: "before" | "child",
): { ok: true; childOrder: Map<string | null, string[]> } | { ok: false; message: string } {
  const inSection = nodes.filter((n) => n.section === section);
  const dragged = inSection.find((n) => n.id === draggedId);
  const target = inSection.find((n) => n.id === targetId);

  if (!dragged || !target) {
    return { ok: false, message: "Categoria non trovata." };
  }
  if (isLockedTemplateRoot(dragged)) {
    return { ok: false, message: "Le categorie radice (1–10) non possono essere spostate." };
  }
  if (draggedId === targetId) {
    return { ok: false, message: "Operazione non valida." };
  }

  if (placement === "child" && isDescendantOf(inSection, draggedId, targetId)) {
    return { ok: false, message: "Non puoi spostare una categoria dentro un suo discendente." };
  }
  if (placement === "before" && isLockedTemplateRoot(target)) {
    return {
      ok: false,
      message:
        "Non puoi inserire prima di una radice: rilascia nella meta inferiore della riga per aggiungere come sottovoce.",
    };
  }
  if (placement === "before" && target.parentId && isDescendantOf(inSection, draggedId, target.parentId)) {
    return { ok: false, message: "Non puoi spostare una categoria in questa posizione." };
  }

  const map = cloneChildOrderMap(inSection);
  removeNodeFromOrder(map, draggedId);

  if (placement === "before") {
    const parentKey = target.parentId;
    const list = map.get(parentKey) ?? [];
    const idx = list.indexOf(targetId);
    if (idx < 0) {
      return { ok: false, message: "Posizione non valida." };
    }
    list.splice(idx, 0, draggedId);
    map.set(parentKey, list);
  } else {
    const list = map.get(targetId) ?? [];
    list.push(draggedId);
    map.set(targetId, list);
  }

  return { ok: true, childOrder: map };
}

export function rebuildSectionCodesFromChildOrder(
  nodes: TemplateFlatNode[],
  section: TableSection,
  childOrder: Map<string | null, string[]>,
): Array<{ id: string; code: string; parentId: string | null; sortOrder: number }> {
  const inSection = nodes.filter((n) => n.section === section);
  const byId = new Map(inSection.map((n) => [n.id, n]));
  const updates: Array<{ id: string; code: string; parentId: string | null; sortOrder: number }> = [];

  function visit(parentKey: string | null, parentCodeForChildren: string | null) {
    const childIds = childOrder.get(parentKey) ?? [];
    childIds.forEach((childId, index) => {
      const node = byId.get(childId);
      if (!node) {
        return;
      }
      let newCode: string;
      let sortOrder: number;
      const parentId: string | null = parentKey;

      if (parentKey === null) {
        newCode = node.code;
        sortOrder = deriveSortOrderFromCode(newCode);
      } else {
        newCode = `${parentCodeForChildren}.${index + 1}`;
        sortOrder = index + 1;
      }

      updates.push({ id: childId, code: newCode, parentId, sortOrder });
      visit(childId, newCode);
    });
  }

  visit(null, null);
  return updates;
}
