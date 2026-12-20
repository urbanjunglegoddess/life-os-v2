export const sections = {
  Productivity: [
    "Tasks",
    "Projects",
    "Calendar",
    "Sprints",
    "Focus sessions",
    "Time management",
    "Routines",
  ],
  Lifestyle: [
    "Personal maintenance",
    "Home & household",
    "Relationships & family",
    "Body & health",
    "Mind & identity",
    "Self-expression",
    "Nourishment",
    "Adventures",
    "Personal & spiritual practices",
  ],
  Academic: [
    "Courses",
    "Assignments",
    "Study planner",
    "Resources",
    "Skills & certifications",
    "Academic progress",
  ],
  Control: [
    "Personal finances",
    "Income",
    "Expenses & bills",
    "Business operations",
    "Freelance",
    "Clients",
    "Trading journal",
    "Financial planning",
  ],
  Memory: [
    "Notes",
    "Ideas",
    "Documents",
    "Resources",
    "Decisions",
    "Collections",
  ],
};
export type Hub = keyof typeof sections;
export const names = {
  Productivity: "Productivity Hub",
  Lifestyle: "Lifestyle Vault",
  Academic: "Academic HQ",
  Control: "Control Room",
  Memory: "Memory Library",
};
export const hubs = Object.keys(names) as Hub[];
export const kinds = [
  "Action",
  "Project",
  "Note",
  "Routine",
  "Course",
  "Assignment",
  "Bill",
  "Income",
  "Expense",
  "Client",
  "Resource",
  "Session",
] as const;
export type Kind =
  (typeof kinds)[number] | "Goal" | "Journal" | "Review" | "Settings";
export type Item = {
  id: string;
  kind: Kind;
  title: string;
  hub: Hub;
  status: "open" | "doing" | "done" | "dropped" | "paused";
  due: string | null;
  parent: string | null;
  version: number;
  source: string | null;
  completed_at?: string | null;
  created_at?: string;
  data: {
    body?: string;
    section?: string;
    priority?: number;
    minutes?: number;
    amount?: number;
    entity?: string;
    repeat?: string;
    blocked?: string;
    links?: string[];
    next?: string;
    steps?: string[];
    checked?: number[];
    start?: string;
    cycle?: string;
    week?: number;
    target?: number;
    baseline?: number;
    actual?: number;
    unit?: string;
    tactic?: string;
    frequency?: number;
    light?: boolean;
    from?: Item["status"];
    order?: Hub[];
    hidden?: Hub[];
    favorites?: string[];
    cipher?: string;
    iv?: string;
    salt?: string;
    raw?: unknown;
    file?: string;
    original?: string;
  };
};
export function item(
  kind: Kind,
  title: string,
  hub: Hub = "Productivity",
  due: string | null = null,
): Item {
  return {
    id: crypto.randomUUID(),
    kind,
    title,
    hub,
    due,
    status: "open",
    version: 0,
    parent: null,
    source: null,
    data: {},
  };
}
export function localDay(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function add(day: string, n: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}
export function week(start: string, today: string) {
  return Math.floor((Date.parse(today) - Date.parse(start)) / 604800000) + 1;
}
export const live = (r: Item) => r.status === "open" || r.status === "doing";
export const task = (r: Item) =>
  ["Action", "Routine", "Assignment", "Bill"].includes(r.kind);
export function rank(all: Item[], today: string, capacity = 0) {
  const weight = (r: Item) => [
    r.data.priority || 1,
    Number(!!r.due && r.due < today),
    Number(r.status === "doing"),
    Number(capacity > 0 && (r.data.minutes || 0) <= capacity),
  ];
  return all
    .filter(
      (r) =>
        task(r) &&
        live(r) &&
        (!r.due ||
          r.due <= today ||
          r.status === "doing" ||
          (r.data.priority === 3 && r.due === add(today, 1))) &&
        (!r.data.blocked ||
          all.some((b) => b.id === r.data.blocked && b.status === "done")) &&
        !all.some((g) => g.id === r.parent && g.status === "paused"),
    )
    .sort((a, b) => {
      const x = weight(a),
        y = weight(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i];
      return (
        (a.due || "z").localeCompare(b.due || "z") || a.id.localeCompare(b.id)
      );
    });
}
export function nextDue(day: string, cadence: string, today: string) {
  const months: Record<string, number> = {
    Monthly: 1,
    Quarterly: 3,
    Yearly: 12,
  };
  let d = day;
  do {
    if (months[cadence]) {
      const date = new Date(d + "T00:00:00Z"),
        original = date.getUTCDate();
      date.setUTCMonth(date.getUTCMonth() + months[cadence], 1);
      const end = new Date(date);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      date.setUTCDate(Math.min(original, end.getUTCDate()));
      d = date.toISOString().slice(0, 10);
    } else d = add(d, cadence === "Weekly" ? 7 : 1);
  } while (d <= today);
  return d;
}
export function transition(
  r: Item,
  status: Item["status"],
  all: Item[],
  today: string,
) {
  const result: Item[] = [
    { ...r, status, data: { ...r.data, from: r.status } },
  ];
  const source = "repeat:" + r.id;
  const generated = all.find((x) => x.source === source);
  if (status === "done" && r.data.repeat) {
    if (!generated)
      result.push({
        ...item(
          r.kind,
          r.title,
          r.hub,
          nextDue(r.due || today, r.data.repeat, today),
        ),
        parent: r.parent,
        source,
        data: { ...r.data, checked: [] },
      });
    else if (generated.status === "paused")
      result.push({ ...generated, status: "open" });
  } else if (r.status === "done" && generated?.status === "open")
    result.push({ ...generated, status: "paused" });
  return result;
}
export function commitments(
  goal: Item,
  offsets: number[],
  weeks = Array.from({ length: 12 }, (_, i) => i + 1),
) {
  return weeks.flatMap((w) =>
    offsets.map((offset) => {
      const date = add(goal.data.start!, (w - 1) * 7 + offset);
      return {
        ...item("Action", goal.data.tactic!, goal.hub, date),
        parent: goal.id,
        source: "cycle:" + goal.id + ":" + date,
        data: {
          week: w,
          original: date,
          minutes: goal.data.minutes,
          priority: 2,
          cycle: goal.data.cycle,
        },
      };
    }),
  );
}
export function score(rows: Item[]) {
  const done = rows.filter((r) => r.status === "done").length;
  return {
    done,
    total: rows.length,
    percent: rows.length ? Math.round((done * 100) / rows.length) : null,
  };
}
export function parseDate(text: string, now: string) {
  const clean = text.toLowerCase();
  if (/\btomorrow\b/.test(clean)) return add(now, 1);
  if (/\btoday\b/.test(clean)) return now;
  const iso = clean.match(/\b\d{4}-\d\d-\d\d\b/)?.[0];
  if (iso && Number.isFinite(Date.parse(iso)) && add(iso, 0) === iso)
    return iso;
  const days = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const i = days.findIndex((day) => clean.split(/\W+/).includes(day));
  return i < 0
    ? null
    : add(now, (i - new Date(now + "T00:00:00Z").getUTCDay() + 7) % 7 || 7);
}
