import { applyBoardOp, columnsFrom, noteState, parseBoardJson, runSave, toApiColumns } from "./board.mjs";
import { jar } from "./django.mjs";
import { formatError } from "./html.mjs";
import {
  boardMarkup,
  conflictOob,
  editorMarkup,
  emptyEditor,
  gate,
  libraryOob,
  libraryResults,
  libraryStateOob,
  messageOob,
  previewMarkup,
  savedFields,
  boardSyncScript,
  workspace,
} from "./render.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function htmlResponse(body, setCookies = [], extra = {}) {
  const headers = new Headers();
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  if (extra.retarget) headers.set("hx-retarget", extra.retarget);
  if (extra.reswap) headers.set("hx-reswap", extra.reswap);
  for (const cookie of setCookies) headers.append("set-cookie", cookie);
  return new Response(body, { status: 200, headers });
}

function configFailure(error) {
  const message = error?.code === "API_ORIGIN" ? "The notes API is not configured." : "The notes API could not be reached.";
  return htmlResponse(gate({ message }));
}

async function respond(work) {
  try {
    return await work();
  } catch (error) {
    return configFailure(error);
  }
}

function denied(result, setCookies) {
  if (result?.status !== 403) return null;
  return htmlResponse(gate({ message: formatError(result.data) }), setCookies, {
    retarget: "#app",
    reswap: "innerHTML strip:false",
  });
}

function client(request) {
  return jar(request.headers.get("cookie") ?? "");
}

function listQuery(url, fallback = {}) {
  const params = url.searchParams;
  const query = params.get("q") ?? fallback.query ?? "";
  const pageValue = Number(params.get("page") ?? fallback.page ?? 1);
  const page = Number.isFinite(pageValue) && pageValue > 0 ? Math.floor(pageValue) : 1;
  const current = params.get("current") ?? fallback.current ?? "";
  return { query, page, current };
}

async function loadNotes(call, { query, page }) {
  const params = new URLSearchParams();
  const term = query.trim();
  if (term) params.set("q", term);
  if (page > 1) params.set("page", String(page));
  const suffix = params.size ? `?${params}` : "";
  return call("GET", `/api/notes/${suffix}`);
}

function libraryBlock(args) {
  return libraryOob(args);
}

async function notesArgs(call, list, currentId) {
  const notes = await loadNotes(call, list);
  if (notes.status === 403) return { denied: notes };
  const payload = notes.ok ? notes.data : { results: [], next: null, previous: null };
  return {
    denied: null,
    args: {
      payload,
      page: list.page,
      query: list.query.trim(),
      currentId,
      message: notes.ok ? "" : formatError(notes.data),
    },
  };
}

function editorFromNote(note, message = "") {
  const state = noteState(note);
  return editorMarkup({
    noteId: state.id,
    title: state.title,
    body: state.body,
    version: state.version,
    savedTitle: state.title,
    savedBody: state.body,
    savedBoard: state.columns,
    columns: state.columns,
    message,
  });
}

async function readFields(request) {
  const form = await request.formData();
  const text = (name) => String(form.get(name) ?? "");
  const whole = (name, fallback = 0) => {
    const parsed = Number(form.get(name));
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  return {
    noteId: text("note-id"),
    title: text("title"),
    body: text("body"),
    version: whole("saved-version"),
    savedTitle: text("saved-title"),
    savedBody: text("saved-body"),
    savedBoard: parseBoardJson(text("saved-board")),
    columns: columnsFrom(form, "col"),
    previewColumns: columnsFrom(form, "p"),
    previewVersion: whole("preview-version"),
    generation: text("generation") || "0",
    query: text("q"),
    page: Math.max(1, whole("page", 1) || 1),
    current: text("current"),
    op: text("op"),
    kind: text("kind") || "board",
    column: whole("column"),
    card: whole("card"),
    direction: text("direction"),
    username: text("username"),
    password: text("password"),
  };
}

function saveMessage(result) {
  if (result.status === 409) return "This note changed somewhere else. Your typing is still here.";
  if (!result.ok) return formatError(result.data);
  return result.wrote ? "Saved." : "Nothing new to save.";
}

async function conflictNote(call, result, noteId) {
  if (result.status !== 409 || !noteId) return null;
  const fresh = await call("GET", `/api/notes/${noteId}/`);
  return fresh.ok ? fresh.data : null;
}

export function sessionResponse(request) {
  return respond(async () => {
    const box = client(request);
    const session = await box.call("GET", "/api/auth/session/");
    const blocked = denied(session, box.setCookies());
    if (blocked) return blocked;
    if (!session.ok) return htmlResponse(gate({ message: "The session could not be checked." }), box.setCookies());
    if (!session.data) return htmlResponse(gate({}), box.setCookies());
    const list = { query: "", page: 1, current: "" };
    const notes = await notesArgs(box.call.bind(box), list, "");
    if (notes.denied) return denied(notes.denied, box.setCookies());
    const body = workspace({
      username: session.data.username,
      library: libraryResults(notes.args),
      editor: emptyEditor(),
    });
    return htmlResponse(body, box.setCookies());
  });
}

export function gateResponse(request) {
  const mode = new URL(request.url).searchParams.get("mode") === "login" ? "login" : "signup";
  return htmlResponse(gate({ mode }));
}

async function authenticate(request, path) {
  const box = client(request);
  const fields = await readFields(request);
  const result = await box.call("POST", path, { username: fields.username, password: fields.password });
  if (!result.ok) {
    const mode = path.endsWith("login/") ? "login" : "signup";
    return htmlResponse(gate({ mode, message: formatError(result.data) }), box.setCookies());
  }
  const list = { query: "", page: 1, current: "" };
  const notes = await notesArgs(box.call.bind(box), list, "");
  if (notes.denied) return denied(notes.denied, box.setCookies());
  const body = workspace({
    username: result.data.username,
    library: libraryResults(notes.args),
    editor: emptyEditor(),
  });
  return htmlResponse(body, box.setCookies());
}

export function signupResponse(request) {
  return respond(() => authenticate(request, "/api/auth/signup/"));
}

export function loginResponse(request) {
  return respond(() => authenticate(request, "/api/auth/login/"));
}

export function logoutResponse(request) {
  return respond(async () => {
    const box = client(request);
    const result = await box.call("POST", "/api/auth/logout/");
    const blocked = denied(result, box.setCookies());
    if (blocked) return blocked;
    return htmlResponse(gate({}), box.setCookies());
  });
}

export function notesResponse(request) {
  return respond(async () => {
    const box = client(request);
    const list = listQuery(new URL(request.url));
    const notes = await notesArgs(box.call.bind(box), list, list.current);
    if (notes.denied) return denied(notes.denied, box.setCookies());
    const body = `${libraryResults(notes.args)}${libraryStateOob(notes.args)}`;
    return htmlResponse(body, box.setCookies());
  });
}

async function editorShell(request, markup, currentId) {
  const box = client(request);
  const list = listQuery(new URL(request.url));
  const notes = await notesArgs(box.call.bind(box), list, currentId);
  if (notes.denied) return denied(notes.denied, box.setCookies());
  return htmlResponse(`${markup}${libraryBlock(notes.args)}`, box.setCookies());
}

export function newNoteResponse(request) {
  return respond(() => editorShell(request, editorMarkup({}), ""));
}

export function closedEditorResponse(request) {
  return respond(() => editorShell(request, emptyEditor(), ""));
}

export function openNoteResponse(request, id) {
  return respond(async () => {
    if (!UUID.test(id)) return htmlResponse(`${emptyEditor()}${messageOob("That note was not found.")}`);
    const box = client(request);
    const note = await box.call("GET", `/api/notes/${id}/`);
    const blocked = denied(note, box.setCookies());
    if (blocked) return blocked;
    const list = listQuery(new URL(request.url));
    if (!note.ok) {
      return htmlResponse(emptyEditor(formatError(note.data)), box.setCookies());
    }
    const notes = await notesArgs(box.call.bind(box), list, id);
    if (notes.denied) return denied(notes.denied, box.setCookies());
    return htmlResponse(`${editorFromNote(note.data)}${libraryBlock(notes.args)}`, box.setCookies());
  });
}

export function deleteNoteResponse(request, id) {
  return respond(async () => {
    if (!UUID.test(id)) return htmlResponse(emptyEditor());
    const box = client(request);
    const removed = await box.call("DELETE", `/api/notes/${id}/`);
    const blocked = denied(removed, box.setCookies());
    if (blocked) return blocked;
    const list = listQuery(new URL(request.url));
    if (!removed.ok) {
      return htmlResponse(messageOob(formatError(removed.data)), box.setCookies(), { retarget: "#request-sink" });
    }
    const notes = await notesArgs(box.call.bind(box), { ...list, current: "" }, "");
    if (notes.denied) return denied(notes.denied, box.setCookies());
    return htmlResponse(`${emptyEditor()}${libraryBlock(notes.args)}`, box.setCookies());
  });
}

export function boardResponse(request) {
  return respond(async () => {
    const fields = await readFields(request);
    const source = fields.kind === "preview" ? fields.previewColumns : fields.columns;
    const columns = applyBoardOp(source, fields);
    const empty =
      fields.kind === "preview"
        ? ""
        : `<p id="board-empty" class="muted" hx-swap-oob="outerHTML"${columns.length ? " hidden" : ""}>No columns yet. The note text stays either way.</p>`;
    return htmlResponse(`${boardMarkup(columns, fields.kind)}${empty}`);
  });
}

async function afterSave(box, fields, result) {
  const list = { query: fields.query, page: fields.page, current: result.current?.id || fields.current };
  const notes = await notesArgs(box.call.bind(box), list, list.current);
  if (notes.denied) return { blocked: denied(notes.denied, box.setCookies()) };
  const conflict = await conflictNote(box.call.bind(box), result, fields.noteId || result.current?.id);
  let body = "";
  if (result.current) body += savedFields(result.current);
  body += messageOob(saveMessage(result));
  body += conflictOob(conflict);
  if (result.ok) body += boardSyncScript(result.current.columns, fields.generation);
  body += libraryBlock(notes.args);
  return { blocked: null, body };
}

export function saveResponse(request) {
  return respond(async () => {
    const box = client(request);
    const fields = await readFields(request);
    const result = await runSave(fields, box.call.bind(box));
    const blocked = denied(result.status ? { status: result.status, data: result.data } : null, box.setCookies());
    if (blocked && !result.current) return blocked;
    const view = await afterSave(box, fields, result);
    if (view.blocked) return view.blocked;
    return htmlResponse(view.body, box.setCookies());
  });
}

export function organizeResponse(request) {
  return respond(async () => {
    const box = client(request);
    const fields = await readFields(request);
    const saved = await runSave(fields, box.call.bind(box));
    if (saved.status === 403) return denied(saved, box.setCookies());
    if (!saved.ok) {
      const view = await afterSave(box, fields, saved);
      if (view.blocked) return view.blocked;
      return htmlResponse(view.body, box.setCookies(), { retarget: "#request-sink" });
    }
    const organized = await box.call("POST", `/api/notes/${saved.current.id}/organize/`, {
      version: saved.current.version,
    });
    if (organized.status === 403) return denied(organized, box.setCookies());
    const list = { query: fields.query, page: fields.page, current: saved.current.id };
    const notes = await notesArgs(box.call.bind(box), list, saved.current.id);
    if (notes.denied) return denied(notes.denied, box.setCookies());
    const preview = organized.ok
      ? previewMarkup(organized.data.columns ?? [], organized.data.version, fields.generation)
      : "";
    const message = organized.ok
      ? "Review the suggestion, then accept or discard it."
      : formatError(organized.data);
    const body = `${preview}${savedFields(saved.current)}${messageOob(message)}${conflictOob(null)}${libraryBlock(notes.args)}`;
    // An empty preview must not clear #preview-slot. OOB still updates the message and saved fields.
    const extra = organized.ok ? {} : { retarget: "#request-sink" };
    return htmlResponse(body, box.setCookies(), extra);
  });
}

export function acceptResponse(request) {
  return respond(async () => {
    const box = client(request);
    const fields = await readFields(request);
    if (!fields.noteId) return htmlResponse(messageOob("Save the note before accepting a suggestion."));
    const replaced = await box.call("PUT", `/api/notes/${fields.noteId}/board/`, {
      version: fields.previewVersion,
      columns: toApiColumns(fields.previewColumns),
    });
    if (replaced.status === 403) return denied(replaced, box.setCookies());
    const list = { query: fields.query, page: fields.page, current: fields.noteId };
    const notes = await notesArgs(box.call.bind(box), list, fields.noteId);
    if (notes.denied) return denied(notes.denied, box.setCookies());
    if (replaced.status === 409) {
      const fresh = await box.call("GET", `/api/notes/${fields.noteId}/`);
      const body = `${messageOob("The note changed before this suggestion was accepted. It is still here.")}${conflictOob(fresh.ok ? fresh.data : null)}${libraryBlock(notes.args)}`;
      return htmlResponse(body, box.setCookies());
    }
    if (!replaced.ok) {
      return htmlResponse(`${messageOob(formatError(replaced.data))}${libraryBlock(notes.args)}`, box.setCookies());
    }
    const markup = editorFromNote(replaced.data, "Suggestion saved.");
    const body = `
      <div id="accepted-editor" hidden>${markup}</div>
      <script>
        (function () {
          var open = document.getElementById("note-id");
          var next = document.getElementById("accepted-editor");
          var editor = document.getElementById("editor");
          if (!open || !next || !editor || open.value !== ${JSON.stringify(fields.noteId)}) return;
          editor.innerHTML = next.innerHTML;
          if (window.htmx) window.htmx.process(editor);
        })();
      </script>
      ${libraryBlock(notes.args)}`;
    return htmlResponse(body, box.setCookies());
  });
}
