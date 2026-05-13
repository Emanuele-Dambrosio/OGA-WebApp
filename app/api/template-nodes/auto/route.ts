import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import {
  computeNextChildCode,
} from "@/lib/template-tree-ops";
import { deriveSortOrderFromCode, validateNodePlacement } from "@/lib/value-table";
import { templateNodeAutoCreateSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const parsed = templateNodeAutoCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = parsed.data;
  const parent = await db.templateNode.findUnique({
    where: { id: payload.parentId },
  });

  if (!parent || parent.section !== payload.section) {
    return jsonError("La categoria padre non esiste o non appartiene alla sezione indicata.");
  }

  const siblings = await db.templateNode.findMany({
    where: {
      section: payload.section,
      parentId: payload.parentId,
    },
    select: { code: true },
  });

  const code = computeNextChildCode(parent.code, siblings);
  const placementError = validateNodePlacement({
    code,
    section: payload.section,
    parentCode: parent.code,
    parentSection: parent.section,
  });

  if (placementError) {
    return jsonError(placementError);
  }

  const duplicate = await db.templateNode.findFirst({
    where: { section: payload.section, code },
  });

  if (duplicate) {
    return jsonError("Esiste gia' una categoria con questo codice nella stessa sezione.");
  }

  const node = await db.templateNode.create({
    data: {
      label: payload.label,
      code,
      sortOrder: deriveSortOrderFromCode(code),
      section: payload.section,
      parentId: payload.parentId,
    },
  });

  return Response.json({ node }, { status: 201 });
}
