// VK EXPERIMENTAL (hidden-projects): plugin-owned hidden BB projects stored as reserved rows in `plugin_kv`.
// Zero DB migrations or schema edits: hidden projects stay standard rows in `projects` (so get/threads/skills/delete
// work identically) and are filtered out of public project listings & sidebar bootstrap unless `includeHidden` is set.
import { and, eq } from "drizzle-orm";
import type { DbConnection, DbQueryConnection, DbTransaction } from "../connection.js";
import { pluginKv } from "../schema.js";

export const VK_HIDDEN_PROJECTS_PLUGIN_ID = "__vk.hidden-projects";

export interface VkHiddenProjectRecord {
  originPluginId: string | null;
  createdAt: number;
}

export function listVkHiddenProjectIds(db: DbQueryConnection): Set<string> {
  const rows = db
    .select({ key: pluginKv.key })
    .from(pluginKv)
    .where(eq(pluginKv.pluginId, VK_HIDDEN_PROJECTS_PLUGIN_ID))
    .all();
  return new Set(rows.map((row) => row.key));
}

export function isVkHiddenProject(
  db: DbQueryConnection,
  projectId: string,
): boolean {
  return (
    db
      .select({ key: pluginKv.key })
      .from(pluginKv)
      .where(
        and(
          eq(pluginKv.pluginId, VK_HIDDEN_PROJECTS_PLUGIN_ID),
          eq(pluginKv.key, projectId),
        ),
      )
      .get() !== undefined
  );
}

export function markVkProjectHidden(
  db: DbConnection | DbTransaction,
  projectId: string,
  originPluginId?: string | null,
): void {
  const now = Date.now();
  const value = JSON.stringify({
    originPluginId: originPluginId ?? null,
    createdAt: now,
  } satisfies VkHiddenProjectRecord);
  db.insert(pluginKv)
    .values({
      pluginId: VK_HIDDEN_PROJECTS_PLUGIN_ID,
      key: projectId,
      value,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [pluginKv.pluginId, pluginKv.key],
      set: { value, updatedAt: now },
    })
    .run();
}

export function clearVkHiddenProject(
  db: DbConnection | DbTransaction,
  projectId: string,
): void {
  db.delete(pluginKv)
    .where(
      and(
        eq(pluginKv.pluginId, VK_HIDDEN_PROJECTS_PLUGIN_ID),
        eq(pluginKv.key, projectId),
      ),
    )
    .run();
}

export function filterVisibleVkProjects<T extends { id: string }>(
  db: DbQueryConnection,
  rows: T[],
): T[] {
  if (rows.length === 0) return rows;
  const hiddenIds = listVkHiddenProjectIds(db);
  if (hiddenIds.size === 0) return rows;
  return rows.filter((row) => !hiddenIds.has(row.id));
}
