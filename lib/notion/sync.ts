import {
  Client,
  isFullPageOrDataSource,
  type DataSourceObjectResponse,
  type PageObjectResponse,
} from "@notionhq/client";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Upper bound on search results scanned per sync. Database rows are skipped
 * but still count, since Notion search cannot exclude them server-side.
 */
export const MAX_SCANNED = 30000;
const UPSERT_CHUNK = 500;

export type NotionItemRow = {
  id: string;
  object: "page" | "data_source";
  title: string;
  url: string;
  icon: string | null;
  parent_type: string | null;
  parent_id: string | null;
  in_trash: boolean;
  created_time: string;
  last_edited_time: string;
  synced_at: string;
};

function plainText(richText: Array<{ plain_text: string }>): string {
  return richText.map((t) => t.plain_text).join("").trim();
}

function pageTitle(page: PageObjectResponse): string {
  for (const property of Object.values(page.properties)) {
    if (property.type === "title") {
      return plainText(property.title);
    }
  }
  return "";
}

function parentOf(parent: { type: string }): {
  parent_type: string;
  parent_id: string | null;
} {
  const id = (parent as Record<string, unknown>)[parent.type];
  return {
    parent_type: parent.type,
    parent_id: typeof id === "string" ? id : null,
  };
}

export function toRow(
  item: PageObjectResponse | DataSourceObjectResponse,
  syncedAt: string,
): NotionItemRow {
  return {
    id: item.id,
    object: item.object,
    title: item.object === "page" ? pageTitle(item) : plainText(item.title),
    url: item.url,
    icon: item.icon?.type === "emoji" ? item.icon.emoji : null,
    ...parentOf(item.parent),
    in_trash: item.in_trash,
    created_time: item.created_time,
    last_edited_time: item.last_edited_time,
    synced_at: syncedAt,
  };
}

/** Pages that are rows of a database (data source), not standalone pages. */
export function isDatabaseRow(
  row: Pick<NotionItemRow, "object" | "parent_type">,
): boolean {
  return (
    row.object === "page" &&
    (row.parent_type === "data_source_id" || row.parent_type === "database_id")
  );
}

async function searchAll(
  notion: Client,
  value: "page" | "data_source",
  syncedAt: string,
  keep: (row: NotionItemRow) => boolean,
  maxScanned: number,
): Promise<{ rows: NotionItemRow[]; scanned: number; truncated: boolean }> {
  const rows: NotionItemRow[] = [];
  let scanned = 0;
  let cursor: string | undefined;
  do {
    const page = await notion.search({
      page_size: 100,
      start_cursor: cursor,
      filter: { property: "object", value },
      sort: { timestamp: "last_edited_time", direction: "descending" },
    });
    scanned += page.results.length;
    for (const result of page.results) {
      if (isFullPageOrDataSource(result)) {
        const row = toRow(result, syncedAt);
        if (keep(row)) rows.push(row);
      }
    }
    cursor = page.has_more ? (page.next_cursor ?? undefined) : undefined;
  } while (cursor && scanned < maxScanned);
  return { rows, scanned, truncated: Boolean(cursor) };
}

/**
 * Databases and standalone pages the integration can see, most recently
 * edited first. Database rows are left out.
 */
export async function fetchNotionItems(
  notion: Client,
  syncedAt: string,
  maxScanned = MAX_SCANNED,
): Promise<{ rows: NotionItemRow[]; truncated: boolean }> {
  const databases = await searchAll(notion, "data_source", syncedAt, () => true, maxScanned);
  const pages = await searchAll(
    notion,
    "page",
    syncedAt,
    (row) => !isDatabaseRow(row),
    Math.max(0, maxScanned - databases.scanned),
  );
  return {
    rows: [...databases.rows, ...pages.rows],
    truncated: databases.truncated || pages.truncated,
  };
}

/**
 * Mirrors Notion into `notion_items` for the signed-in user (RLS applies) and
 * records the attempt in `sync_runs`. Returns the number of items synced.
 */
export async function syncNotion(
  supabase: SupabaseClient,
  token: string,
): Promise<number> {
  const startedAt = new Date().toISOString();
  const { data: run, error: runError } = await supabase
    .from("sync_runs")
    .insert({ source: "notion", started_at: startedAt })
    .select("id")
    .single();
  if (runError) throw new Error(runError.message);

  try {
    const { rows, truncated } = await fetchNotionItems(
      new Client({ auth: token }),
      startedAt,
    );
    for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
      const { error } = await supabase
        .from("notion_items")
        .upsert(rows.slice(i, i + UPSERT_CHUNK), { onConflict: "user_id,id" });
      if (error) throw new Error(error.message);
    }
    // Database rows are no longer stored; clear any from earlier syncs.
    {
      const { error } = await supabase
        .from("notion_items")
        .delete()
        .eq("object", "page")
        .in("parent_type", ["data_source_id", "database_id"]);
      if (error) throw new Error(error.message);
    }
    // A complete pass saw everything still shared with the integration, so
    // anything it did not touch has been deleted or unshared in Notion.
    if (!truncated) {
      const { error } = await supabase
        .from("notion_items")
        .delete()
        .lt("synced_at", startedAt);
      if (error) throw new Error(error.message);
    }
    await supabase
      .from("sync_runs")
      .update({
        status: "success",
        item_count: rows.length,
        finished_at: new Date().toISOString(),
      })
      .eq("id", run.id);
    return rows.length;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase
      .from("sync_runs")
      .update({
        status: "error",
        error: message.slice(0, 500),
        finished_at: new Date().toISOString(),
      })
      .eq("id", run.id);
    throw err;
  }
}
