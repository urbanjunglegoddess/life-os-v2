import { parse } from "csv-parse/browser/esm/sync";
import { unzipSync, strFromU8 } from "fflate";
import { item, type Item, type Kind, type Hub } from "./life";

type Row = Record<string, string>;
function words(field: string) {
  return field.replace(/\s+[a-f0-9]{32}(_all)?$/i, "").trim();
}
export async function preview(file: File, existing: Item[]) {
  if (file.size > 10_000_000)
    throw Error("Choose a smaller export (10 MB maximum).");
  let total = 0;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const warnings: string[] = [];
  const files = /\.zip$/i.test(file.name)
    ? unzipSync(bytes, {
        filter: (f) => {
          if (!/\.(csv|md)$/i.test(f.name)) {
            if (!f.name.endsWith("/"))
              warnings.push(
                "Attachment or unsupported file skipped: " + f.name,
              );
            return false;
          }
          total += f.originalSize;
          if (total > 12_000_000)
            throw Error("Unpacked content exceeds 12 MB.");
          return true;
        },
      })
    : { [file.name]: bytes };
  const staged: Item[] = [];
  const references = new Map<string, string>();
  for (const [path, content] of Object.entries(files)) {
    if (/journal|intimacy|private|spiritual/i.test(path)) {
      warnings.push("Private collection skipped: " + path);
      continue;
    }
    const label = words(
      path
        .split("/")
        .pop()!
        .replace(/\.(csv|md)$/i, ""),
    );
    const csv = /\.csv$/i.test(path);
    const text = strFromU8(content);
    const rows: Row[] = csv
      ? parse(text, { columns: true, bom: true, skip_empty_lines: true })
      : [{ Name: label, Description: text }];
    for (const [index, row] of rows.entries()) {
      const title = (
        row.Name ||
        row.Title ||
        row.Task ||
        row.Project ||
        row.Goal ||
        row.Tactic ||
        Object.values(row)[0] ||
        ""
      ).trim();
      if (!title || title.length > 500) {
        warnings.push("Review missing or long title in " + path);
        continue;
      }
      const key = path + "|" + (row.ID || row.id || title);
      const source =
        "import:" +
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(key),
            ),
          ),
        )
          .map((v) => v.toString(16).padStart(2, "0"))
          .join("");
      if (
        existing.some((x) => x.source === source) ||
        staged.some((x) => x.source === source)
      ) {
        warnings.push("Duplicate or existing record skipped: " + title);
        continue;
      }
      const kind: Kind = !csv
        ? "Resource"
        : /tasks/i.test(label)
          ? "Action"
          : /projects/i.test(label)
            ? "Project"
            : /assignment/i.test(label)
              ? "Assignment"
              : /courses/i.test(label)
                ? "Course"
                : /crm/i.test(label)
                  ? "Client"
                  : "Note";
      const hub: Hub = /Course|Assignment/.test(kind)
        ? "Academic"
        : kind === "Client"
          ? "Control"
          : /Project|Action/.test(kind)
            ? "Productivity"
            : /inventory|pantry|workout/i.test(label)
              ? "Lifestyle"
              : "Memory";
      const r = item(kind, title, hub);
      r.source = source;
      const date = row.Date || row.Dates || row.Deadline;
      if (
        date &&
        /^\d{4}-\d\d-\d\d$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().startsWith(date)
      )
        r.due = date;
      else if (date) warnings.push("Check date for " + title);
      if (row.Date && row.Dates && row.Date !== row.Dates) {
        r.due = null;
        warnings.push("Conflicting dates: " + title);
      }
      const status = row.Status || row["Assignment Status"];
      if (
        row.Status &&
        row["Assignment Status"] &&
        row.Status !== row["Assignment Status"]
      )
        warnings.push("Conflicting statuses: " + title);
      else if (status === "Done") r.status = "done";
      else if (status === "In progress") r.status = "doing";
      r.data = {
        raw: { path, row, index },
        body:
          row.Description ||
          row["Notes/ Summary"] ||
          Object.values(row).join("\n"),
        priority: row.Priority === "High" ? 2 : 1,
      };
      if (row.Project && kind === "Action")
        references.set(r.id, row.Project.split(" (http")[0]);
      staged.push(r);
    }
  }
  for (const r of staged) {
    const ref = references.get(r.id);
    if (ref) {
      const matches = [...existing, ...staged].filter(
        (x) => x.kind === "Project" && x.title === ref,
      );
      if (matches.length === 1) r.parent = matches[0].id;
      else warnings.push("Check project link: " + r.title);
    }
  }
  return { staged, warnings };
}
