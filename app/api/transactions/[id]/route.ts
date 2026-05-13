import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import {
  assertCanModifyOrdinaryAfterClose,
  assertTransactionDateMatchesPeriodYear,
} from "@/lib/transaction-period";
import { getLeafNodeIds } from "@/lib/value-table";
import { transactionPayloadSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/transactions/[id]">,
) {
  const { id } = await context.params;
  const existingTransaction = await db.transaction.findUnique({
    where: { id },
    include: {
      exercisePeriod: true,
      exercise: {
        include: {
          nodes: true,
        },
      },
    },
  });

  if (!existingTransaction) {
    return jsonError("Transazione non trovata.", 404);
  }

  const modifyBlock = assertCanModifyOrdinaryAfterClose(
    existingTransaction.kind,
    existingTransaction.exercisePeriod.status,
  );
  if (modifyBlock) {
    return jsonError(modifyBlock);
  }

  const payloadResult = transactionPayloadSchema.safeParse(await request.json());
  if (!payloadResult.success) {
    return jsonError(payloadResult.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = payloadResult.data;

  if (payload.exercisePeriodId !== existingTransaction.exercisePeriodId) {
    return jsonError("Non puoi spostare la transazione su un altro periodo.");
  }

  if (payload.kind !== existingTransaction.kind) {
    return jsonError("Non puoi cambiare la tipologia della transazione.");
  }

  const txDate = new Date(payload.date);
  const dateError = assertTransactionDateMatchesPeriodYear(txDate, existingTransaction.exercisePeriod.year);
  if (dateError) {
    return jsonError(dateError);
  }

  if (payload.fontiAllocations.length + payload.impieghiAllocations.length === 0) {
    return jsonError("Inserisci almeno una categoria per la transazione.");
  }

  const nodeById = new Map(existingTransaction.exercise.nodes.map((node) => [node.id, node]));
  const allowedLeafIdsBySection = {
    FONTI: new Set(getLeafNodeIds(existingTransaction.exercise.nodes, "FONTI")),
    IMPIEGHI: new Set(getLeafNodeIds(existingTransaction.exercise.nodes, "IMPIEGHI")),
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
      if (!node) {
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

  const transaction = await db.$transaction(async (tx) => {
    await tx.transactionAllocation.deleteMany({
      where: { transactionId: id },
    });

    return tx.transaction.update({
      where: { id },
      data: {
        date: txDate,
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
  });

  return Response.json({ transaction });
}

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/transactions/[id]">,
) {
  const { id } = await context.params;
  const existingTransaction = await db.transaction.findUnique({
    where: { id },
    include: { exercisePeriod: true },
  });

  if (!existingTransaction) {
    return jsonError("Transazione non trovata.", 404);
  }

  const modifyBlock = assertCanModifyOrdinaryAfterClose(
    existingTransaction.kind,
    existingTransaction.exercisePeriod.status,
  );
  if (modifyBlock) {
    return jsonError(modifyBlock);
  }

  await db.transaction.delete({ where: { id } });
  return Response.json({ ok: true });
}
