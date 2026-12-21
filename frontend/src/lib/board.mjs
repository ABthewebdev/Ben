export function snapshot(note) {
  return (note?.columns ?? []).map((column) => ({
    id: column.id,
    name: column.name,
    cards: (column.cards ?? []).map((card) => ({ id: card.id, text: card.text })),
  }));
}

export function toApiColumns(columns) {
  return columns.map((column) => {
    const item = {
      name: column.name,
      cards: column.cards.map((card) => {
        const next = { text: card.text };
        if (card.id) next.id = card.id;
        return next;
      }),
    };
    if (column.id) item.id = column.id;
    return item;
  });
}

function normalize(columns) {
  return columns.map((column) => ({
    id: column.id || "",
    name: column.name,
    cards: column.cards.map((card) => ({ id: card.id || "", text: card.text })),
  }));
}

export function sameBoard(left, right) {
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

export function parseBoardJson(value) {
  if (!value) return [];
  try {
    const data = JSON.parse(value);
    if (!Array.isArray(data)) return [];
    return data.map((column) => ({
      id: typeof column?.id === "string" ? column.id : "",
      name: typeof column?.name === "string" ? column.name : "",
      cards: Array.isArray(column?.cards)
        ? column.cards.map((card) => ({
            id: typeof card?.id === "string" ? card.id : "",
            text: typeof card?.text === "string" ? card.text : "",
          }))
        : [],
    }));
  } catch {
    return [];
  }
}

export function columnsFrom(form, prefix) {
  const columns = [];
  for (const [key, value] of form.entries()) {
    if (typeof value !== "string") continue;
    let match = new RegExp(`^${prefix}(\\d+)-name$`).exec(key);
    if (match) {
      const index = Number(match[1]);
      columns[index] ??= { id: "", name: "", cards: [] };
      columns[index].name = value;
      continue;
    }
    match = new RegExp(`^${prefix}(\\d+)-id$`).exec(key);
    if (match) {
      const index = Number(match[1]);
      columns[index] ??= { id: "", name: "", cards: [] };
      columns[index].id = value;
      continue;
    }
    match = new RegExp(`^${prefix}(\\d+)-card-(\\d+)-text$`).exec(key);
    if (match) {
      const columnIndex = Number(match[1]);
      const cardIndex = Number(match[2]);
      columns[columnIndex] ??= { id: "", name: "", cards: [] };
      columns[columnIndex].cards[cardIndex] ??= { id: "", text: "" };
      columns[columnIndex].cards[cardIndex].text = value;
      continue;
    }
    match = new RegExp(`^${prefix}(\\d+)-card-(\\d+)-id$`).exec(key);
    if (match) {
      const columnIndex = Number(match[1]);
      const cardIndex = Number(match[2]);
      columns[columnIndex] ??= { id: "", name: "", cards: [] };
      columns[columnIndex].cards[cardIndex] ??= { id: "", text: "" };
      columns[columnIndex].cards[cardIndex].id = value;
    }
  }
  return columns.filter(Boolean).map((column) => ({
    id: column.id,
    name: column.name,
    cards: column.cards.filter(Boolean),
  }));
}

function move(list, index, direction) {
  const next = direction === "up" || direction === "earlier" ? index - 1 : index + 1;
  if (next < 0 || next >= list.length) return;
  const [item] = list.splice(index, 1);
  list.splice(next, 0, item);
}

export function applyBoardOp(columns, { op, column = 0, card = 0, direction = "" }) {
  const next = columns.map((item) => ({
    id: item.id,
    name: item.name,
    cards: item.cards.map((entry) => ({ id: entry.id, text: entry.text })),
  }));
  if (op === "add-column") {
    next.push({ id: "", name: "New column", cards: [] });
    return next;
  }
  const target = next[column];
  if (!target) return next;
  if (op === "remove-column") next.splice(column, 1);
  if (op === "move-column") move(next, column, direction);
  if (op === "add-card") target.cards.push({ id: "", text: "New card" });
  if (op === "remove-card") target.cards.splice(card, 1);
  if (op === "move-card") move(target.cards, card, direction);
  return next;
}

export function noteState(note) {
  return {
    id: String(note.id),
    version: note.version,
    title: note.title ?? "",
    body: note.body ?? "",
    columns: snapshot(note),
  };
}

export async function runSave(state, call) {
  let current = {
    id: state.noteId,
    version: state.version,
    title: state.savedTitle,
    body: state.savedBody,
    columns: state.savedBoard,
  };
  let wrote = false;

  if (!state.noteId) {
    const created = await call("POST", "/api/notes/", { title: state.title, body: state.body });
    if (!created.ok) return { ok: false, status: created.status, data: created.data, current: null, wrote: false };
    current = noteState(created.data);
    wrote = true;
  } else if (state.title !== state.savedTitle || state.body !== state.savedBody) {
    const body = { version: state.version };
    if (state.title !== state.savedTitle) body.title = state.title;
    if (state.body !== state.savedBody) body.body = state.body;
    const patched = await call("PATCH", `/api/notes/${state.noteId}/`, body);
    if (!patched.ok) return { ok: false, status: patched.status, data: patched.data, current: null, wrote: false };
    current = noteState(patched.data);
    wrote = true;
  }

  if (!sameBoard(state.columns, current.columns)) {
    const replaced = await call("PUT", `/api/notes/${current.id}/board/`, {
      version: current.version,
      columns: toApiColumns(state.columns),
    });
    if (!replaced.ok) {
      return { ok: false, status: replaced.status, data: replaced.data, current, wrote };
    }
    current = noteState(replaced.data);
    wrote = true;
  }

  return { ok: true, status: 200, data: null, current, wrote };
}
