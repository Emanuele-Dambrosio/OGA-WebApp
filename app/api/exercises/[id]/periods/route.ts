import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { exercisePeriodCreateSchema } from "@/lib/validators";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  const exercise = await db.exercise.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!exercise) {
    return jsonError("Esercizio non trovato.", 404);
  }

  const periods = await db.exercisePeriod.findMany({
    where: { exerciseId: id },
    orderBy: { year: "desc" },
    select: {
      id: true,
      year: true,
      status: true,
      closedAt: true,
      createdAt: true,
      _count: { select: { transactions: true } },
    },
  });

  return Response.json({ periods });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  const exercise = await db.exercise.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!exercise) {
    return jsonError("Esercizio non trovato.", 404);
  }

  const parsed = exercisePeriodCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Dati non validi.");
  }

  const { year } = parsed.data;

  const existingOpen = await db.exercisePeriod.findFirst({
    where: { exerciseId: id, status: "OPEN" },
  });

  if (existingOpen) {
    return jsonError(
      "Esiste gia' un periodo aperto. Chiudilo prima di crearne uno nuovo per un altro anno.",
    );
  }

  const duplicateYear = await db.exercisePeriod.findFirst({
    where: { exerciseId: id, year },
  });

  if (duplicateYear) {
    return jsonError(`Il periodo per l'anno ${year} esiste gia'.`);
  }

  const period = await db.exercisePeriod.create({
    data: {
      exerciseId: id,
      year,
      status: "OPEN",
    },
  });

  return Response.json({ period }, { status: 201 });
}
