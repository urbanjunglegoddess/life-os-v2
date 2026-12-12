import type { SupabaseClient } from "@supabase/supabase-js";
import { Database, FileText } from "lucide-react";

import { SyncNotionButton } from "@/components/sync-button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Item = {
  id: string;
  title: string;
  url: string;
  icon: string | null;
  parent_id: string | null;
  last_edited_time: string;
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function timeAgo(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return relative.format(Math.round(diff / ms), unit);
  }
  return "just now";
}

function ItemList({
  items,
  fallbackIcon,
  subtitle,
}: {
  items: Item[];
  fallbackIcon: React.ReactNode;
  subtitle?: (item: Item) => string | undefined;
}) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 py-2 text-sm hover:bg-accent/50 -mx-2 px-2 rounded-md"
          >
            <span className="w-5 shrink-0 text-center text-muted-foreground">
              {item.icon ?? fallbackIcon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {item.title || "Untitled"}
              </span>
              {subtitle?.(item) && (
                <span className="block truncate text-xs text-muted-foreground">
                  {subtitle(item)}
                </span>
              )}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {timeAgo(item.last_edited_time)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function SetupSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      <li>
        Create an internal integration at notion.so/profile/integrations and
        copy its secret.
      </li>
      <li>
        Set <code className="font-mono text-foreground">NOTION_TOKEN</code> to
        that secret and{" "}
        <code className="font-mono text-foreground">OWNER_EMAIL</code> to your
        login email, then restart.
      </li>
      <li>
        In Notion, share the pages and databases you want here with the
        integration (page menu → Connections).
      </li>
    </ol>
  );
}

export async function NotionPanel({ supabase }: { supabase: SupabaseClient }) {
  const configured = Boolean(process.env.NOTION_TOKEN);
  const columns = "id, title, url, icon, parent_id, last_edited_time";
  const items = () =>
    supabase.from("notion_items").select(columns).eq("in_trash", false);

  const [lastRun, pageCount, databases, recent] = await Promise.all([
    supabase
      .from("sync_runs")
      .select("status, error, item_count, started_at, finished_at")
      .eq("source", "notion")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("notion_items")
      .select("id", { count: "exact", head: true })
      .eq("object", "page")
      .eq("in_trash", false),
    items()
      .eq("object", "data_source")
      .order("last_edited_time", { ascending: false }),
    items()
      .eq("object", "page")
      .order("last_edited_time", { ascending: false })
      .limit(12),
  ]);

  const loadError =
    lastRun.error ?? pageCount.error ?? databases.error ?? recent.error;
  const run = lastRun.data;
  const dbs: Item[] = databases.data ?? [];
  const pages: Item[] = recent.data ?? [];
  const dbTitle = new Map(dbs.map((d) => [d.id, d.title || "Untitled"]));

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">Notion</h2>
            {!configured ? (
              <Badge variant="outline">Not connected</Badge>
            ) : run?.status === "error" ? (
              <Badge variant="destructive">Last sync failed</Badge>
            ) : run?.status === "success" ? (
              <Badge variant="secondary">Connected</Badge>
            ) : (
              <Badge variant="outline">Never synced</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {run?.status === "success"
              ? `${pageCount.count ?? 0} pages and ${dbs.length} databases · synced ${timeAgo(run.finished_at ?? run.started_at)}`
              : run?.status === "error"
                ? run.error
                : "Pages and databases shared with your integration appear here."}
          </p>
        </div>
        {configured && <SyncNotionButton />}
      </div>

      {loadError && (
        <p className="text-sm text-destructive">
          Could not load Notion data: {loadError.message}
        </p>
      )}

      {!configured ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connect Notion</CardTitle>
            <CardDescription>Three steps, done once.</CardDescription>
          </CardHeader>
          <CardContent>
            <SetupSteps />
          </CardContent>
        </Card>
      ) : pages.length === 0 && dbs.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Nothing synced yet. Share pages with your integration in Notion,
            then press Sync now.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-5">
          <Card className="md:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Recently edited</CardTitle>
            </CardHeader>
            <CardContent>
              <ItemList
                items={pages}
                fallbackIcon={<FileText className="inline size-4" />}
                subtitle={(p) =>
                  p.parent_id ? dbTitle.get(p.parent_id) : undefined
                }
              />
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Databases</CardTitle>
            </CardHeader>
            <CardContent>
              {dbs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No databases shared yet.
                </p>
              ) : (
                <ItemList
                  items={dbs.slice(0, 12)}
                  fallbackIcon={<Database className="inline size-4" />}
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
