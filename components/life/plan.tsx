"use client";
import { useState } from "react";
import {
  add,
  week,
  item,
  commitments,
  score,
  hubs,
  names,
  type Item,
  type Hub,
} from "@/lib/life";
import { useLife } from "./store";
import { Rows, Modal } from "./records";

export function Plan() {
  const { today, rows, save } = useLife();
  const goals = rows.filter((x) => x.kind === "Goal");
  const [cycle, pick] = useState(""),
    [making, make] = useState(false),
    [weekNo, select] = useState(0);
  const cycles = Array.from(
    new Set(goals.map((x) => x.data.start!).filter(Boolean)),
  )
    .sort()
    .reverse();
  const start = cycle || cycles[0] || today,
    group = goals.filter((r) => r.data.start === start);
  const current = week(start, today),
    w = weekNo || Math.max(1, Math.min(13, current));
  const list = rows.filter(
    (r) => r.data.cycle === start && r.data.week === w && r.kind === "Action",
  );
  const stats = score(list),
    review = rows.find((r) => r.source === "review:" + start + ":" + w);
  const [lighter, reduce] = useState(false);

  const [title, name] = useState(""),
    [target, setTarget] = useState(0),
    [base, setBase] = useState(0);
  const pace = (target - base) / 12;
  const [days, setDays] = useState("0");
  const canNew = !cycles.length || (current > 12 && start === cycles[0]);
  return (
    <>
      <div className="panel">
        <div className="tools">
          <h2>
            {group.length
              ? "Week " + w + (w === 13 ? " · Debrief" : " of 12")
              : "What would you like to accomplish?"}
          </h2>
          {cycles.length > 1 && (
            <select
              aria-label="Cycle"
              value={start}
              onChange={(e) => {
                pick(e.target.value);
                select(0);
              }}
            >
              {cycles.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
          {(canNew || (current <= 12 && group.length < 3)) && (
            <button className="primary" onClick={() => make(true)}>
              {canNew ? "Start a 12-week plan" : "+ Goal"}
            </button>
          )}
        </div>
        {!group.length ? (
          <p>
            Choose one outcome. We’ll organize the weekly steps. You can also
            use Today without a plan.
          </p>
        ) : (
          <>
            <p>
              {start} – {add(start, 83)} · Week 13 for reflection
            </p>
            <div className="weeks">
              {Array.from({ length: 13 }, (_, i) => (
                <button
                  key={i}
                  aria-pressed={w === i + 1}
                  onClick={() => {
                    select(i + 1);
                    reduce(false);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            {group.map((g) => (
              <Outcome key={g.id} g={g} />
            ))}
          </>
        )}
      </div>
      {making && (
        <Modal close={() => make(false)}>
          <h2>One measurable goal</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                get = (k: string) => String(f.get(k) || "").trim();
              const date = canNew ? get("date") : start;
              const offsets =
                days === "custom"
                  ? f.getAll("offset").map(Number)
                  : days === "once"
                    ? [0]
                    : days.split(",").map(Number);
              const selectedWeeks =
                days === "once"
                  ? [Math.max(1, week(date, today))]
                  : days === "custom"
                    ? f.getAll("week").map(Number)
                    : undefined;
              if (days === "once")
                offsets[0] =
                  Math.max(
                    0,
                    Math.round(
                      (Date.parse(today) - Date.parse(date)) / 86400000,
                    ),
                  ) % 7;
              const goal: Item = {
                ...item("Goal", ""),
                title: title.trim(),
                hub: get("hub") as Hub,
                due: add(date, 83),
                data: {
                  start: date,
                  cycle: date,
                  tactic: get("step"),
                  minutes: +get("minutes"),
                  baseline: base,
                  actual: base,
                  target,
                  unit: get("unit"),
                  frequency: offsets.length,
                },
              };
              const actions = commitments(goal, offsets, selectedWeeks).filter(
                (x) => x.due! >= today,
              );
              if (!actions.length) {
                window.alert(
                  "No future dates remain for this schedule. Choose a different frequency.",
                );
                return;
              }
              if (goal.title && goal.data.tactic && target !== base)
                save([goal, ...actions], () => {
                  pick(date);
                  select(0);
                  make(false);
                  name("");
                  setTarget(0);
                  setBase(0);
                  setDays("0");
                });
            }}
          >
            <label>
              Outcome
              <input
                required
                maxLength={300}
                value={title}
                onChange={(e) => name(e.target.value)}
                placeholder="Save for emergencies"
              />
            </label>
            <div className="pair">
              <label>
                Starting amount
                <input
                  type="number"
                  step="any"
                  value={base}
                  onChange={(e) => setBase(+e.target.value)}
                />
              </label>
              <label>
                Target
                <input
                  type="number"
                  step="any"
                  required
                  value={target || ""}
                  onChange={(e) => setTarget(+e.target.value)}
                />
              </label>
            </div>
            <div className="pair">
              <label>
                Units
                <input name="unit" placeholder="Dollars, lessons…" />
              </label>
              <label>
                Hub
                <select name="hub">
                  {hubs.slice(0, 4).map((h) => (
                    <option key={h} value={h}>
                      {names[h]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {canNew && (
              <label>
                Start
                <input
                  type="date"
                  required
                  name="date"
                  min={today}
                  defaultValue={today}
                />
              </label>
            )}
            <p>
              {target === base
                ? "Choose a different target."
                : "Suggested weekly change · " + pace.toFixed(2)}
            </p>
            <label>
              What action will you repeat?
              <input
                required
                name="step"
                maxLength={300}
                placeholder="Move money into savings"
              />
            </label>
            <div className="pair">
              <label>
                Repeat
                <select value={days} onChange={(e) => setDays(e.target.value)}>
                  <option value="once">Once</option>
                  <option value="custom">Choose days and weeks</option>
                  <option value="0">Weekly</option>
                  <option value="0,3">Twice a week</option>
                  <option value="0,2,4">Three times</option>
                  <option value="0,1,2,3,4,5,6">Daily</option>
                </select>
              </label>
              <label>
                Minutes each
                <input type="number" min={1} name="minutes" defaultValue="15" />
              </label>
            </div>
            {days === "custom" && (
              <>
                <fieldset>
                  <legend>Days from the start of each week</legend>
                  <div className="tools">
                    {Array.from({ length: 7 }, (_, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          name="offset"
                          value={i}
                          defaultChecked={!i}
                        />
                        Day {i + 1}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Active weeks</legend>
                  <div className="tools">
                    {Array.from({ length: 12 }, (_, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          name="week"
                          value={i + 1}
                          defaultChecked
                        />
                        {i + 1}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            <p>
              Past dates are skipped. Weekly steps start on the first day of
              each plan week.
            </p>
            <button className="primary" disabled={target === base}>
              Approve schedule
            </button>
          </form>
        </Modal>
      )}
      {group.length > 0 && (
        <div className="panel">
          {w !== 13 ? (
            <>
              <small>Weekly execution · {add(start, (w - 1) * 7)}</small>
              <h2>
                {stats.percent === null
                  ? "No commitments"
                  : stats.done +
                    " of " +
                    stats.total +
                    " complete · " +
                    stats.percent +
                    "%"}
              </h2>
              <p>
                {list.reduce((a, x) => a + (x.data.minutes || 0), 0)} minutes
                planned ·{" "}
                {stats.percent === null
                  ? ""
                  : stats.percent >= 85
                    ? "Check whether the result is moving."
                    : "If the workload feels heavy, try a lighter week."}
              </p>
              <button onClick={() => reduce(!lighter)}>
                {lighter ? "Show all" : "Show lighter week"}
              </button>
              {lighter && (
                <p>
                  One open step per goal. Your original plan and score stay
                  intact.
                </p>
              )}
              <Rows
                list={list
                  .sort((a, b) => a.due!.localeCompare(b.due!))
                  .filter(
                    (r, i, a) =>
                      !lighter ||
                      (r.status === "open" &&
                        i ===
                          a.findIndex(
                            (x) => x.parent === r.parent && x.status === "open",
                          )),
                  )}
              />
            </>
          ) : (
            <>
              <h2>Cycle review</h2>
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i}>
                  Week {i + 1} ·{" "}
                  {score(
                    rows.filter(
                      (x) =>
                        x.kind === "Action" &&
                        x.data.cycle === start &&
                        x.data.week === i + 1,
                    ),
                  ).percent ?? "—"}
                  %
                </p>
              ))}
            </>
          )}
          <form
            key={start + w + review?.version}
            onSubmit={(e) => {
              e.preventDefault();
              const body = String(new FormData(e.currentTarget).get("review"));
              save([
                {
                  ...(review ||
                    item("Review", "Week " + w + " review", "Memory")),
                  source: "review:" + start + ":" + w,
                  data: { body, week: w, cycle: start },
                },
              ]);
            }}
          >
            <label>
              What worked? What would you change?
              <textarea
                name="review"
                required
                defaultValue={review?.data.body}
              />
            </label>
            <button>{review ? "Update review" : "Save review"}</button>
          </form>
        </div>
      )}
    </>
  );
}
function Outcome({ g }: { g: Item }) {
  const { save } = useLife(),
    d = g.data;
  const pct = Math.round(
    (100 * (d.actual! - d.baseline!)) / (d.target! - d.baseline!),
  );
  return (
    <article>
      <h3>{g.title}</h3>
      <progress
        aria-label="Outcome progress"
        max={100}
        value={Math.max(0, pct)}
      />
      <p>
        {d.actual} of {d.target} {d.unit} · {pct}% toward outcome
      </p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          save([
            {
              ...g,
              data: {
                ...d,
                actual: Number(new FormData(e.currentTarget).get("actual")),
              },
            },
          ]);
        }}
      >
        <input
          aria-label="Measured result"
          type="number"
          name="actual"
          step="any"
          defaultValue={d.actual}
          required
        />
        <button>Record result</button>
        <button
          type="button"
          onClick={() =>
            save([{ ...g, status: g.status === "paused" ? "open" : "paused" }])
          }
        >
          {g.status === "paused" ? "Resume" : "Pause"}
        </button>
      </form>
    </article>
  );
}
