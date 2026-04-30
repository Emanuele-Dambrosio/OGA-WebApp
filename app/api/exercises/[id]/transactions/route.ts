import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { getLeafNodeIds } from "@/lib/value-table";
import { transactionPayloadSchema } from "@/lib/validators";
import type { ExerciseNode } from "@prisma/client";

async function getExerciseNodes(exerciseId: string) {
  const exercise = await db.exercise.findUnique({
    where: { id: exerciseId },
    include: {
      nodes: true,
    },
  });

  return exercise;
}

export async function GET(
  _request: Request,
  context: RouteContext<"/api/exercises/[id]/transactions">,
) {
  const { id } = await context.params;
  const exercise = await getExerciseNodes(id);

  if (!exercise) {
    return jsonError("Esercizio non trovato.", 404);
  }

  const transactions = await db.transaction.findMany({
    where: { exerciseId: id },
    orderBy: { sequence: "asc" },
    include: {
      allocations: {
        include: {
          node: true,
        },
      },
    },
  });

  return Response.json({ transactions });
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/exercises/[id]/transactions">,
) {
  const { id } = await context.params;
  const exercise = await getExerciseNodes(id);

  if (!exercise) {
    return jsonError("Esercizio non trovato.", 404);
  }

  const payloadResult = transactionPayloadSchema.safeParse(await request.json());
  if (!payloadResult.success) {
    return jsonError(payloadResult.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = payloadResult.data;
  if (payload.fontiAllocations.length + payload.impieghiAllocations.length === 0) {
    return jsonError("Inserisci almeno una categoria per la transazione.");
  }

  const exerciseNodes: ExerciseNode[] = exercise.nodes;
  const nodeById = new Map(exerciseNodes.map((node) => [node.id, node]));
  const allowedLeafIdsBySection = {
    FONTI: new Set(getLeafNodeIds(exerciseNodes, "FONTI")),
    IMPIEGHI: new Set(getLeafNodeIds(exerciseNodes, "IMPIEGHI")),
  };

  const validateAllocations = (
    allocations: typeof payload.fontiAllocations,
    section: "FONTI" | "IMPIEGHI",
  ) => {
    const duplicateNodeIds = new Set<string>();

    for (const allocation of allocations) {
      if (duplicateNodeIds.has(allocation.nodeId)) {
        return "Non puoi allocare due volte la stessa sottocategoria nella stessa sezione.";
      }
      duplicateNodeIds.add(allocation.nodeId);

      const node = nodeById.get(allocation.nodeId);
      if (!node || node.exerciseId !== id) {
        return "Una delle categorie selezionate non appartiene a questo esercizio.";
      }

      if (node.section !== section) {
        return `Le allocazioni ${section === "FONTI" ? "Fonti" : "Impieghi"} devono restare nella propria sezione.`;
      }

      if (!allowedLeafIdsBySection[section].has(node.id)) {
        return "Le allocazioni possono essere assegnate solo a categorie foglia.";
      }
    }

    return null;
  };

  const fontiError = validateAllocations(payload.fontiAllocations, "FONTI");
  if (fontiError) {
    return jsonError(fontiError);
  }

  const impieghiError = validateAllocations(payload.impieghiAllocations, "IMPIEGHI");
  if (impieghiError) {
    return jsonError(impieghiError);
  }

  const movementBuckets = [
    payload.fontiAllocations
      .filter((allocation) => allocation.amountCents > 0)
      .reduce((sum, allocation) => sum + allocation.amountCents, 0),
    payload.fontiAllocations
      .filter((allocation) => allocation.amountCents < 0)
      .reduce((sum, allocation) => sum + Math.abs(allocation.amountCents), 0),
    payload.impieghiAllocations
      .filter((allocation) => allocation.amountCents > 0)
      .reduce((sum, allocation) => sum + allocation.amountCents, 0),
    payload.impieghiAllocations
      .filter((allocation) => allocation.amountCents < 0)
      .reduce((sum, allocation) => sum + Math.abs(allocation.amountCents), 0),
  ].filter((bucket) => bucket > 0);

  if (payload.amountCents <= 0) {
    return jsonError("Il valore della transazione deve essere maggiore di zero.");
  }

  if (movementBuckets.length === 0) {
    return jsonError("Gli importi delle categorie devono essere diversi da zero.");
  }

  if (!movementBuckets.every((bucket) => bucket === payload.amountCents)) {
    return jsonError(
      "Il valore della transazione deve coincidere con ogni gruppo di aumenti o diminuzioni coinvolto nella categorizzazione.",
    );
  }

  const lastTransaction = await db.transaction.findFirst({
    where: { exerciseId: id },
    orderBy: { sequence: "desc" },
    select: { sequence: true },
  });

  const transaction = await db.transaction.create({
    data: {
      exerciseId: id,
      sequence: (lastTransaction?.sequence ?? 0) + 1,
      date: new Date(payload.date),
      description: payload.description,
      amountCents: payload.amountCents,
      allocations: {
        create: [...payload.fontiAllocations, ...payload.impieghiAllocations].map((allocation) => ({
          nodeId: allocation.nodeId,
          amountCents: allocation.amountCents,
        })),
      },
    },
    include: {
      allocations: {
        include: {
          node: true,
        },
      },
    },
  });

  return Response.json({ transaction }, { status: 201 });
}
