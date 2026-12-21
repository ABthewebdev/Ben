import assert from "node:assert/strict";
import test from "node:test";
import { applyBoardOp, columnsFrom, runSave, toApiColumns } from "./board.mjs";
import { escapeHtml, formatError } from "./html.mjs";

test("escapeHtml encodes markup", () => {
  assert.equal(escapeHtml(`<b>&"'</b>`), "&lt;b&gt;&amp;&quot;'&lt;/b&gt;");
});

test("formatError prefers detail, then the first field string", () => {
  assert.equal(formatError({ code: 400, detail: "Note changed" }), "Note changed");
  assert.equal(formatError({ username: ["Already taken"] }), "Already taken");
  assert.equal(formatError(null), "Something went wrong.");
});

test("columnsFrom reads board fields and skips holes", () => {
  const form = new FormData();
  form.set("col0-id", "c1");
  form.set("col0-name", "Shopping");
  form.set("col0-card-0-id", "k1");
  form.set("col0-card-0-text", "Buy oats");
  form.set("col1-name", "Calls");
  form.set("col1-card-0-text", "Call Sam");
  assert.deepEqual(columnsFrom(form, "col"), [
    { id: "c1", name: "Shopping", cards: [{ id: "k1", text: "Buy oats" }] },
    { id: "", name: "Calls", cards: [{ id: "", text: "Call Sam" }] },
  ]);
});

test("applyBoardOp moves, adds, and removes without calling the API", () => {
  const start = [{ id: "c1", name: "A", cards: [{ id: "k1", text: "one" }, { id: "k2", text: "two" }] }];
  const moved = applyBoardOp(start, { op: "move-card", column: 0, card: 1, direction: "up" });
  assert.deepEqual(moved[0].cards.map((card) => card.text), ["two", "one"]);
  assert.equal(applyBoardOp(start, { op: "add-column" }).at(-1).name, "New column");
  assert.equal(applyBoardOp(start, { op: "remove-column", column: 0 }).length, 0);
  assert.deepEqual(start[0].cards.map((card) => card.text), ["one", "two"]);
});

test("toApiColumns omits blank ids and positions", () => {
  assert.deepEqual(
    toApiColumns([
      { id: "", name: "Shopping", cards: [{ id: "", text: "Buy oats" }] },
      { id: "c2", name: "Calls", cards: [{ id: "k2", text: "Call Sam" }] },
    ]),
    [
      { name: "Shopping", cards: [{ text: "Buy oats" }] },
      { id: "c2", name: "Calls", cards: [{ id: "k2", text: "Call Sam" }] },
    ],
  );
});

test("runSave creates, then puts the board with the created version", async () => {
  const calls = [];
  const result = await runSave(
    {
      noteId: "",
      title: "Errands",
      body: "Buy oats",
      version: 0,
      savedTitle: "",
      savedBody: "",
      savedBoard: [],
      columns: [{ id: "", name: "Shopping", cards: [{ id: "", text: "Buy oats" }] }],
    },
    async (method, path, body) => {
      calls.push({ method, path, body });
      if (method === "POST") {
        return { ok: true, status: 201, data: { id: "n1", version: 1, title: body.title, body: body.body, columns: [] } };
      }
      return {
        ok: true,
        status: 200,
        data: { id: "n1", version: 2, title: "Errands", body: "Buy oats", columns: [{ id: "c1", name: "Shopping", position: 0, cards: [{ id: "k1", text: "Buy oats", position: 0 }] }] },
      };
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.wrote, true);
  assert.equal(calls[1].body.version, 1);
  assert.equal(result.current.columns[0].id, "c1");
});

test("runSave stops on 409 and does not send the board", async () => {
  const calls = [];
  const result = await runSave(
    {
      noteId: "n1",
      title: "Weekend",
      body: "Buy oats",
      version: 1,
      savedTitle: "Errands",
      savedBody: "Buy oats",
      savedBoard: [],
      columns: [{ id: "", name: "Shopping", cards: [] }],
    },
    async (method, path, body) => {
      calls.push(method);
      return { ok: false, status: 409, data: { code: 409, detail: "Note changed" } };
    },
  );
  assert.deepEqual(calls, ["PATCH"]);
  assert.equal(result.status, 409);
  assert.equal(result.current, null);
});
