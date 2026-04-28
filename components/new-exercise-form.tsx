"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type NewExerciseFormProps = {
  onCreated?: (exerciseId: string) => void;
  submitLabel?: string;
  className?: string;
};

export function NewExerciseForm({
  onCreated,
  submitLabel = "Crea esercizio",
  className = "space-y-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200",
}: NewExerciseFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/exercises", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title, notes }),
      });

      const payload = (await response.json()) as { error?: string; exercise?: { id: string } };

      if (!response.ok || !payload.exercise) {
        setError(payload.error ?? "Impossibile creare l'esercizio.");
        return;
      }

      router.refresh();
      onCreated?.(payload.exercise.id);

      if (!onCreated) {
        router.push(`/exercises/${payload.exercise.id}`);
      }
    } catch {
      setError("Si e' verificato un problema durante la creazione dell'esercizio.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="space-y-2">
        <label htmlFor="exercise-title" className="text-sm font-medium text-slate-700">
          Titolo esercizio
        </label>
        <input
          id="exercise-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Esercizio 1 - Tavola valori"
          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="exercise-notes" className="text-sm font-medium text-slate-700">
          Note facoltative
        </label>
        <textarea
          id="exercise-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Ad esempio: simulazione pre-esame."
          rows={4}
          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-500"
        />
      </div>

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-full bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {isSubmitting ? "Creazione in corso..." : submitLabel}
      </button>
    </form>
  );
}
