"use client";
import { useState } from "react";
import {
  Sun,
  Layers3,
  BookOpen,
  Plus,
  Sparkles,
  Feather,
  Leaf,
  GraduationCap,
  Wallet,
  LayoutGrid,
  Settings,
  CalendarRange,
  Search,
  Inbox,
  ArrowUpRight,
  ArrowRight,
  LockKeyhole,
  Check,
} from "lucide-react";
import {
  add,
  week,
  item,
  rank,
  score,
  sections,
  hubs,
  names,
  task,
  live,
  transition,
  type Item,
  type Hub,
  type Kind,
} from "@/lib/life";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { LogoutButton } from "@/components/logout-button";
import { Provider, useLife } from "./store";
import { Rows, Editor, Detail } from "./records";
import { Mark, Horizon, Motif } from "./art";
import { Plan } from "./plan";
import { Journal, Transfer } from "./private";

const icons = {
  Productivity: Layers3,
  Lifestyle: Leaf,
  Academic: GraduationCap,
  Control: Wallet,
  Memory: BookOpen,
};
const core = [
  ["Today", Sun],
  ["My Plan", CalendarRange],
  ["Inbox", Inbox],
  ["Hubs", LayoutGrid],
  ["Memory", BookOpen],
  ["Journal", LockKeyhole],
  ["Settings", Settings],
] as const;
export function Life({ user }: { user: string }) {
  const [page, set] = useState("Today"),
    [draft, edit] = useState<Item | null>(null),
    [id, open] = useState("");
  const go = (p: string) => {
    open("");
    edit(null);
    set(p);
    window.scrollTo(0, 0);
  };
  return (
    <div className="life">
      <Provider
        user={user}
        navigation={{
          edit: (r) => {
            open("");
            edit(r);
          },
          open,
          go,
        }}
      >
        <Shell page={page} draft={draft} id={id} />
      </Provider>
    </div>
  );
}
function Shell({
  page,
  draft,
  id,
}: {
  page: string;
  draft: Item | null;
  id: string;
}) {
  const { rows, go, edit, today } = useLife();
  const settings = rows.find((x) => x.kind === "Settings");
  const visible = (settings?.data.order || hubs.slice(0, 4)).filter(
    (h) => !settings?.data.hidden?.includes(h),
  );
  const selected = rows.find((x) => x.id === id);
  const capture = () => edit(item("Action", ""));
  const nav = ([label, Icon]: (typeof core)[number]) => (
    <button
      key={label}
      onClick={() => go(label)}
      aria-current={page === label ? "page" : undefined}
    >
      <Icon size={19} />
      {label}
    </button>
  );
  return (
    <>
      <aside>
        <div className="brand">
          <Mark />
          Life OS
        </div>
        <nav>
          {core.slice(0, 3).map(nav)}
          <small>MY HUBS</small>
          {visible.map((h) => {
            const Icon = icons[h];
            return (
              <button
                key={h}
                aria-current={page === h ? "page" : undefined}
                onClick={() => go(h)}
              >
                <Icon size={19} />
                {names[h]}
              </button>
            );
          })}
          <small>PERSONAL</small>
          {core.slice(4).map(nav)}
        </nav>
        <div className="sideArt" aria-hidden>
          <Mark />
        </div>
      </aside>
      <main>
        <header>
          <div className="mobileBrand">
            <Mark />
            Life OS
          </div>
          <button
            className="finder"
            aria-label="Find anything"
            onClick={() => go("Memory")}
          >
            <Search size={18} /> <span>Find anything</span>
          </button>
          <div className="tools">
            <ThemeSwitcher />
            <button onClick={() => go("Settings")} aria-label="Settings">
              <Settings size={19} />
            </button>
            <button className="primary" onClick={capture}>
              <Plus size={17} /> Capture
            </button>
          </div>
        </header>
        <div className="heading">
          <small>
            {new Date(today + "T12:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </small>
          <h1>{names[page as Hub] || page}</h1>
        </div>
        {page === "Today" ? (
          <Today visible={visible} />
        ) : page === "My Plan" ? (
          <Plan />
        ) : page === "Settings" || page === "Hubs" ? (
          <Preferences />
        ) : page === "Journal" ? (
          <Journal />
        ) : (
          <Library key={page} page={page} />
        )}
      </main>
      <footer>
        {core.slice(0, 2).map(nav)}
        <button aria-label="Capture" className="primary" onClick={capture}>
          <Plus />
        </button>
        {core.slice(3, 5).map(nav)}
      </footer>
      {draft && <Editor initial={draft} />}
      {selected && <Detail key={id} r={selected} />}
    </>
  );
}
function Hubs({ visible }: { visible: Hub[] }) {
  const { go, rows } = useLife();
  if (!visible.length) return null;
  return (
    <div className="hubgrid">
      {visible.map((h) => {
        const Icon = icons[h];
        return (
          <button className={"tile " + h} key={h} onClick={() => go(h)}>
            <Motif hub={h} />
            <span>
              <Icon />
              <ArrowUpRight size={17} />
            </span>
            <strong>{names[h]}</strong>
            <small>
              {rows.filter((r) => r.hub === h && task(r) && live(r)).length}{" "}
              open
            </small>
          </button>
        );
      })}
    </div>
  );
}
function Today({ visible }: { visible: Hub[] }) {
  const { rows, today, save, open, go, edit } = useLife();
  const [later, defer] = useState<string[]>([]),
    [light, recover] = useState(false),
    [all, show] = useState(false),
    [undo, remember] = useState(""),
    [minutes, capacity] = useState(0);
  const queue = rank(rows, today, minutes),
    first = queue.find((x) => !later.includes(x.id));
  const due = rows
    .filter(
      (r) =>
        task(r) &&
        live(r) &&
        r.due &&
        r.due > today &&
        r.id !== first?.id &&
        r.due <= add(today, 7) &&
        !rows.some((x) => x.id === r.parent && x.status === "paused"),
    )
    .sort((a, b) => a.due!.localeCompare(b.due!));
  const goal = rows.find(
    (x) =>
      x.kind === "Goal" &&
      live(x) &&
      x.data.start &&
      x.data.start <= today &&
      x.due! >= today,
  );
  const w = goal ? week(goal.data.start!, today) : 0;
  const progress = score(
    rows.filter(
      (x) =>
        x.kind === "Action" &&
        x.data.week === w &&
        x.data.cycle === goal?.data.start,
    ),
  );
  const last = rows.find((x) => x.id === undo && x.status === "done");
  const rest = queue.filter((x) => x !== first);
  return (
    <>
      <div className="columns">
        <section className="hero">
          <Horizon />
          <small>
            <Sparkles size={15} /> Your next step
          </small>
          {first ? (
            <>
              <h2>{first.title}</h2>
              <p>
                {first.data.priority === 3 ? "Critical · " : ""}
                {first.due
                  ? first.due < today
                    ? "Due " + first.due
                    : first.due === today
                      ? "Due today"
                      : "Due tomorrow"
                  : "Ready to start"}{" "}
                · {names[first.hub]}{" "}
                {first.data.minutes ? " · " + first.data.minutes + " min" : ""}
              </p>
              {first.data.next && <p>{first.data.next}</p>}
              {minutes > 0 && (first.data.minutes || 0) > minutes && (
                <p>This needs more time. Try a smaller step.</p>
              )}
              <div className="tools">
                <button className="primary" onClick={() => open(first.id)}>
                  Do now <ArrowRight size={17} />
                </button>
                <button
                  onClick={() =>
                    save(transition(first, "done", rows, today), () =>
                      remember(first.id),
                    )
                  }
                >
                  <Check size={17} />
                  {first.kind === "Bill" ? "Confirm paid" : "Done"}
                </button>
                <button onClick={() => defer([...later, first.id])}>
                  Later
                </button>
                <button
                  onClick={() =>
                    edit({
                      ...item("Action", "", "Productivity", today),
                      parent: first.id,
                      data: { priority: 3, minutes: 5 },
                    })
                  }
                >
                  Make smaller
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>
                {later.length
                  ? "Take a breather."
                  : rows.length
                    ? "You’re caught up."
                    : "What needs doing?"}
              </h2>
              <p>
                {later.length
                  ? "Your deadlines are unchanged."
                  : "Add a responsibility or a small step toward something you care about."}
              </p>
              <button
                className="primary"
                onClick={() =>
                  later.length
                    ? defer([])
                    : edit(item("Action", "", "Productivity", today))
                }
              >
                {later.length ? "Show deferred actions" : "Add an action"}
              </button>
            </>
          )}
        </section>
        <button className="panel planCard" onClick={() => go("My Plan")}>
          <small>
            12-week plan <ArrowUpRight size={18} />
          </small>
          <h3>{goal ? "Week " + w + " of 12" : "Choose an outcome"}</h3>
          <p>{goal?.title || "Turn a goal into weekly steps."}</p>
          <progress
            aria-label="Weekly execution"
            max="100"
            value={progress.percent || 0}
          />
          <strong>
            {goal
              ? progress.done + " of " + progress.total + " steps done"
              : "Start planning"}{" "}
          </strong>
        </button>
      </div>
      {last && (
        <button
          onClick={() =>
            save(transition(last, last.data.from || "open", rows, today))
          }
        >
          Undo completion · {last.title}
        </button>
      )}
      <div className="tools dayControls">
        <button
          aria-pressed={light}
          onClick={() => {
            recover(!light);
            show(false);
          }}
        >
          <Feather size={16} />
          {light ? "Return to my day" : "I’m overwhelmed"}
        </button>
        <select
          aria-label="Available time"
          value={minutes}
          onChange={(e) => capacity(+e.target.value)}
        >
          <option value="0">Available time</option>
          {[15, 30, 60, 120].map((n) => (
            <option key={n} value={n}>
              {n} minutes
            </option>
          ))}
        </select>
        <button onClick={() => go("Inbox")}>
          All actions <ArrowRight size={16} />
        </button>
      </div>
      {light ? (
        <p>One step at a time. Your plan is unchanged.</p>
      ) : (
        <>
          {visible.length > 0 && <h3 className="hubTitle">My hubs</h3>}
          <Hubs visible={visible} />
        </>
      )}
      <div className="panel agenda">
        <div className="tools">
          <h3>{light ? "Essentials" : "Also on your plate"}</h3>
          {rest.length > 3 && (
            <button onClick={() => show(!all)}>
              {all ? "Less" : "Show all " + rest.length}
            </button>
          )}
        </div>
        <Rows
          list={
            all
              ? rest
              : light
                ? rest.filter((r) => r.data.priority === 3)
                : rest.slice(0, 3)
          }
          empty="No other immediate steps."
        />
        {due.length > 0 && (
          <>
            <h3>Next seven days</h3>
            <Rows list={due.slice(0, light ? 1 : 4)} />
          </>
        )}
      </div>
      <button className="reflect" onClick={() => go("Journal")}>
        <Feather size={18} aria-hidden />
        Reflect on today
        <ArrowRight size={16} aria-hidden />
      </button>
    </>
  );
}
function Preferences() {
  const { save, rows, go } = useLife();
  const s = rows.find((x) => x.kind === "Settings") || {
    ...item("Settings", "Preferences"),
    source: "preferences",
  };
  const order = s.data.order || hubs.slice(0, 4),
    hidden = s.data.hidden || [];
  return (
    <>
      <Hubs visible={order} />
      <section className="panel">
        <h3>Customize navigation</h3>
        {order.map((h, i) => (
          <div className="row" key={h}>
            <strong className="grow">{names[h]}</strong>
            {i > 0 && (
              <button
                onClick={() =>
                  save([
                    {
                      ...s,
                      data: {
                        ...s.data,
                        order: [h, ...order.filter((x) => x !== h)],
                      },
                    },
                  ])
                }
              >
                Move first
              </button>
            )}
            <button
              onClick={() =>
                save([
                  {
                    ...s,
                    data: {
                      ...s.data,
                      hidden: hidden.includes(h)
                        ? hidden.filter((x) => x !== h)
                        : hidden.concat(h),
                    },
                  },
                ])
              }
            >
              {hidden.includes(h) ? "Show" : "Hide"}
            </button>
          </div>
        ))}
      </section>
      <div className="tools">
        <button onClick={() => go("Journal")}>Private journal</button>
        <a href="/archive">Legacy Notion archive</a>
        <LogoutButton />
      </div>
      <Transfer />
    </>
  );
}
function Library({ page }: { page: string }) {
  const { rows, edit, go, save, today } = useLife();
  const [q, search] = useState(""),
    [section, choose] = useState(""),
    [filter, change] = useState("All"),
    [entity, select] = useState("");
  const inbox = page === "Inbox",
    memory = page === "Memory",
    hub = inbox ? "Productivity" : (page as Hub);
  const settings = rows.find((x) => x.kind === "Settings") || {
    ...item("Settings", "Preferences"),
    source: "preferences",
  };
  const favorites = settings.data.favorites || [];
  const records = rows.filter(
    (r) =>
      !["Journal", "Settings"].includes(r.kind) &&
      (memory || (inbox ? task(r) : r.hub === hub)),
  );
  const byEntity = records.filter(
    (x) => !entity || (x.data.entity || "Personal") === entity,
  );
  const list = byEntity
    .filter(
      (r) =>
        (!section ||
          r.data.section === section ||
          (section === "Calendar" && r.due)) &&
        [
          r.title,
          r.data.body,
          r.data.next,
          r.data.section,
          r.data.entity,
          r.kind,
          r.hub,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .filter(
      (r) =>
        filter === "All" ||
        (filter === "History"
          ? !live(r)
          : filter === "Undated"
            ? !r.due && live(r)
            : filter === "Goals"
              ? r.kind === "Goal"
              : filter === "Upcoming"
                ? live(r) && r.due && r.due >= today
                : task(r) && live(r)),
    );
  if (filter === "Upcoming" || section === "Calendar")
    list.sort((a, b) => a.due!.localeCompare(b.due!));
  const types: Record<string, Kind> = {
    Projects: "Project",
    Courses: "Course",
    Assignments: "Assignment",
    Income: "Income",
    "Expenses & bills": "Bill",
    Clients: "Client",
    Resources: "Resource",
    Routines: "Routine",
    "Focus sessions": "Action",
    "Study planner": "Action",
  };
  const kind =
    types[section] ||
    (memory
      ? "Note"
      : hub === "Lifestyle"
        ? "Routine"
        : hub === "Control"
          ? "Expense"
          : "Action");
  const balance =
    byEntity.reduce(
      (n, x) =>
        n +
        (x.kind === "Income"
          ? 1
          : x.kind === "Expense" || (x.kind === "Bill" && x.status === "done")
            ? -1
            : 0) *
          Math.round((x.data.amount || 0) * 100),
      0,
    ) / 100;
  const bills = byEntity
    .filter((x) => x.kind === "Bill" && live(x))
    .reduce((n, x) => n + (x.data.amount || 0), 0);
  const completed = records.filter((r) => task(r) && r.status === "done");
  const choices = inbox
    ? []
    : [...sections[hub]].sort(
        (a, b) => Number(favorites.includes(b)) - Number(favorites.includes(a)),
      );
  return (
    <>
      <div className="tools">
        <input
          className="grow"
          aria-label="Search"
          placeholder="Search titles and notes…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="primary"
          onClick={() =>
            edit({ ...item(kind, "", hub), data: { section, entity } })
          }
        >
          + {kind}
        </button>
        {memory && (
          <button onClick={() => go("Journal")}>Private journal</button>
        )}
      </div>
      {!inbox && (
        <div className="tools choices">
          {choices.map((s) => (
            <button
              key={s}
              aria-pressed={section === s}
              onClick={() => choose(section === s ? "" : s)}
            >
              {favorites.includes(s) ? "★ " : ""}
              {s}
            </button>
          ))}
        </div>
      )}
      {section && (
        <button
          onClick={() =>
            save([
              {
                ...settings,
                data: {
                  ...settings.data,
                  favorites: favorites.includes(section)
                    ? favorites.filter((s) => s !== section)
                    : favorites.concat(section),
                },
              },
            ])
          }
        >
          {favorites.includes(section) ? "Unpin" : "Pin"} section
        </button>
      )}
      {hub === "Control" && (
        <div className="panel">
          <select
            aria-label="Entity"
            value={entity}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All entities</option>
            {Array.from(
              new Set(records.map((x) => x.data.entity || "Personal")),
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <h2>${balance.toFixed(2)} net recorded</h2>
          <p>
            ${bills.toFixed(2)} unpaid · ${(balance - bills).toFixed(2)} after
            open bills
          </p>
        </div>
      )}
      <div className="panel">
        <small>
          {completed.length} completed ·{" "}
          {records.filter((r) => task(r) && live(r)).length} open
        </small>
        <div className="tools">
          <h3>{list.length} records</h3>
          <select
            aria-label="Filter"
            value={filter}
            onChange={(e) => change(e.target.value)}
          >
            {["All", "Actions", "Undated", "Upcoming", "Goals", "History"].map(
              (f) => (
                <option key={f}>{f}</option>
              ),
            )}
          </select>
        </div>
        <Rows list={list} />
      </div>
    </>
  );
}
