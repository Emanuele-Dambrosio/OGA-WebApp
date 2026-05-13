import { z } from "zod";

export const sectionSchema = z.enum(["FONTI", "IMPIEGHI"]);

const codePattern = /^\d+(?:\.\d+)*$/;

export const templateNodeAutoCreateSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Il nome della categoria e' obbligatorio.")
    .max(80, "Il nome della categoria e' troppo lungo."),
  parentId: z.string().trim().min(1, "Seleziona una categoria padre."),
  section: sectionSchema,
});

export const templateNodeMoveSchema = z.object({
  draggedId: z.string().trim().min(1),
  targetId: z.string().trim().min(1),
  placement: z.enum(["before", "child"]),
  section: sectionSchema,
});

export const templateNodePayloadSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Il nome della categoria e' obbligatorio.")
    .max(80, "Il nome della categoria e' troppo lungo."),
  code: z
    .string()
    .trim()
    .regex(codePattern, "Il codice deve usare una numerazione gerarchica come 1 o 1.2."),
  section: sectionSchema,
  parentId: z.string().trim().min(1).nullable().optional(),
});

export const exercisePayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Il titolo dell'esercizio e' obbligatorio.")
    .max(120, "Il titolo e' troppo lungo."),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const transactionAllocationSchema = z.object({
  nodeId: z.string().trim().min(1, "Seleziona una sottocategoria."),
  amountCents: z.coerce
    .number()
    .int("Gli importi devono essere espressi in centesimi.")
    .refine((value) => value !== 0, "Ogni allocazione deve essere diversa da zero."),
});

const transactionGroupSchema = z.array(transactionAllocationSchema);

export const transactionKindSchema = z.enum(["ORDINARY", "ADJUSTMENT"]);

export const exercisePeriodCreateSchema = z.object({
  year: z.coerce
    .number()
    .int()
    .min(1900, "Anno non valido.")
    .max(2100, "Anno non valido."),
});

export const transactionPayloadSchema = z.object({
  exercisePeriodId: z.string().trim().min(1, "Seleziona un periodo contabile."),
  kind: transactionKindSchema.optional().default("ORDINARY"),
  date: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Inserisci una data e ora valide."),
  description: z
    .string()
    .trim()
    .min(1, "La descrizione e' obbligatoria.")
    .max(160, "La descrizione e' troppo lunga."),
  amountCents: z.coerce
    .number()
    .int("Il valore della transazione deve essere espresso in centesimi.")
    .positive("Il valore della transazione deve essere maggiore di zero."),
  fontiAllocations: transactionGroupSchema,
  impieghiAllocations: transactionGroupSchema,
});

export type TemplateNodeAutoCreatePayload = z.infer<typeof templateNodeAutoCreateSchema>;
export type TemplateNodeMovePayload = z.infer<typeof templateNodeMoveSchema>;
export type TemplateNodePayload = z.infer<typeof templateNodePayloadSchema>;
export type ExercisePayload = z.infer<typeof exercisePayloadSchema>;
export type TransactionPayload = z.infer<typeof transactionPayloadSchema>;
export type ExercisePeriodCreatePayload = z.infer<typeof exercisePeriodCreateSchema>;
