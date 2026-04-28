import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { sortValueNodes } from "@/lib/value-table";
import { exercisePayloadSchema } from "@/lib/validators";

export async function GET() {
  const exercises = await db.exercise.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          nodes: true,
          transactions: true,
        },
      },
    },
  });

  return Response.json({ exercises });
}

export async function POST(request: Request) {
  const payloadResult = exercisePayloadSchema.safeParse(await request.json());

  if (!payloadResult.success) {
    return jsonError(payloadResult.error.issues[0]?.message ?? "Dati non validi.");
  }

  const payload = payloadResult.data;
  const templateNodes = sortValueNodes(await db.templateNode.findMany());

  if (templateNodes.length === 0) {
    return jsonError(
      "Prima di creare un esercizio devi configurare almeno una categoria nella tavola base.",
    );
  }

  const exercise = await db.$transaction(async (tx) => {
    const createdExercise = await tx.exercise.create({
      data: {
        title: payload.title,
        notes: payload.notes || null,
      },
    });

    const templateToExerciseId = new Map<string, string>();

    for (const templateNode of templateNodes) {
      const createdNode = await tx.exerciseNode.create({
        data: {
          exerciseId: createdExercise.id,
          label: templateNode.label,
          code: templateNode.code,
          sortOrder: templateNode.sortOrder,
          section: templateNode.section,
          templateId: templateNode.id,
          parentId: templateNode.parentId
            ? templateToExerciseId.get(templateNode.parentId) ?? null
            : null,
        },
      });

      templateToExerciseId.set(templateNode.id, createdNode.id);
    }

    return createdExercise;
  });

  return Response.json({ exercise }, { status: 201 });
}
