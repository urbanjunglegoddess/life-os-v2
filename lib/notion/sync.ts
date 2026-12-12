import {
  Client,
  isFullPageOrDataSource,
  type DataSourceObjectResponse,
  type PageObjectResponse,
} from "@notionhq/client";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Upper bound on items pulled per sync (most recently edited first). */
export const MAX_ITEMS = 5000;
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

/** Everything the integration can see, most recently edited first. */
export async function fetchNotionItems(
  notion: Client,
  syncedAt: string,
  maxItems = MAX_ITEMS,
): Promise<{ rows: NotionItemRow[]; truncated: boolean }> {
  const rows: NotionItemRow[] = [];
  let cursor: string | undefined;
  do {
    const page = await notion.search({
      page_size: 100,
      start_cursor: cursor,
      sort: { timestamp: "last_edited_time", direction: "descending" },
    });
    for (const result of page.results) {
      if (isFullPageOrDataSource(result)) {
        rows.push(toRow(result, syncedAt));
      }
    }
    cursor = page.has_more ? (page.next_cursor ?? undefined) : undefined;
  } while (cursor && rows.length < maxItems);
  return { rows: rows.slice(0, maxItems), truncated: Boolean(cursor) };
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
