import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import {
  applyTemplateMove,
  isLockedTemplateRoot,
  rebuildSectionCodesFromChildOrder,
  type TemplateFlatNode,
} from "@/lib/template-tree-ops";
import { templateNodeMoveSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const parsed = templateNodeMoveSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Dati non validi.");
  }

  const { draggedId, targetId, placement, section } = parsed.data;

  const allRows = await db.templateNode.findMany({
    where: { section },
    select: { id: true, parentId: true, code: true, section: true },
  });

  const flat: TemplateFlatNode[] = allRows.map((r) => ({
    id: r.id,
    parentId: r.parentId,
    code: r.code,
    section: r.section,
  }));

  const dragged = flat.find((n) => n.id === draggedId);
  if (!dragged || isLockedTemplateRoot(dragged)) {
    return jsonError("Questa categoria non puo' essere spostata.");
  }

  const applied = applyTemplateMove(flat, section, draggedId, targetId, placement);
  if (!applied.ok) {
    return jsonError(applied.message);
  }

  const updates = rebuildSectionCodesFromChildOrder(flat, section, applied.childOrder);

  const tempPrefix = "_tmp_";
  try {
    await db.$transaction(async (tx) => {
      for (const u of updates) {
        await tx.templateNode.update({
          where: { id: u.id },
          data: { code: `${tempPrefix}${u.id}` },
        });
      }
      for (const u of updates) {
        await tx.templateNode.update({
          where: { id: u.id },
          data: {
            code: u.code,
            parentId: u.parentId,
            sortOrder: u.sortOrder,
          },
        });
      }
    });
  } catch {
    return jsonError("Impossibile aggiornare la struttura. Riprova.");
  }

  const nodes = await db.templateNode.findMany();
  return Response.json({ ok: true, nodes });
}
