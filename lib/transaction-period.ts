import type { ExercisePeriodStatus, TransactionKind } from "@prisma/client";

export function transactionDateMatchesPeriodYear(date: Date, year: number) {
  return date.getFullYear() === year;
}

export function assertTransactionDateMatchesPeriodYear(date: Date, year: number) {
  if (!transactionDateMatchesPeriodYear(date, year)) {
    return "La data della transazione deve appartenere all'anno del periodo selezionato.";
  }
  return null;
}

export function assertKindAllowedForPeriodStatus(kind: TransactionKind, status: ExercisePeriodStatus) {
  if (kind === "ORDINARY" && status !== "OPEN") {
    return "Le transazioni ordinarie sono consentite solo con il periodo ancora aperto.";
  }
  if (kind === "ADJUSTMENT" && status !== "CLOSED") {
    return "Le transazioni di assestamento sono consentite solo dopo la chiusura del periodo.";
  }
  return null;
}

export function assertCanModifyOrdinaryAfterClose(kind: TransactionKind, status: ExercisePeriodStatus) {
  if (kind === "ORDINARY" && status !== "OPEN") {
    return "Non puoi modificare o eliminare transazioni ordinarie dopo la chiusura del periodo.";
  }
  return null;
}
