"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import {
  add,
  hubs,
  names,
  sections,
  kinds,
  parseDate,
  task,
  transition,
  item,
  live,
  type Hub,
  type Kind,
  type Item,
} from "@/lib/life";
import { useLife } from "./store";
export function Modal({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const { notice } = useLife();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="lifeDialog" onCancel={close}>
      <button className="corner" aria-label="Close" onClick={close}>
        <X />
      </button>
      {children}
      {notice && <p role="status">{notice}</p>}
    </dialog>
  );
}
export function Rows({
  list,
  empty = "Nothing here yet.",
}: {
  list: Item[];
  empty?: string;
}) {
  const { rows, save, open, today } = useLife();
  return (
    <div className="rows">
      {!list.length && <p>{empty}</p>}
      {list.map((r) => (
        <div key={r.id} className="row">
          {task(r) && r.status !== "dropped" && (
            <button
              className={"box " + (r.status === "done" ? "finished" : "")}
              aria-label={
                (r.status === "done" ? "Undo " : "Complete ") + r.title
              }
              onClick={() =>
                save(
                  transition(
                    r,
                    r.status === "done" ? r.data.from || "open" : "done",
                    rows,
                    today,
                  ),
                )
              }
            >
              {r.status === "done" && <Check size={16} />}
            </button>
          )}
          <button className="grow" onClick={() => open(r.id)}>
            <strong>{r.title}</strong>
            <small>
              {r.data.section || r.hub} · {r.kind}{" "}
              {r.status !== "open" ? " · " + r.status : ""}{" "}
              {r.data.blocked &&
              rows.some((x) => x.id === r.data.blocked && x.status !== "done")
                ? " · Blocked"
                : ""}
            </small>
          </button>
          {r.data.amount != null && <span>${r.data.amount.toFixed(2)}</span>}
          <small>{r.due === today ? "Today" : r.due}</small>
          <ChevronRight size={16} />
        </div>
      ))}
    </div>
  );
}
export function Editor({ initial }: { initial: Item }) {
  const { save, edit, today, rows } = useLife();
  const [r, set] = useState(initial),
    [more, expand] = useState(
      !!initial.version || initial.kind !== "Action" || !!initial.data.body,
    );
  const update = (patch: Partial<Item>) => set((old) => ({ ...old, ...patch }));
  const detail = (patch: Item["data"]) =>
    update({ data: { ...r.data, ...patch } });
  const money = ["Expense", "Income", "Bill"].includes(r.kind);
  const options = rows.filter(
    (x) => !["Journal", "Settings"].includes(x.kind) && x.id !== r.id,
  );
  const detected =
    !initial.version && task(r) ? parseDate(r.title, today) : null;
  return (
    <Modal close={() => edit(null)}>
      <h2>{r.version ? "Edit record" : "Capture"}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (r.title.trim())
            save(
              [
                {
                  ...r,
                  title: r.title.trim(),
                  due: r.due || (!more ? detected : null),
                },
              ],
              () => edit(null),
            );
        }}
      >
        <label>
          What’s on your mind?
          <input
            autoFocus
            required
            maxLength={500}
            placeholder="Call the dentist tomorrow"
            value={r.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="pair">
          <label>
            Save as
            <select
              disabled={!!r.data.week}
              value={r.kind}
              onChange={(e) => {
                const kind = e.target.value as Kind;
                const hub: Hub = [
                  "Income",
                  "Expense",
                  "Client",
                  "Bill",
                ].includes(kind)
                  ? "Control"
                  : ["Course", "Assignment"].includes(kind)
                    ? "Academic"
                    : kind === "Routine"
                      ? "Lifestyle"
                      : kind === "Note" || kind === "Resource"
                        ? "Memory"
                        : r.hub;
                update({
                  kind,
                  hub,
                  data: {
                    ...r.data,
                    section: hub === r.hub ? r.data.section : undefined,
                  },
                });
                expand(true);
              }}
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Location
            <select
              value={r.hub}
              onChange={(e) =>
                update({
                  hub: e.target.value as Hub,
                  data: { ...r.data, section: undefined },
                })
              }
            >
              {hubs.map((h) => (
                <option key={h} value={h}>
                  {names[h]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!more && (
          <button
            type="button"
            onClick={() => {
              update({ due: r.due || detected });
              expand(true);
            }}
          >
            {detected ? "Due " + detected + " · Change" : "+ Add details"}
          </button>
        )}
        {more && (
          <>
            <div className="pair">
              <label>
                Section
                <select
                  value={r.data.section || ""}
                  onChange={(e) => detail({ section: e.target.value })}
                >
                  <option value="">General</option>
                  {sections[r.hub].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input
                  type="date"
                  required={!!r.data.repeat}
                  value={r.due || ""}
                  onChange={(e) => update({ due: e.target.value || null })}
                />
              </label>
            </div>
            {r.hub === "Control" && (
              <label>
                Personal or business
                <input
                  placeholder="Personal"
                  value={r.data.entity || ""}
                  onChange={(e) => detail({ entity: e.target.value })}
                />
              </label>
            )}
            {money && (
              <label>
                Amount (USD)
                <input
                  type="number"
                  min=".01"
                  step=".01"
                  required
                  value={r.data.amount ?? ""}
                  onChange={(e) => detail({ amount: e.target.valueAsNumber })}
                />
              </label>
            )}
            {task(r) && (
              <>
                <div className="pair">
                  <label>
                    Consequence
                    <select
                      value={r.data.priority || 1}
                      onChange={(e) => detail({ priority: +e.target.value })}
                    >
                      {["Normal", "Important", "Critical"].map((s, i) => (
                        <option value={i + 1} key={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Minutes
                    <input
                      type="number"
                      min="1"
                      value={r.data.minutes || ""}
                      onChange={(e) => detail({ minutes: +e.target.value })}
                    />
                  </label>
                </div>
                {!r.data.week && (
                  <label>
                    Repeat after completion
                    <select
                      value={r.data.repeat || ""}
                      onChange={(e) => detail({ repeat: e.target.value })}
                    >
                      <option value="">Once</option>
                      {[
                        "Daily",
                        "Weekly",
                        "Monthly",
                        "Quarterly",
                        "Yearly",
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  First small step
                  <input
                    value={r.data.next || ""}
                    onChange={(e) => detail({ next: e.target.value })}
                  />
                </label>
                <label>
                  Checklist · one per line
                  <textarea
                    value={r.data.steps?.join("\n") || ""}
                    onChange={(e) =>
                      detail({ steps: e.target.value.split("\n"), checked: [] })
                    }
                  />
                </label>
                <label>
                  Blocked by
                  <select
                    value={r.data.blocked || ""}
                    onChange={(e) => detail({ blocked: e.target.value })}
                  >
                    <option value="">Nothing</option>
                    {options
                      .filter(
                        (x) => task(x) && live(x) && x.data.blocked !== r.id,
                      )
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            <label>
              Notes
              <textarea
                rows={4}
                value={r.data.body || ""}
                onChange={(e) => detail({ body: e.target.value })}
              />
            </label>
            {!r.data.week && (
              <label>
                Belongs to
                <select
                  value={r.parent || ""}
                  onChange={(e) => update({ parent: e.target.value || null })}
                >
                  <option value="">None</option>
                  {options
                    .filter((x) =>
                      ["Project", "Goal", "Course", "Client"].includes(x.kind),
                    )
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {options.length > 0 && (
              <details>
                <summary>Related records</summary>
                {options.map((x) => (
                  <label key={x.id}>
                    <input
                      type="checkbox"
                      checked={r.data.links?.includes(x.id) || false}
                      onChange={(e) =>
                        detail({
                          links: e.target.checked
                            ? [...(r.data.links || []), x.id]
                            : r.data.links?.filter((i) => i !== x.id),
                        })
                      }
                    />
                    {x.title}
                  </label>
                ))}
              </details>
            )}
          </>
        )}
        <button className="primary">Save</button>
      </form>
    </Modal>
  );
}
export function Detail({ r }: { r: Item }) {
  const { save, rows, today, open, edit, go } = useLife();
  const related = rows.filter(
    (x) =>
      !["Journal", "Settings"].includes(x.kind) &&
      (x.parent === r.id ||
        x.id === r.parent ||
        r.data.links?.includes(x.id) ||
        x.data.links?.includes(r.id) ||
        x.id === r.data.blocked),
  );
  const children = related.filter(
    (x) => x.parent === r.id && task(x) && x.status !== "dropped",
  );
  const change = (status: Item["status"]) =>
    save(transition(r, status, rows, today));
  const [end, timer] = useState(0),
    [left, tick] = useState(0);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      tick(n);
      if (!n) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [end]);
  const [study, setStudy] = useState(2);
  const [topic, setTopic] = useState("");
  const blocked = rows.find(
    (x) => x.id === r.data.blocked && x.status !== "done",
  );
  return (
    <Modal close={() => open("")}>
      <small>
        {names[r.hub]} / {r.kind} · {r.status}
      </small>
      <h2>{r.title}</h2>
      <p>
        {r.due} {r.data.repeat} {r.data.entity}
      </p>
      {r.data.next && <strong>Start with {r.data.next}</strong>}
      <p style={{ whiteSpace: "pre-wrap" }}>{r.data.body}</p>
      {r.data.steps?.map(
        (step, i) =>
          step && (
            <label key={i}>
              <input
                type="checkbox"
                checked={r.data.checked?.includes(i) || false}
                onChange={(e) =>
                  save([
                    {
                      ...r,
                      data: {
                        ...r.data,
                        checked: e.target.checked
                          ? [...(r.data.checked || []), i]
                          : r.data.checked?.filter((k) => k !== i),
                      },
                    },
                  ])
                }
              />
              {step}
            </label>
          ),
      )}
      {blocked && <p>Waiting on {blocked.title}</p>}
      <div className="tools">
        {task(r) && live(r) && (
          <>
            {r.status === "open" && !blocked && (
              <button onClick={() => change("doing")}>Start</button>
            )}
            <button className="primary" onClick={() => change("done")}>
              {r.kind === "Bill" ? "Confirm paid" : "Done"}
            </button>
            <button onClick={() => change("dropped")}>Drop</button>
            <button
              onClick={() => {
                if (end) {
                  timer(0);
                  tick(0);
                } else timer(Date.now() + 60000 * (r.data.minutes || 25));
              }}
            >
              {end
                ? left
                  ? Math.floor(left / 60) + "m " + (left % 60) + "s · Stop"
                  : "End session"
                : "Focus timer"}
            </button>
          </>
        )}
        {task(r) && !live(r) && (
          <button onClick={() => change(r.data.from || "open")}>
            Undo {r.status}
          </button>
        )}
        {r.kind === "Goal" ? (
          <button onClick={() => go("My Plan")}>My Plan</button>
        ) : (
          r.kind !== "Review" && <button onClick={() => edit(r)}>Edit</button>
        )}
        <button
          onClick={() =>
            edit({ ...item("Action", "", r.hub, today), parent: r.id })
          }
        >
          + Next action
        </button>
      </div>
      {children.length > 0 && (
        <p>
          {children.filter((x) => x.status === "done").length} of{" "}
          {children.length} actions complete
        </p>
      )}
      {r.kind === "Course" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const assignment = item(
              "Assignment",
              topic,
              "Academic",
              String(new FormData(e.currentTarget).get("date")),
            );
            assignment.parent = r.id;
            assignment.data.section = "Assignments";
            const days = Math.round(
              (Date.parse(assignment.due!) - Date.parse(today)) / 86400000,
            );
            const sessions = Array.from(
              { length: Math.min(study, days) },
              (_, i) => ({
                ...item(
                  "Action",
                  "Study · " + topic,
                  "Academic",
                  add(today, Math.floor((i * days) / Math.min(study, days))),
                ),
                parent: assignment.id,
                data: { section: "Study planner", minutes: 25, links: [r.id] },
              }),
            );
            save([assignment, ...sessions], () => setTopic(""));
          }}
        >
          <h3>Plan an assignment</h3>
          <label>
            Assignment
            <input
              required
              maxLength={300}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </label>
          <label>
            Deadline
            <input type="date" required name="date" min={add(today, 1)} />
          </label>
          <label>
            25-minute study blocks
            <input
              type="number"
              min="1"
              max="12"
              required
              value={study}
              onChange={(e) => setStudy(+e.target.value)}
            />
          </label>
          <p>Up to one block per day, spread between today and the deadline.</p>
          <button className="primary">Add assignment and study blocks</button>
        </form>
      )}
      {related.length > 0 && (
        <>
          <h3>Connected</h3>
          <Rows list={related} />
        </>
      )}
    </Modal>
  );
}
