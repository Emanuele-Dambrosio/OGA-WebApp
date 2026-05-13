"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export type ExercisePeriodSummary = {
  id: string;
  year: number;
  status: "OPEN" | "CLOSED";
  transactionCount: number;
};

type ExercisePeriodBarProps = {
  exerciseId: string;
  periods: ExercisePeriodSummary[];
  selectedPeriodId: string | null;
  currentView: "transactions" | "table";
};

export function ExercisePeriodBar({
  exerciseId,
  periods,
  selectedPeriodId,
  currentView,
}: ExercisePeriodBarProps) {
  const router = useRouter();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [yearInput, setYearInput] = useState(String(new Date().getFullYear()));
  const [formError, setFormError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const selected = periods.find((p) => p.id === selectedPeriodId) ?? null;
  const openPeriod = periods.find((p) => p.status === "OPEN");

  useEffect(() => {
    if (!isCreateOpen) {
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isCreateOpen]);

  function queryForPeriod(periodId: string) {
    const params = new URLSearchParams();
    params.set("view", currentView);
    params.set("period", periodId);
    return `?${params.toString()}`;
  }

  async function handleCreatePeriod(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setIsWorking(true);

    try {
      const year = Number.parseInt(yearInput, 10);
      if (!Number.isFinite(year)) {
        setFormError("Inserisci un anno valido.");
        setIsWorking(false);
        return;
      }

      const response = await fetch(`/api/exercises/${exerciseId}/periods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year }),
      });
      const payload = (await response.json()) as { period?: { id: string }; error?: string };

      if (!response.ok) {
        setFormError(payload.error ?? "Impossibile creare il periodo.");
        setIsWorking(false);
        return;
      }

      const newId = payload.period?.id;
      setIsCreateOpen(false);
      if (newId) {
        router.push(`/exercises/${exerciseId}${queryForPeriod(newId)}`);
      } else {
        router.refresh();
      }
    } catch {
      setFormError("Si e' verificato un problema durante la creazione del periodo.");
    } finally {
      setIsWorking(false);
    }
  }

  async function handleClosePeriod(periodId: string) {
    const confirmed = window.confirm(
      "Chiudere il periodo contabile? Non potrai piu' aggiungere transazioni ordinarie; solo registrazioni di assestamento.",
    );
    if (!confirmed) {
      return;
    }

    setIsWorking(true);
    try {
      const response = await fetch(`/api/exercises/${exerciseId}/periods/${periodId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close" }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        window.alert(payload.error ?? "Impossibile chiudere il periodo.");
        return;
      }
      router.refresh();
    } catch {
      window.alert("Si e' verificato un problema durante la chiusura.");
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Periodo di esercizio</h3>
            <p className="mt-1 text-sm text-slate-600">
              Ogni anno contabile ha le proprie transazioni. Chiudi il periodo per registrare solo assestamenti.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setYearInput(String(new Date().getFullYear()));
                setIsCreateOpen(true);
              }}
              disabled={isWorking || Boolean(openPeriod)}
              title={
                openPeriod
                  ? "Chiudi il periodo aperto prima di crearne uno nuovo"
                  : "Nuovo periodo contabile"
              }
              className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              Nuovo anno
            </button>
            {selected?.status === "OPEN" ? (
              <button
                type="button"
                onClick={() => handleClosePeriod(selected.id)}
                disabled={isWorking}
                className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-800 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Chiudi periodo
              </button>
            ) : null}
          </div>
        </div>

        {periods.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            Crea un periodo (es. 2025) prima di inserire transazioni.
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {periods.map((period) => {
              const active = period.id === selectedPeriodId;
              return (
                <Link
                  key={period.id}
                  href={`/exercises/${exerciseId}${queryForPeriod(period.id)}`}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-900"
                      : "bg-white/60 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
                  }`}
                >
                  <span>{period.year}</span>
                  <span
                    className={
                      period.status === "OPEN"
                        ? "text-emerald-700"
                        : "text-slate-500"
                    }
                  >
                    {period.status === "OPEN" ? "Aperto" : "Chiuso"}
                  </span>
                  <span className="tabular-nums text-slate-500">({period.transactionCount})</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {isCreateOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-period-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <h2 id="new-period-title" className="text-lg font-semibold text-slate-900">
              Nuovo periodo contabile
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Indica l&apos;anno (es. 2025). Le date delle transazioni dovranno appartenere a quest&apos;anno.
            </p>
            <form onSubmit={handleCreatePeriod} className="mt-4 space-y-4">
              <div className="space-y-2">
                <label htmlFor="period-year" className="text-sm font-medium text-slate-700">
                  Anno
                </label>
                <input
                  id="period-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={yearInput}
                  onChange={(e) => setYearInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-slate-500"
                />
              </div>
              {formError ? (
                <p className="text-sm text-rose-700">{formError}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isWorking}
                  className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
                >
                  {isWorking ? "Creazione..." : "Crea periodo"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200"
                >
                  Annulla
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
