import type { ExerciseNode, TableSection, TemplateNode, Transaction } from "@prisma/client";

export const TABLE_SECTIONS: TableSection[] = ["IMPIEGHI", "FONTI"];

export type ValueNode = Pick<
  TemplateNode | ExerciseNode,
  "id" | "label" | "code" | "sortOrder" | "section" | "parentId"
>;

export type TransactionWithAllocations = Pick<
  Transaction,
  "id" | "sequence" | "description" | "amountCents" | "kind"
> & {
  date: Date | string;
  allocations: Array<{
    id: string;
    nodeId: string;
    amountCents: number;
    node?: {
      section: TableSection;
      code: string;
      label: string;
    };
  }>;
};

export type ValueTreeNode<T extends ValueNode> = T & {
  depth: number;
  children: Array<ValueTreeNode<T>>;
};

export type SnapshotStep = {
  index: number;
  label: string;
  transactionId: string | null;
  description: string;
  date: string | null;
};

export type SnapshotResult = {
  steps: SnapshotStep[];
  snapshots: Array<Record<string, number>>;
};

function parseCode(code: string) {
  return code.split(".").map((part) => Number.parseInt(part, 10));
}

export function deriveSortOrderFromCode(code: string) {
  return parseCode(code)[parseCode(code).length - 1] ?? 0;
}

export function compareCodes(a: string, b: string) {
  const left = parseCode(a);
  const right = parseCode(b);
  const max = Math.max(left.length, right.length);

  for (let index = 0; index < max; index += 1) {
    const leftValue = left[index] ?? -1;
    const rightValue = right[index] ?? -1;

    if (leftValue !== rightValue) {
      return leftValue - rightValue;
    }
  }

  return 0;
}

export function sortValueNodes<T extends ValueNode>(nodes: T[]) {
  return [...nodes].sort((left, right) => {
    if (left.section !== right.section) {
      return TABLE_SECTIONS.indexOf(left.section) - TABLE_SECTIONS.indexOf(right.section);
    }

    const codeComparison = compareCodes(left.code, right.code);
    if (codeComparison !== 0) {
      return codeComparison;
    }

    if (left.sortOrder !== right.sortOrder) {
      return left.sortOrder - right.sortOrder;
    }

    return left.label.localeCompare(right.label, "it");
  });
}

export function buildValueTree<T extends ValueNode>(nodes: T[]) {
  const byParent = new Map<string | null, T[]>();

  for (const node of sortValueNodes(nodes)) {
    const key = node.parentId ?? null;
    const bucket = byParent.get(key) ?? [];
    bucket.push(node);
    byParent.set(key, bucket);
  }

  const buildBranch = (parentId: string | null, depth: number): Array<ValueTreeNode<T>> => {
    const branch = byParent.get(parentId) ?? [];
    return branch.map((node) => ({
      ...node,
      depth,
      children: buildBranch(node.id, depth + 1),
    }));
  };

  return buildBranch(null, 0);
}

export function findNodeDescendantIds(nodes: ValueNode[], nodeId: string) {
  const childrenByParent = new Map<string | null, ValueNode[]>();

  for (const node of nodes) {
    const bucket = childrenByParent.get(node.parentId ?? null) ?? [];
    bucket.push(node);
    childrenByParent.set(node.parentId ?? null, bucket);
  }

  const ids: string[] = [];
  const queue = [nodeId];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId) {
      continue;
    }

    const children = childrenByParent.get(currentId) ?? [];
    for (const child of children) {
      ids.push(child.id);
      queue.push(child.id);
    }
  }

  return ids;
}

export function getLeafNodeIds(nodes: ValueNode[], section?: TableSection) {
  const parentIds = new Set(nodes.map((node) => node.parentId).filter(Boolean));
  return nodes
    .filter((node) => (!section || node.section === section) && !parentIds.has(node.id))
    .map((node) => node.id);
}

export function validateNodePlacement(params: {
  code: string;
  section: TableSection;
  parentCode?: string | null;
  parentSection?: TableSection | null;
}) {
  const codeParts = params.code.split(".");

  if (!params.parentCode) {
    if (codeParts.length !== 1) {
      return "Una categoria radice deve avere un codice semplice come 1 o 2.";
    }

    return null;
  }

  if (params.parentSection && params.parentSection !== params.section) {
    return "La sezione deve coincidere con quella della categoria padre.";
  }

  if (!params.code.startsWith(`${params.parentCode}.`)) {
    return "Il codice deve iniziare con il codice del padre seguito da un nuovo livello.";
  }

  const parentParts = params.parentCode.split(".");
  if (codeParts.length !== parentParts.length + 1) {
    return "Ogni sottocategoria deve aggiungere un solo livello rispetto al padre.";
  }

  return null;
}

export function buildSnapshots(
  nodes: ValueNode[],
  transactions: TransactionWithAllocations[],
): SnapshotResult {
  const childrenByParent = new Map<string | null, ValueNode[]>();
  for (const node of nodes) {
    const key = node.parentId ?? null;
    const bucket = childrenByParent.get(key) ?? [];
    bucket.push(node);
    childrenByParent.set(key, bucket);
  }

  const rollup = (baseTotals: Record<string, number>) => {
    const totals = { ...baseTotals };

    const sumBranch = (nodeId: string) => {
      const children = childrenByParent.get(nodeId) ?? [];
      if (children.length === 0) {
        return totals[nodeId] ?? 0;
      }

      let total = totals[nodeId] ?? 0;
      for (const child of children) {
        total += sumBranch(child.id);
      }
      totals[nodeId] = total;
      return total;
    };

    for (const rootNode of childrenByParent.get(null) ?? []) {
      sumBranch(rootNode.id);
    }

    return totals;
  };

  const directTotals: Record<string, number> = {};
  const steps: SnapshotStep[] = [
    {
      index: 0,
      label: "Stato iniziale",
      transactionId: null,
      description: "Nessuna transazione applicata",
      date: null,
    },
  ];
  const snapshots: Array<Record<string, number>> = [rollup(directTotals)];

  for (const [index, transaction] of [...transactions].sort((a, b) => a.sequence - b.sequence).entries()) {
    for (const allocation of transaction.allocations) {
      directTotals[allocation.nodeId] = (directTotals[allocation.nodeId] ?? 0) + allocation.amountCents;
    }

    steps.push({
      index: index + 1,
      label:
        transaction.kind === "ADJUSTMENT"
          ? `Assestamento ${transaction.sequence}`
          : `Transazione ${transaction.sequence}`,
      transactionId: transaction.id,
      description: transaction.description,
      date: transaction.date instanceof Date ? transaction.date.toISOString() : transaction.date,
    });
    snapshots.push(rollup(directTotals));
  }

  return { steps, snapshots };
}

export function shouldRenderNode(
  node: ValueTreeNode<ValueNode>,
  totals: Record<string, number>,
): boolean {
  if (node.depth === 0) {
    return true;
  }

  if ((totals[node.id] ?? 0) > 0) {
    return true;
  }

  return node.children.some((child) => shouldRenderNode(child, totals));
}
