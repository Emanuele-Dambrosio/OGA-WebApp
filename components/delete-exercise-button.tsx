"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type DeleteExerciseButtonProps = {
  exerciseId: string;
  exerciseTitle: string;
};

export function DeleteExerciseButton({
  exerciseId,
  exerciseTitle,
}: DeleteExerciseButtonProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    const confirmed = window.confirm(
      `Vuoi eliminare definitivamente l'esercizio "${exerciseTitle}"?`,
    );

    if (!confirmed) {
      return;
    }

    setIsDeleting(true);

    try {
      const response = await fetch(`/api/exercises/${exerciseId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        window.alert(payload.error ?? "Impossibile eliminare l'esercizio.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      window.alert("Si e' verificato un problema durante l'eliminazione dell'esercizio.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isDeleting}
      className="rounded-full bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isDeleting ? "Eliminazione..." : "Elimina esercizio"}
    </button>
  );
}
