export function resolveSelectedExercisePeriodId(
  periods: { id: string; year: number; status: string }[],
  requested: string | undefined,
): string | null {
  if (requested && periods.some((p) => p.id === requested)) {
    return requested;
  }
  const open = periods.find((p) => p.status === "OPEN");
  if (open) {
    return open.id;
  }
  const sorted = [...periods].sort((a, b) => b.year - a.year);
  return sorted[0]?.id ?? null;
}
