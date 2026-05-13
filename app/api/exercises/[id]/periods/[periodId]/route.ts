import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { z } from "zod";

const closeBodySchema = z.object({
  action: z.literal("close"),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; periodId: string }> },
) {
  const { id, periodId } = await context.params;

  const period = await db.exercisePeriod.findFirst({
    where: { id: periodId, exerciseId: id },
  });

  if (!period) {
    return jsonError("Periodo non trovato.", 404);
  }

  const parsed = closeBodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError("Azione non valida.");
  }

  if (period.status === "CLOSED") {
    return jsonError("Questo periodo e' gia' chiuso.");
  }

  const updated = await db.exercisePeriod.update({
    where: { id: periodId },
    data: {
      status: "CLOSED",
      closedAt: new Date(),
    },
  });

  return Response.json({ period: updated });
}
