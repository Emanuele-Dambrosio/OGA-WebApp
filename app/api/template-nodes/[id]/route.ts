import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import {
  deriveSortOrderFromCode,
  findNodeDescendantIds,
  validateNodePlacement,
} from "@/lib/value-table";
import { templateNodePayloadSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/template-nodes/[id]">,
) {
  const { id } = await context.params;
  const existingNode = await db.templateNode.findUnique({ where: { id } });

  if (!existingNode) {
    return jsonError("Categoria non trovata.", 404);
  }

  const payloadResult = templateNodePayloadSchema.safeParse(await request.json());
  if (!payloadResult.success) {
    return jsonError(payloadResult.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = payloadResult.data;
  const parentId = payload.parentId ?? null;
  const allNodes = await db.templateNode.findMany();
  const descendantIds = findNodeDescendantIds(allNodes, id);

  if (parentId === id || descendantIds.includes(parentId ?? "")) {
    return jsonError("Una categoria non puo' essere figlia di se stessa o di un suo discendente.");
  }

  const parent = parentId ? allNodes.find((node) => node.id === parentId) ?? null : null;
  if (parentId && !parent) {
    return jsonError("La categoria padre selezionata non esiste.");
  }

  const structuralChange =
    payload.code !== existingNode.code ||
    payload.section !== existingNode.section ||
    parentId !== existingNode.parentId;

  if (structuralChange && descendantIds.length > 0) {
    return jsonError(
      "Per questo MVP non puoi cambiare codice, sezione o padre di una categoria che ha gia' sottocategorie.",
    );
  }

  const placementError = validateNodePlacement({
    code: payload.code,
    section: payload.section,
    parentCode: parent?.code,
    parentSection: parent?.section,
  });

  if (placementError) {
    return jsonError(placementError);
  }

  const duplicate = await db.templateNode.findFirst({
    where: {
      section: payload.section,
      code: payload.code,
      NOT: { id },
    },
  });

  if (duplicate) {
    return jsonError("Esiste gia' una categoria con questo codice nella stessa sezione.");
  }

  const node = await db.templateNode.update({
    where: { id },
    data: {
      label: payload.label,
      code: payload.code,
      sortOrder: deriveSortOrderFromCode(payload.code),
      section: payload.section,
      parentId,
    },
  });

  return Response.json({ node });
}

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/template-nodes/[id]">,
) {
  const { id } = await context.params;
  const existingNode = await db.templateNode.findUnique({ where: { id } });

  if (!existingNode) {
    return jsonError("Categoria non trovata.", 404);
  }

  await db.templateNode.delete({ where: { id } });
  return Response.json({ ok: true });
}
