import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function DELETE(
  _request: Request,
  context: RouteContext<"/api/exercises/[id]">,
) {
  const { id } = await context.params;

  const exercise = await db.exercise.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!exercise) {
    return jsonError("Esercizio non trovato.", 404);
  }

  await db.exercise.delete({
    where: { id },
  });

  return Response.json({ ok: true });
}
