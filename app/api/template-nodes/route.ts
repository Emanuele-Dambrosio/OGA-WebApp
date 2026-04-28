import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { deriveSortOrderFromCode, validateNodePlacement } from "@/lib/value-table";
import { templateNodePayloadSchema } from "@/lib/validators";

export async function GET() {
  const nodes = await db.templateNode.findMany();
  return Response.json({ nodes });
}

export async function POST(request: Request) {
  const payloadResult = templateNodePayloadSchema.safeParse(await request.json());

  if (!payloadResult.success) {
    return jsonError(payloadResult.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = payloadResult.data;
  const parentId = payload.parentId ?? null;
  const parent = parentId ? await db.templateNode.findUnique({ where: { id: parentId } }) : null;

  if (parentId && !parent) {
    return jsonError("La categoria padre selezionata non esiste.");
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
    },
  });

  if (duplicate) {
    return jsonError("Esiste gia' una categoria con questo codice nella stessa sezione.");
  }

  const node = await db.templateNode.create({
    data: {
      label: payload.label,
      code: payload.code,
      sortOrder: deriveSortOrderFromCode(payload.code),
      section: payload.section,
      parentId,
    },
  });

  return Response.json({ node }, { status: 201 });
}
