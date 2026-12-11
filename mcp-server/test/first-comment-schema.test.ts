import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATFORM_SPECIFIC_SCHEMA, SCHEDULE_PLATFORM_SPECIFIC_SCHEMA } from "../src/index.ts";

// From 2026-06-04 the create_post/update_post schema listed only platform keys,
// so z.object dropped a top-level _firstComment before the request was made.
test("create_post keeps the post's first comment and a network's own", () => {
  const parsed = PLATFORM_SPECIFIC_SCHEMA.parse({
    _firstComment: "Link in bio",
    linkedin: { _firstComment: "Read the article" },
    x: { _firstComment: "" },
  });
  assert.deepEqual(parsed, {
    _firstComment: "Link in bio",
    linkedin: { _firstComment: "Read the article" },
    x: { _firstComment: "" },
  });
});

test("a channel-keyed platform still passes its own first comment through", () => {
  const parsed = PLATFORM_SPECIFIC_SCHEMA.parse({ telegram: { _firstComment: "Comments below" } });
  assert.deepEqual(parsed, { telegram: { _firstComment: "Comments below" } });
});

test("the first comment must be text", () => {
  assert.equal(PLATFORM_SPECIFIC_SCHEMA.safeParse({ _firstComment: 5 }).success, false);
});

// Schedules took a record of records, which refused the top-level text outright.
test("schedules accept the post's first comment beside platform options", () => {
  const value = { _firstComment: "Link in bio", pinterest: { title: "T" }, linkedin: { _firstComment: "Own" } };
  assert.deepEqual(SCHEDULE_PLATFORM_SPECIFIC_SCHEMA.parse(value), value);
});
