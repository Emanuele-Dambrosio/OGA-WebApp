import { PrismaClient } from "@prisma/client";
import { createSqliteAdapter } from "@/lib/prisma-adapter";

const prisma = new PrismaClient({
  adapter: createSqliteAdapter(),
});

type TemplateSeedNode = {
  code: string;
  label: string;
  parentCode: string | null;
  section: "FONTI" | "IMPIEGHI";
  sortOrder: number;
};

const templateNodes: TemplateSeedNode[] = [
  { code: "1", label: "Liquidità", parentCode: null, section: "IMPIEGHI", sortOrder: 1 },
  { code: "1.1", label: "Banca", parentCode: "1", section: "IMPIEGHI", sortOrder: 1 },
  { code: "1.2", label: "Cassa", parentCode: "1", section: "IMPIEGHI", sortOrder: 2 },
  { code: "2", label: "Crediti", parentCode: null, section: "IMPIEGHI", sortOrder: 2 },
  { code: "2.1", label: "Crediti verso Clienti", parentCode: "2", section: "IMPIEGHI", sortOrder: 1 },
  { code: "2.2", label: "Altri Crediti", parentCode: "2", section: "IMPIEGHI", sortOrder: 2 },
  { code: "3", label: "Spese di Investimento", parentCode: null, section: "IMPIEGHI", sortOrder: 3 },
  { code: "3.1", label: "Immobilizzazioni Immateriali", parentCode: "3", section: "IMPIEGHI", sortOrder: 1 },
  { code: "3.1.1", label: "Costi di Impianto", parentCode: "3.1", section: "IMPIEGHI", sortOrder: 1 },
  { code: "3.1.2", label: "Brevetti Industriali", parentCode: "3.1", section: "IMPIEGHI", sortOrder: 2 },
  { code: "3.2", label: "Immobilizzazioni Materiali", parentCode: "3", section: "IMPIEGHI", sortOrder: 2 },
  { code: "3.2.1", label: "Immobili", parentCode: "3.2", section: "IMPIEGHI", sortOrder: 1 },
  { code: "3.2.2", label: "Impianti e macchinario", parentCode: "3.2", section: "IMPIEGHI", sortOrder: 2 },
  { code: "3.2.3", label: "Altre Immobilizzazioni", parentCode: "3.2", section: "IMPIEGHI", sortOrder: 3 },
  { code: "3.2.4", label: "Anticipi a Fornitori", parentCode: "3.2", section: "IMPIEGHI", sortOrder: 4 },
  { code: "4", label: "Spese anticipate d’esercizio", parentCode: null, section: "IMPIEGHI", sortOrder: 4 },
  { code: "5", label: "Spese correnti", parentCode: null, section: "IMPIEGHI", sortOrder: 5 },
  { code: "5.1", label: "Spese di Acquisto materie", parentCode: "5", section: "IMPIEGHI", sortOrder: 1 },
  { code: "5.2", label: "Retribuzioni e Contenuti", parentCode: "5", section: "IMPIEGHI", sortOrder: 2 },
  { code: "5.3", label: "Spese generali industriali", parentCode: "5", section: "IMPIEGHI", sortOrder: 3 },
  { code: "5.4", label: "Spese generali di Amministrazione", parentCode: "5", section: "IMPIEGHI", sortOrder: 4 },
  { code: "5.5", label: "Spese Commerciali", parentCode: "5", section: "IMPIEGHI", sortOrder: 5 },
  { code: "5.6", label: "Altre spese e perdite", parentCode: "5", section: "IMPIEGHI", sortOrder: 6 },
  { code: "5.7", label: "Oneri Finanziari", parentCode: "5", section: "IMPIEGHI", sortOrder: 7 },
  { code: "6", label: "Capitale di Rischio", parentCode: null, section: "FONTI", sortOrder: 6 },
  { code: "6.1", label: "Capitale Sociale", parentCode: "6", section: "FONTI", sortOrder: 1 },
  { code: "7", label: "Capitale di Credito", parentCode: null, section: "FONTI", sortOrder: 7 },
  { code: "7.1", label: "Debiti verso Banche", parentCode: "7", section: "FONTI", sortOrder: 1 },
  { code: "7.2", label: "Altri Finanziamenti", parentCode: "7", section: "FONTI", sortOrder: 2 },
  { code: "8", label: "Debiti a Dilazione", parentCode: null, section: "FONTI", sortOrder: 8 },
  { code: "8.1", label: "Debiti verso Fornitori", parentCode: "8", section: "FONTI", sortOrder: 1 },
  { code: "8.2", label: "Debiti verso Dipendenti", parentCode: "8", section: "FONTI", sortOrder: 2 },
  { code: "8.3", label: "Debiti verso Enti", parentCode: "8", section: "FONTI", sortOrder: 3 },
  { code: "8.4", label: "Debiti Tributari", parentCode: "8", section: "FONTI", sortOrder: 4 },
  { code: "8.5", label: "Altri Debiti", parentCode: "8", section: "FONTI", sortOrder: 5 },
  { code: "9", label: "Ricavi anticipati d’esercizio", parentCode: null, section: "FONTI", sortOrder: 9 },
  { code: "10", label: "Ricavi di Vendita", parentCode: null, section: "FONTI", sortOrder: 10 },
  { code: "10.1", label: "Ricavi di Vendita del Prodotto", parentCode: "10", section: "FONTI", sortOrder: 1 },
  { code: "10.2", label: "Ricavi per Servizi", parentCode: "10", section: "FONTI", sortOrder: 2 },
  { code: "10.3", label: "Proventi Finanziari", parentCode: "10", section: "FONTI", sortOrder: 3 },
  { code: "10.4", label: "Altri Proventi", parentCode: "10", section: "FONTI", sortOrder: 4 },
];

async function main() {
  let upsertedNodes = 0;

  for (const node of templateNodes) {
    const parent = node.parentCode
      ? await prisma.templateNode.findUnique({
          where: {
            section_code: {
              section: node.section,
              code: node.parentCode,
            },
          },
          select: { id: true },
        })
      : null;

    if (node.parentCode && !parent) {
      throw new Error(`Nodo padre non trovato: ${node.section} ${node.parentCode}`);
    }

    await prisma.templateNode.upsert({
      where: {
        section_code: {
          section: node.section,
          code: node.code,
        },
      },
      create: {
        code: node.code,
        label: node.label,
        parentId: parent?.id ?? null,
        section: node.section,
        sortOrder: node.sortOrder,
      },
      update: {
        label: node.label,
        parentId: parent?.id ?? null,
        sortOrder: node.sortOrder,
      },
    });

    upsertedNodes += 1;
  }

  console.log(`Seed completato: ${upsertedNodes} categorie modello sincronizzate.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
