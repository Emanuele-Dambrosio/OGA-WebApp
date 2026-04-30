import { PageShell } from "@/components/page-shell";
import { TemplateEditor } from "@/components/template-editor";
import { db } from "@/lib/db";
import { sortValueNodes } from "@/lib/value-table";

export const dynamic = "force-dynamic";

export default async function ValueTableSettingsPage() {
  const nodes = sortValueNodes(await db.templateNode.findMany()).map((node) => ({
    id: node.id,
    label: node.label,
    code: node.code,
    sortOrder: node.sortOrder,
    section: node.section,
    parentId: node.parentId,
  }));

  return (
    <PageShell
      title="Tavola base globale"
      description="Qui definisci la struttura da riusare nei nuovi esercizi: codici numerici, sezioni, gerarchie e ordine di visualizzazione."
    >
      <TemplateEditor initialNodes={nodes} />
    </PageShell>
  );
}
