"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { NewExerciseForm } from "@/components/new-exercise-form";

export function CreateExerciseModal() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  function closeModal() {
    setIsOpen(false);
  }

  function handleCreated(exerciseId: string) {
    setIsOpen(false);
    router.push(`/exercises/${exerciseId}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
      >
        Nuovo esercizio
      </button>

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-exercise-title"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl ring-1 ring-slate-200"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 id="create-exercise-title" className="text-2xl font-semibold text-slate-900">
                  Crea un nuovo esercizio
                </h2>
                <p className="text-sm leading-6 text-slate-600">
                  Dai un nome all&apos;esercizio e crea subito una nuova card nella lista.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-full bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
              >
                Chiudi
              </button>
            </div>

            <NewExerciseForm
              onCreated={handleCreated}
              submitLabel="Crea e apri esercizio"
              className="space-y-5"
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
