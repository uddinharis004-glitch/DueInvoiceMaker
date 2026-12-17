import assert from "node:assert/strict";
import test from "node:test";

import { todayDateInputValue } from "../lib/utils.ts";

test("keeps the current Chicago calendar date after UTC has advanced", () => {
  const eveningInChicago = new Date("2026-12-17T02:00:00.000Z");

  assert.equal(todayDateInputValue(eveningInChicago, "America/Chicago"), "2026-12-16");
});

test("uses the next date once midnight passes in Chicago", () => {
  const afterMidnightInChicago = new Date("2026-12-17T06:01:00.000Z");

  assert.equal(todayDateInputValue(afterMidnightInChicago, "America/Chicago"), "2026-12-17");
});
