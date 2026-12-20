const FIELD =
  "block w-full px-3 text-sm border rounded-md shadow-none border-muted bg-background text-foreground transition-colors duration-300 hover:border-muted-foreground/30 focus:border-muted-foreground/50 focus:ring-0 focus:outline-none";

const state = {
  user: null,
  saved: null,
  columns: [],
  preview: null,
  serverCopy: null,
  generation: 0,
  busy: false,
  authMode: "signup",
  query: "",
  page: 1,
  list: { results: [], next: null, previous: null },
};

const $ = (id) => document.getElementById(id);

function csrfToken() {
  const row = document.cookie.split("; ").find((item) => item.startsWith("csrftoken="));
  return row ? decodeURIComponent(row.slice("csrftoken=".length)) : "";
}

async function api(path, options = {}) {
  const headers = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.method && options.method !== "GET") headers["X-CSRFToken"] = csrfToken();
  const response = await fetch(path, {
    credentials: "same-origin",
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  if (!text) return { response, data: null };
  try {
    return { response, data: JSON.parse(text) };
  } catch {
    return { response, data: { detail: "The server returned an unexpected response." } };
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatError(data) {
  if (!data) return "Something went wrong.";
  if (typeof data.detail === "string") return data.detail;
  const parts = [];
  for (const [key, value] of Object.entries(data)) {
    if (key === "code" || key === "detail") continue;
    const messages = Array.isArray(value) ? value : [value];
    for (const message of messages) {
      if (message && typeof message === "object") continue;
      parts.push(String(message));
    }
  }
  return parts[0] || "Something went wrong.";
}

function showMessage(text) {
  $("message").textContent = text;
}

function touch() {
  state.generation += 1;
}

function stale(generation) {
  return generation !== state.generation;
}

function boardFromNote(note) {
  return note.columns.map((column) => ({
    id: column.id,
    name: column.name,
    cards: column.cards.map((card) => ({ id: card.id, text: card.text })),
  }));
}

function textChanged() {
  if (!state.saved) return $("title").value !== "" || $("body").value !== "";
  return $("title").value !== state.saved.title || $("body").value !== state.saved.body;
}

function boardChanged() {
  if (!state.saved) return state.columns.length > 0;
  return JSON.stringify(state.columns) !== JSON.stringify(boardFromNote(state.saved));
}

function renderAuthMode() {
  const signup = state.authMode === "signup";
  $("auth-submit").textContent = signup ? "Sign up" : "Log in";
  $("password").autocomplete = signup ? "new-password" : "current-password";
  $("auth-switch").textContent = signup ? "Already have an account? Log in" : "New here? Sign up";
}

function showEditor(visible) {
  $("editor-empty").classList.toggle("hidden", visible);
  $("editor").classList.toggle("hidden", !visible);
}

function renderSession() {
  const signedIn = Boolean(state.user);
  $("booting").classList.add("hidden");
  $("gate").classList.toggle("hidden", signedIn);
  $("workspace").classList.toggle("hidden", !signedIn);
  $("who").textContent = signedIn ? state.user.username : "";
  if (!signedIn) {
    state.saved = null;
    state.columns = [];
    state.preview = null;
    state.serverCopy = null;
    showEditor(false);
  }
}

function renderNotes(payload) {
  state.list = payload;
  const notes = payload.results || [];
  $("note-list").innerHTML = notes
    .map((note) => {
      const current = note.id === state.saved?.id;
      return `
        <li class="border-t border-muted first:border-t-0">
          <button
            type="button"
            data-open="${escapeHtml(note.id)}"
            ${current ? "data-current aria-current=\"page\"" : ""}
            class="group flex w-full items-start gap-3 py-4 text-left text-muted-foreground transition-colors hover:text-foreground data-current:text-foreground"
          >
            <span class="mt-2 size-1.5 shrink-0 rounded-full bg-muted group-data-current:bg-foreground" aria-hidden="true"></span>
            <span>
              <span class="block text-base font-medium text-foreground">${escapeHtml(note.title || "Untitled")}</span>
              <span class="mt-1 block text-sm text-muted-foreground">${escapeHtml(note.excerpt || "Empty note")}</span>
            </span>
          </button>
        </li>`;
    })
    .join("");
  $("library-empty").classList.toggle("hidden", notes.length > 0);
  const showPager = Boolean(payload.next || payload.previous);
  $("pager").classList.toggle("is-hidden", !showPager);
  $("page-label").textContent = `Page ${state.page}`;
  $("newer").classList.toggle("hidden", !payload.previous);
  $("older").classList.toggle("hidden", !payload.next);
}

function renderColumns(target, columns, kind) {
  target.innerHTML = columns
    .map((column, columnIndex) => {
      const cards = column.cards
        .map(
          (card, cardIndex) => `
            <div class="mt-6 border-t border-muted pt-4">
              <label for="${kind}-${columnIndex}-${cardIndex}" class="block text-xs font-medium text-foreground">Card</label>
              <textarea
                id="${kind}-${columnIndex}-${cardIndex}"
                data-kind="${kind}"
                data-field="card"
                data-column="${columnIndex}"
                data-card="${cardIndex}"
                class="mt-2 min-h-24 py-3 ${FIELD}"
              >${escapeHtml(card.text)}</textarea>
              <div class="mt-3 flex flex-wrap items-center gap-4">
                <button type="button" data-kind="${kind}" data-action="move-card" data-column="${columnIndex}" data-card="${cardIndex}" data-direction="up" class="text-sm font-medium text-foreground">Up</button>
                <button type="button" data-kind="${kind}" data-action="move-card" data-column="${columnIndex}" data-card="${cardIndex}" data-direction="down" class="text-sm font-medium text-foreground">Down</button>
                <button type="button" data-kind="${kind}" data-action="remove-card" data-column="${columnIndex}" data-card="${cardIndex}" class="text-sm font-medium text-muted-foreground">Remove</button>
              </div>
            </div>`,
        )
        .join("");
      return `
        <article class="bg-muted/60 p-6">
          <label for="${kind}-name-${columnIndex}" class="block text-xs font-medium text-foreground">Column</label>
          <input
            id="${kind}-name-${columnIndex}"
            maxlength="100"
            value="${escapeHtml(column.name)}"
            data-kind="${kind}"
            data-field="name"
            data-column="${columnIndex}"
            class="mt-2 h-10 ${FIELD}"
          />
          ${cards}
          <div class="mt-6">
            <button type="button" data-kind="${kind}" data-action="add-card" data-column="${columnIndex}" class="text-sm font-medium text-foreground">Add card</button>
          </div>
          <div class="mt-4 flex flex-wrap items-center gap-4">
            <button type="button" data-kind="${kind}" data-action="move-column" data-column="${columnIndex}" data-direction="earlier" class="text-sm font-medium text-foreground">Earlier</button>
            <button type="button" data-kind="${kind}" data-action="move-column" data-column="${columnIndex}" data-direction="later" class="text-sm font-medium text-foreground">Later</button>
            <button type="button" data-kind="${kind}" data-action="remove-column" data-column="${columnIndex}" class="text-sm font-medium text-muted-foreground">Remove column</button>
          </div>
        </article>`;
    })
    .join("");
}

function renderBoard() {
  renderColumns($("board"), state.columns, "board");
  $("board-empty").classList.toggle("hidden", state.columns.length > 0);
}

function renderPreview() {
  const visible = Boolean(state.preview);
  $("preview-wrap").classList.toggle("hidden", !visible);
  if (visible) renderColumns($("preview"), state.preview.columns, "preview");
}

function renderConflict() {
  const visible = Boolean(state.serverCopy);
  $("conflict").classList.toggle("hidden", !visible);
  $("saved-title").textContent = visible ? state.serverCopy.title || "Untitled" : "";
  $("saved-body").textContent = visible ? state.serverCopy.body : "";
}

function openSaved(note) {
  touch();
  state.saved = note;
  state.columns = boardFromNote(note);
  state.preview = null;
  state.serverCopy = null;
  showEditor(true);
  $("title").value = note.title;
  $("body").value = note.body;
  showMessage("");
  renderBoard();
  renderPreview();
  renderConflict();
}

async function refreshNotes() {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.page > 1) params.set("page", String(state.page));
  const search = params.toString();
  const { response, data } = await api(`/api/notes/${search ? `?${search}` : ""}`);
  if (response.ok) {
    renderNotes(data);
    $("library-message").textContent = "";
  } else {
    $("library-message").textContent = formatError(data);
  }
  return { response, data };
}

async function handleWrite(result, generation, replaceBoard) {
  if (result.response.status === 409) {
    showMessage("This note changed somewhere else. Your typing is still here.");
    if (state.saved) {
      const reloaded = await api(`/api/notes/${state.saved.id}/`);
      if (reloaded.response.ok && !stale(generation)) {
        state.serverCopy = reloaded.data;
        renderConflict();
      }
    }
    return false;
  }
  if (!result.response.ok) {
    showMessage(formatError(result.data));
    return false;
  }
  state.saved = result.data;
  if (replaceBoard && !stale(generation)) {
    state.columns = boardFromNote(result.data);
    renderBoard();
  }
  state.serverCopy = null;
  renderConflict();
  return true;
}

async function save(generation = state.generation) {
  let wrote = false;
  if (!state.saved) {
    const created = await api("/api/notes/", {
      method: "POST",
      body: { title: $("title").value, body: $("body").value },
    });
    if (!(await handleWrite(created, generation, false))) return false;
    wrote = true;
  } else if (textChanged()) {
    const body = { version: state.saved.version };
    if ($("title").value !== state.saved.title) body.title = $("title").value;
    if ($("body").value !== state.saved.body) body.body = $("body").value;
    const patched = await api(`/api/notes/${state.saved.id}/`, { method: "PATCH", body });
    if (!(await handleWrite(patched, generation, false))) return false;
    wrote = true;
  }
  if (boardChanged()) {
    const replaced = await api(`/api/notes/${state.saved.id}/board/`, {
      method: "PUT",
      body: { version: state.saved.version, columns: state.columns },
    });
    if (!(await handleWrite(replaced, generation, true))) return false;
    wrote = true;
  }
  if (!stale(generation)) {
    await refreshNotes();
    showMessage(wrote ? "Saved." : "Nothing new to save.");
  }
  return true;
}

function columnsFor(kind) {
  if (kind === "preview") return state.preview?.columns || null;
  if (kind === "board") return state.columns;
  return null;
}

function moveItem(list, index, direction) {
  const next = direction === "up" || direction === "earlier" ? index - 1 : index + 1;
  if (next < 0 || next >= list.length) return;
  const [item] = list.splice(index, 1);
  list.splice(next, 0, item);
}

function onColumnInput(event) {
  const target = event.target;
  const columns = columnsFor(target.dataset.kind);
  if (!columns || !target.dataset.field) return;
  if (target.dataset.kind === "board") touch();
  const column = columns[Number(target.dataset.column)];
  if (!column) return;
  if (target.dataset.field === "name") column.name = target.value;
  if (target.dataset.field === "card") column.cards[Number(target.dataset.card)].text = target.value;
}

function onColumnClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || !event.currentTarget.contains(target)) return;
  const columns = columnsFor(target.dataset.kind);
  if (!columns) return;
  if (target.dataset.kind === "board") touch();
  const columnIndex = Number(target.dataset.column);
  const cardIndex = Number(target.dataset.card);
  const column = columns[columnIndex];
  if (!column) return;
  if (target.dataset.action === "add-card") column.cards.push({ text: "New card" });
  if (target.dataset.action === "remove-card") column.cards.splice(cardIndex, 1);
  if (target.dataset.action === "remove-column") columns.splice(columnIndex, 1);
  if (target.dataset.action === "move-column") moveItem(columns, columnIndex, target.dataset.direction);
  if (target.dataset.action === "move-card") moveItem(column.cards, cardIndex, target.dataset.direction);
  if (target.dataset.kind === "preview") renderPreview();
  else renderBoard();
}

export function start() {
  renderAuthMode();
  $("title").addEventListener("input", touch);
  $("body").addEventListener("input", touch);
  $("auth-switch").addEventListener("click", () => {
    state.authMode = state.authMode === "signup" ? "login" : "signup";
    $("auth-message").textContent = "";
    renderAuthMode();
  });
  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const action = state.authMode === "login" ? "login" : "signup";
    const { response, data } = await api(`/api/auth/${action}/`, {
      method: "POST",
      body: { username: $("username").value, password: $("password").value },
    });
    if (!response.ok) {
      $("auth-message").textContent = formatError(data);
      return;
    }
    state.user = data;
    state.query = "";
    state.page = 1;
    $("search").value = "";
    $("auth-message").textContent = "";
    renderSession();
    await refreshNotes();
  });
  $("logout").addEventListener("click", async () => {
    await api("/api/auth/logout/", { method: "POST" });
    state.user = null;
    state.query = "";
    state.page = 1;
    renderSession();
  });
  $("search-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    state.query = $("search").value.trim();
    state.page = 1;
    await refreshNotes();
  });
  $("newer").addEventListener("click", async () => {
    if (!state.list.previous || state.page < 2) return;
    state.page -= 1;
    await refreshNotes();
  });
  $("older").addEventListener("click", async () => {
    if (!state.list.next) return;
    state.page += 1;
    await refreshNotes();
  });
  $("new-note").addEventListener("click", () => {
    touch();
    state.saved = null;
    state.columns = [];
    state.preview = null;
    state.serverCopy = null;
    showEditor(true);
    $("title").value = "";
    $("body").value = "";
    showMessage("");
    renderBoard();
    renderPreview();
    renderConflict();
    renderNotes(state.list);
  });
  $("note-list").addEventListener("click", async (event) => {
    const opener = event.target.closest("[data-open]");
    if (!opener) return;
    const { response, data } = await api(`/api/notes/${opener.dataset.open}/`);
    if (response.ok) {
      openSaved(data);
      renderNotes(state.list);
    } else $("library-message").textContent = formatError(data);
  });
  $("save").addEventListener("click", () => save());
  $("organize").addEventListener("click", async () => {
    const generation = state.generation;
    if (!(await save(generation))) return;
    if (stale(generation) || !state.saved) return;
    const noteId = state.saved.id;
    const version = state.saved.version;
    const { response, data } = await api(`/api/notes/${noteId}/organize/`, {
      method: "POST",
      body: { version },
    });
    if (stale(generation) || state.saved?.id !== noteId || state.saved?.version !== version) return;
    if (!response.ok) {
      showMessage(formatError(data));
      return;
    }
    state.preview = data;
    renderPreview();
    showMessage("Review the suggestion, then accept or discard it.");
  });
  $("discard").addEventListener("click", () => {
    state.preview = null;
    renderPreview();
    showMessage("Suggestion discarded.");
  });
  $("accept").addEventListener("click", async () => {
    if (!state.preview || !state.saved || state.busy) return;
    state.busy = true;
    $("accept").disabled = true;
    const generation = state.generation;
    const noteId = state.saved.id;
    try {
      const result = await api(`/api/notes/${noteId}/board/`, {
        method: "PUT",
        body: { version: state.preview.version, columns: state.preview.columns },
      });
      if (stale(generation) || state.saved?.id !== noteId) return;
      if (result.response.status === 409) {
        showMessage("The note changed before this suggestion was accepted. It is still here.");
        const reloaded = await api(`/api/notes/${noteId}/`);
        if (reloaded.response.ok && !stale(generation) && state.saved?.id === noteId) {
          state.serverCopy = reloaded.data;
          renderConflict();
        }
        return;
      }
      if (!result.response.ok) {
        showMessage(formatError(result.data));
        return;
      }
      state.preview = null;
      openSaved(result.data);
      await refreshNotes();
      showMessage("Suggestion saved.");
    } finally {
      state.busy = false;
      $("accept").disabled = false;
    }
  });
  $("delete").addEventListener("click", async () => {
    if (!state.saved) {
      state.columns = [];
      state.preview = null;
      state.serverCopy = null;
      showEditor(false);
      renderNotes(state.list);
      return;
    }
    if (!confirm("Delete this note and its board?")) return;
    const generation = state.generation;
    const { response, data } = await api(`/api/notes/${state.saved.id}/`, { method: "DELETE" });
    if (!response.ok) {
      showMessage(formatError(data));
      return;
    }
    if (stale(generation)) return;
    touch();
    state.saved = null;
    state.columns = [];
    state.preview = null;
    state.serverCopy = null;
    showEditor(false);
    await refreshNotes();
  });
  $("add-column").addEventListener("click", () => {
    touch();
    state.columns.push({ name: "New column", cards: [] });
    renderBoard();
  });
  $("use-saved").addEventListener("click", () => {
    if (state.serverCopy) openSaved(state.serverCopy);
  });
  $("board").addEventListener("input", onColumnInput);
  $("board").addEventListener("click", onColumnClick);
  $("preview").addEventListener("input", onColumnInput);
  $("preview").addEventListener("click", onColumnClick);

  api("/api/auth/session/").then(async ({ response, data }) => {
    if (!response.ok) {
      $("booting").classList.add("hidden");
      $("gate").classList.remove("hidden");
      $("auth-message").textContent = "The session could not be checked.";
      return;
    }
    state.user = data;
    renderSession();
    if (data) await refreshNotes();
  });
}
