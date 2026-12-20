import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assign, getDb, getQueue } from "./queue.ts";
import { POST as create } from "./app/api/requests/route.ts";
import { POST as run } from "./app/api/assign/route.ts";

process.env.QUEUE_DB = ":memory:";
afterEach(() => getDb().close());

const input = { title: "Fix search", priority: 1, skill: "data", effortPoints: 1 };

function post(body: string) {
  return new Request("http://localhost", { method: "POST", body });
}

test("the seed starts unassigned and uses the most remaining capacity, then lowest agent ID", () => {
  const queue = getQueue();
  assert.equal(queue.agents.length, 3);
  assert.equal(queue.requests.length, 9);
  assert.ok(queue.requests.every(r => !r.agentId && !r.reason));

  const result = assign();
  assert.equal(result.assignedCount, 6);
  assert.deepEqual(result.unassignedIds, ["R105", "R106", "R108"]);

  const assignments = getQueue().requests.map(r => [r.id, r.agentId, r.reason]);
  assert.deepEqual(assignments, [
    ["R101", "A2", null],
    ["R103", "A3", null],
    ["R105", null, "no_matching_skill"],
    ["R102", "A1", null],
    ["R106", null, "no_capacity"],
    ["R107", "A1", null],
    ["R108", null, "no_capacity"],
    ["R104", "A2", null],
    ["R109", "A2", null]
  ]);
});

test("priority, creation time and ID decide who gets the last available slot", () => {
  getDb().exec(`
    DELETE FROM requests;
    INSERT INTO requests (id, title, priority, createdAt, skill, effortPoints) VALUES
      ('R201', 'Lower priority', 2, '2026-11-10T08:00:00Z', 'ui', 4),
      ('R202', 'Later',          1, '2026-11-10T10:00:00Z', 'ui', 4),
      ('R204', 'Higher ID',      1, '2026-11-10T09:00:00Z', 'ui', 4),
      ('R203', 'Lower ID',       1, '2026-11-10T09:00:00Z', 'ui', 4);
  `);
  const result = assign();
  assert.deepEqual(result.unassignedIds, ["R204", "R202", "R201"]);
  assert.equal(getQueue().requests[0].agentId, "A1");
});

test("a second run changes nothing", () => {
  const first = assign();
  const before = getQueue();
  const next = assign();
  assert.equal(next.assignedCount, 0);
  assert.deepEqual(next.unassignedIds, first.unassignedIds);
  assert.deepEqual(getQueue(), before);
});

test("new requests use only the capacity left by existing assignments", async () => {
  assign();
  const before = getQueue().requests;
  await create(post(JSON.stringify(input)));
  await create(post(JSON.stringify(input)));
  assert.equal(assign().assignedCount, 1);
  const rows = getQueue().requests;
  assert.deepEqual(rows.filter(r => r.id <= "R109"), before);
  assert.equal(rows.find(r => r.id === "R110")?.agentId, "A3");
  assert.equal(rows.find(r => r.id === "R111")?.reason, "no_capacity");
});

test("valid boundaries are accepted and IDs and times come from the server", async () => {
  const first = await create(post(JSON.stringify({ ...input, title: " abc " })));
  const second = await create(post(JSON.stringify({
    title: "x".repeat(120), priority: 3, skill: "security", effortPoints: 5
  })));
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  const a = await first.json();
  const b = await second.json();
  assert.equal(a.title, "abc");
  assert.notEqual(a.id, b.id);
  assert.ok(Number.isFinite(Date.parse(a.createdAt)));
  assert.equal(b.agentId, null);
});

test("invalid fields, missing data and malformed JSON do not create requests", async () => {
  const invalid = [
    { title: "   " }, { title: " ab " }, { title: "x".repeat(121) }, { title: 123 },
    { priority: 0 }, { priority: 4 }, { priority: 1.5 }, { priority: "1" },
    { skill: "API" }, { skill: "other" }, { skill: ["api"] },
    { effortPoints: 0 }, { effortPoints: 6 }, { effortPoints: 2.5 }, { effortPoints: "2" }
  ];
  const bodies = invalid.map(values => JSON.stringify({ ...input, ...values }));
  for (const body of [...bodies, "", "{", "null", "[]", "1", "{}"]) {
    const response = await create(post(body));
    assert.equal(response.status, 400, body);
    assert.ok((await response.json()).error);
  }
  assert.equal(getQueue().requests.length, 9);
});

test("a malformed assignment call does not change the queue", async () => {
  const before = getQueue();
  const response = await run(post("{"));
  assert.equal(response.status, 400);
  assert.deepEqual(getQueue(), before);
});
