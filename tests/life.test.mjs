import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  item,
  transition,
  week,
  rank,
  score,
  commitments,
  add,
  parseDate,
  nextDue,
} from "../lib/life.ts";
const today = "2027-01-31";
test("A hard deadline outranks a stale errand while blocked work waits", () => {
  const errand = item("Action", "Organize", "Lifestyle", "2026-03-01");
  const bill = item("Bill", "Electricity", "Control", today);
  bill.data.priority = 3;
  const blocked = item("Assignment", "Homework", "Academic", today);
  blocked.data.blocked = errand.id;
  assert.deepEqual(rank([errand, blocked, bill], today), [bill, errand]);
});
test("One occurrence per approved day, measured outcomes stay independent", () => {
  const g = item("Goal", "Reserve");
  g.data = { start: today, tactic: "Transfer", actual: 0, target: 1200 };
  const rows = commitments(g, [0, 2, 4]);
  assert.equal(rows.length, 36);
  assert.equal(new Set(rows.map((x) => x.source)).size, 36);
  assert.equal(week(today, add(today, 84)), 13);
  assert.equal(score([]).percent, null);
  const [done] = transition(rows[0], "done", rows, today);
  assert.equal(score([done, ...rows.slice(1, 3)]).percent, 33);
  assert.equal(g.data.actual, 0);
  assert.equal(score(transition(done, done.data.from, rows, today)).percent, 0);
});
test("Repeats skip missed dates, undo suspends the next occurrence, redo reuses it", () => {
  const r = item("Routine", "Filter", "Lifestyle", today);
  r.data.repeat = "Quarterly";
  const [done, next] = transition(r, "done", [r], today);
  assert.equal(next.due, "2027-04-30");
  const [open, paused] = transition(done, "open", [done, next], today);
  assert.equal(paused.status, "paused");
  assert.equal(transition(open, "done", [open, paused], today)[1].id, next.id);
  assert.equal(nextDue("2026-01-01", "Daily", today), "2027-02-01");
});
test("Dates follow local calendar boundaries", () => {
  assert.equal(parseDate("dentist tomorrow", today), "2027-02-01");
  assert.equal(parseDate("2027-02-30", today), null);
  assert.equal(parseDate("idea", today), null);
});
test("UJG v2 anchors and retired colors", () => {
  const css = readFileSync("app/life.css", "utf8").toUpperCase();
  for (const hex of "0A0A0A 47107D D9531A F2B01E 0D5E39 E8E6E1 A8A5A0 2E6B4F 042F1E C15C27 E1A443 587156 E28D1F F7DFC0 B04720".split(
    " ",
  ))
    assert.ok(css.includes("#" + hex));
  assert.doesNotMatch(css, /#(5F2C82|E86100|DCA424|042D1D|7E3209)/);
});
