import { escapeHtml } from "./html.mjs";

// Class recipes match fundations/elements/Button.astro, Text.astro, and the
// form fields in the Flabbergasted sign-in. Fragments are HTML strings, so
// they cannot render those Astro components directly.

const displayMD =
  "text-2xl font-display font-medium tracking-tight text-balance text-foreground sm:text-2xl md:text-3xl lg:text-4xl";
const displaySM =
  "text-lg font-display font-medium tracking-tight text-balance text-foreground sm:text-xl md:text-2xl lg:text-3xl";
const copy = "mt-4 max-w-xl text-base text-muted-foreground";
const label = "text-sm font-medium text-muted-foreground";
const micro = "text-xs font-mono uppercase text-muted-foreground";
const field =
  "block w-full rounded-md border border-transparent bg-muted px-4 py-2 text-xs leading-tight text-muted-foreground shadow-sm ring-1 ring-secondary transition duration-300 ease-in-out placeholder-muted-foreground focus:z-10 focus:border-accent focus:ring-accent focus:ring-2 focus:outline-none";
const inputField = `${field} h-9`;
const bodyField = `${field} min-h-40`;
const cardField = `${field} min-h-24`;
const textControl = "font-medium text-xs text-accent-light hover:text-foreground";

function button(variant, size, extra = "") {
  const base =
    "flex items-center justify-center rounded-full text-center font-medium transition-colors duration-500 ease-in-out focus:outline focus:outline-2 outline-inset";
  const variants = {
    default: "bg-foreground text-background hover:bg-foreground/80 focus:outline-foreground",
    accent: "bg-accent text-foreground hover:bg-accent/80 focus:outline-accent",
    muted: "bg-secondary text-foreground hover:bg-secondary/70 focus:outline-secondary",
  };
  const sizes = {
    xxs: "h-7.5 px-5 py-2 text-xs",
    xs: "h-9 px-6 py-3 text-xs",
    sm: "h-10 px-6 py-3 text-sm",
    base: "h-11 px-8 py-4 text-base",
  };
  return [base, variants[variant], sizes[size], extra].filter(Boolean).join(" ");
}

function vals(object) {
  return escapeHtml(JSON.stringify(object));
}

function bump() {
  return `const g=document.getElementById('generation'); if(g) g.value=String(Number(g.value)+1)`;
}

const stripeCells = [
  "bg-meshMagenta",
  "bg-base-vertical-stripes",
  "bg-accent-horizontal-stripes",
  "bg-muted",
  "bg-base-horizontal-stripes",
  "bg-meshGreen",
  "bg-light-vertical-stripes",
  "bg-muted",
  "bg-meshPurple",
]
  .map((bg) => `<div aria-hidden="true" class="pointer-events-none aspect-square size-full ${bg}"></div>`)
  .join("");

export function boardMarkup(columns, kind) {
  const prefix = kind === "preview" ? "p" : "col";
  const include = kind === "preview" ? "#preview-form" : "#editor-form";
  const target = kind === "preview" ? "#preview" : "#board";
  if (!columns.length) return "";
  return columns
    .map((column, columnIndex) => {
      const cards = column.cards
        .map((card, cardIndex) => {
          const base = { kind, column: columnIndex, card: cardIndex };
          return `
            <div class="mt-6 border-t border-secondary pt-6">
              <label class="${micro}" for="${kind}-${columnIndex}-${cardIndex}">Card</label>
              <textarea id="${kind}-${columnIndex}-${cardIndex}" name="${prefix}${columnIndex}-card-${cardIndex}-text" class="${cardField} mt-2">${escapeHtml(card.text)}</textarea>
              <input type="hidden" name="${prefix}${columnIndex}-card-${cardIndex}-id" value="${escapeHtml(card.id || "")}" />
              <div class="mt-4 flex flex-wrap gap-2">
                <button type="button" class="${button("muted", "xxs", "w-fit")}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ ...base, op: "move-card", direction: "up" })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Up</button>
                <button type="button" class="${button("muted", "xxs", "w-fit")}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ ...base, op: "move-card", direction: "down" })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Down</button>
                <button type="button" class="${textControl}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ ...base, op: "remove-card" })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Remove</button>
              </div>
            </div>`;
        })
        .join("");
      return `
        <article class="bg-muted p-6">
          <label class="${micro}" for="${kind}-name-${columnIndex}">Column</label>
          <input id="${kind}-name-${columnIndex}" name="${prefix}${columnIndex}-name" maxlength="100" value="${escapeHtml(column.name)}" class="${inputField} mt-2 text-foreground" />
          <input type="hidden" name="${prefix}${columnIndex}-id" value="${escapeHtml(column.id || "")}" />
          ${cards}
          <div class="mt-6">
            <button type="button" class="${button("muted", "xxs", "w-fit")}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ kind, op: "add-card", column: columnIndex })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Add card</button>
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="${button("muted", "xxs", "w-fit")}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ kind, op: "move-column", column: columnIndex, direction: "earlier" })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Earlier</button>
            <button type="button" class="${button("muted", "xxs", "w-fit")}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ kind, op: "move-column", column: columnIndex, direction: "later" })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Later</button>
            <button type="button" class="${textControl}" hx-post="/fragments/board" hx-include="${include}" hx-target="${target}" hx-swap="innerHTML strip:false" hx-vals="${vals({ kind, op: "remove-column", column: columnIndex })}" ${kind === "board" ? `hx-on:click="${bump()}"` : ""}>Remove column</button>
          </div>
        </article>`;
    })
    .join("");
}

export function libraryResults({ payload, page, query, currentId, message = "" }) {
  const notes = payload?.results ?? [];
  const items = notes
    .map((note) => {
      const current = note.id === currentId;
      return `
        <li class="border-b border-secondary">
          <button type="button" class="flex w-full items-start gap-4 py-4 text-left" ${current ? 'aria-current="page"' : ""} hx-get="/fragments/editor/${escapeHtml(note.id)}" hx-include="#library-state" hx-target="#editor" hx-swap="innerHTML strip:false">
            <span class="mt-2 size-1.5 shrink-0 ${current ? "bg-accent" : "bg-secondary"}" aria-hidden="true"></span>
            <span>
              <span class="block text-sm font-medium text-foreground">${escapeHtml(note.title || "Untitled")}</span>
              <span class="mt-1 block text-xs text-muted-foreground">${escapeHtml(note.excerpt || "Empty note")}</span>
            </span>
          </button>
        </li>`;
    })
    .join("");
  const showPager = Boolean(payload?.next || payload?.previous);
  const q = encodeURIComponent(query ?? "");
  return `
    <ul class="mt-8 border-t border-secondary">${items}</ul>
    <p class="mt-4 text-sm text-muted-foreground"${notes.length ? " hidden" : ""}>No notes on this page.</p>
    <p id="library-message" class="mt-2 text-sm text-muted-foreground">${escapeHtml(message)}</p>
    <div class="mt-6 flex items-center gap-4"${showPager ? "" : " hidden"}>
      <button type="button" class="${button("muted", "xxs", "w-fit")}" ${payload?.previous ? "" : "hidden"} hx-get="/fragments/notes?page=${page - 1}&amp;q=${q}&amp;current=${encodeURIComponent(currentId ?? "")}" hx-target="#library-results" hx-swap="innerHTML strip:false">Newer</button>
      <p class="text-xs font-mono uppercase text-muted-foreground">Page ${page}</p>
      <button type="button" class="${button("muted", "xxs", "w-fit")}" ${payload?.next ? "" : "hidden"} hx-get="/fragments/notes?page=${page + 1}&amp;q=${q}&amp;current=${encodeURIComponent(currentId ?? "")}" hx-target="#library-results" hx-swap="innerHTML strip:false">Older</button>
    </div>`;
}

export function gate({ mode = "signup", message = "" }) {
  const signup = mode !== "login";
  return `
    <section id="gate" class="grid min-h-svh lg:grid-cols-3">
      <div class="relative hidden overflow-hidden border-r border-secondary lg:block" aria-hidden="true">
        <div class="grid grid-cols-3">${stripeCells}</div>
      </div>
      <div class="flex flex-col justify-center px-8 py-16 lg:col-span-2">
        <div class="mx-auto w-full max-w-md">
          <h1 class="${displayMD}">${signup ? "Sign up" : "Sign in"}</h1>
          <p class="${copy}">A private note. The original stays put.</p>
          <form id="auth-form" class="mt-10 flex flex-col gap-4" hx-post="${signup ? "/fragments/signup" : "/fragments/login"}" hx-target="#app" hx-swap="innerHTML strip:false">
            <div class="flex flex-col gap-1">
              <label class="${label}" for="username">Username</label>
              <input id="username" name="username" autocomplete="username" required class="${inputField}" />
            </div>
            <div class="flex flex-col gap-1">
              <label class="${label}" for="password">Password</label>
              <input id="password" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" required class="${inputField}" />
            </div>
            <button class="${button("accent", "base", "w-full")}" type="submit" hx-disable="this">${signup ? "Sign up" : "Log in"}</button>
          </form>
          <p class="mt-4 text-xs font-medium text-muted-foreground">
            <button type="button" class="${textControl}" hx-get="/fragments/gate?mode=${signup ? "login" : "signup"}" hx-target="#gate" hx-swap="outerHTML">${signup ? "Already have an account? Log in" : "New here? Sign up"}</button>
          </p>
          <p id="auth-message" class="mt-4 text-sm text-muted-foreground">${escapeHtml(message)}</p>
        </div>
      </div>
    </section>`;
}

function conflictMarkup(note) {
  if (!note) return `<div id="conflict" hidden></div>`;
  return `
    <div id="conflict" class="mt-8 border border-secondary bg-muted p-6">
      <p class="${micro}">Saved copy</p>
      <p class="mt-2 text-sm font-medium text-foreground">${escapeHtml(note.title || "Untitled")}</p>
      <p class="mt-2 text-sm text-muted-foreground">${escapeHtml(note.body ?? "")}</p>
      <button type="button" class="${button("muted", "xs", "mt-6 w-fit")}" hx-get="/fragments/editor/${escapeHtml(note.id)}" hx-include="#library-state" hx-target="#editor" hx-swap="innerHTML strip:false">Use the saved note</button>
    </div>`;
}

export function emptyEditor(message = "") {
  return `
    <div>
      <h2 class="${displaySM}">Nothing open.</h2>
      <p class="${copy}">Start a note, or pick one from the list.</p>
      <p class="mt-2 text-sm text-muted-foreground">${escapeHtml(message)}</p>
    </div>`;
}

export function editorMarkup({
  noteId = "",
  title = "",
  body = "",
  version = "",
  savedTitle = "",
  savedBody = "",
  savedBoard = [],
  columns = [],
  message = "",
  conflict = null,
  generation = 0,
}) {
  return `
    <p id="message" class="text-sm text-muted-foreground">${escapeHtml(message)}</p>
    ${conflictMarkup(conflict)}
    <form id="editor-form" class="mt-8" hx-on:input="if(!event.target.closest('#preview-form')){const g=document.getElementById('generation'); if(g) g.value=String(Number(g.value)+1)}">
      <input type="hidden" id="generation" name="generation" value="${escapeHtml(generation)}" />
      <input type="hidden" id="note-id" name="note-id" value="${escapeHtml(noteId)}" />
      <input type="hidden" id="saved-version" name="saved-version" value="${escapeHtml(version)}" />
      <textarea id="saved-title" name="saved-title" hidden>${escapeHtml(savedTitle)}</textarea>
      <textarea id="saved-body" name="saved-body" hidden>${escapeHtml(savedBody)}</textarea>
      <textarea id="saved-board" name="saved-board" hidden>${escapeHtml(JSON.stringify(savedBoard))}</textarea>
      <h2 class="${displaySM}">The note.</h2>
      <p class="${copy}">Text is saved on its own.</p>
      <div class="mt-8 flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <label class="${label}" for="title">Title</label>
          <input id="title" name="title" maxlength="255" autocomplete="off" value="${escapeHtml(title)}" class="${inputField} text-foreground" />
        </div>
        <div class="flex flex-col gap-1">
          <label class="${label}" for="body">Note</label>
          <textarea id="body" name="body" class="${bodyField} text-foreground">${escapeHtml(body)}</textarea>
        </div>
      </div>
      <div class="mt-8">
        <button type="button" class="${button("accent", "sm", "w-fit")}" hx-post="/fragments/save" hx-include="#library-state" hx-target="#request-sink" hx-swap="innerHTML strip:false" hx-disable="this">Save</button>
      </div>
      <p class="mt-8 max-w-xl text-sm text-muted-foreground">Organize sends this note to the configured AI provider. You can edit the suggestion, and nothing is stored until you accept it.</p>
      <div class="mt-4">
        <button type="button" class="${button("muted", "sm", "w-fit")}" hx-post="/fragments/organize" hx-include="#library-state" hx-target="#preview-slot" hx-swap="innerHTML strip:false" hx-sync="this:replace" hx-disable="this">Organize</button>
      </div>
      <div class="mt-4">
        ${
          noteId
            ? `<button type="button" class="${textControl}" hx-delete="/fragments/editor/${escapeHtml(noteId)}" hx-include="#library-state" hx-confirm="Delete this note and its board?" hx-target="#editor" hx-swap="innerHTML strip:false">Delete this note</button>`
            : `<button type="button" class="${textControl}" hx-get="/fragments/editor/closed" hx-include="#library-state" hx-target="#editor" hx-swap="innerHTML strip:false">Delete this note</button>`
        }
      </div>
      <h2 class="${displaySM} mt-12">The board.</h2>
      <p class="${copy}">Order is the order you see.</p>
      <div id="board" class="mt-8 grid grid-cols-1 gap-px bg-secondary md:grid-cols-2">${boardMarkup(columns, "board")}</div>
      <p class="mt-4 text-sm text-muted-foreground"${columns.length ? " hidden" : ""} id="board-empty">No columns yet. The note text stays either way.</p>
      <div class="mt-4">
        <button type="button" class="${button("muted", "sm", "w-fit")}" hx-post="/fragments/board" hx-include="#editor-form" hx-target="#board" hx-swap="innerHTML strip:false" hx-vals="${vals({ kind: "board", op: "add-column" })}" hx-on:click="${bump()}">Add column</button>
      </div>
    </form>
    <div id="preview-slot"></div>`;
}

export function previewMarkup(columns, version, generation) {
  return `
    <form id="preview-form" class="mt-12 border-t border-secondary pt-8">
      <div aria-hidden="true" class="pointer-events-none mb-8 h-16 border-y border-secondary bg-accent-horizontal-stripes"></div>
      <h2 class="${displaySM}">A suggestion.</h2>
      <p class="${copy}">Nothing is stored yet.</p>
      <input type="hidden" name="preview-version" value="${escapeHtml(version)}" />
      <div id="preview" class="mt-8 grid grid-cols-1 gap-px bg-secondary md:grid-cols-2">${boardMarkup(columns, "preview")}</div>
      <div class="mt-8 flex flex-wrap items-center gap-4">
        <button type="button" class="${button("accent", "sm", "w-fit")}" hx-post="/fragments/accept" hx-include="#editor-form,#library-state" hx-target="#request-sink" hx-swap="innerHTML strip:false" hx-disable="this">Accept</button>
        <button type="button" class="${textControl}" hx-on:click="document.getElementById('preview-slot')?.replaceChildren()">Discard</button>
      </div>
    </form>
    <script>
      (function () {
        var expected = ${JSON.stringify(String(generation))};
        var current = document.getElementById("generation");
        if (current && current.value !== expected) {
          var slot = document.getElementById("preview-slot");
          if (slot) slot.replaceChildren();
        }
      })();
    </script>`;
}

export function savedFields(current) {
  return `
    <input type="hidden" id="note-id" name="note-id" value="${escapeHtml(current.id)}" hx-swap-oob="outerHTML" />
    <input type="hidden" id="saved-version" name="saved-version" value="${escapeHtml(current.version)}" hx-swap-oob="outerHTML" />
    <textarea id="saved-title" name="saved-title" hidden hx-swap-oob="outerHTML">${escapeHtml(current.title)}</textarea>
    <textarea id="saved-body" name="saved-body" hidden hx-swap-oob="outerHTML">${escapeHtml(current.body)}</textarea>
    <textarea id="saved-board" name="saved-board" hidden hx-swap-oob="outerHTML">${escapeHtml(JSON.stringify(current.columns))}</textarea>`;
}

export function messageOob(text) {
  return `<p id="message" class="text-sm text-muted-foreground" hx-swap-oob="outerHTML">${escapeHtml(text)}</p>`;
}

export function conflictOob(note) {
  return conflictMarkup(note).replace("<div ", '<div hx-swap-oob="outerHTML" ');
}

export function libraryStateOob(args) {
  return `<input type="hidden" id="library-q" name="q" value="${escapeHtml(args.query ?? "")}" hx-swap-oob="outerHTML" />
    <input type="hidden" id="library-page" name="page" value="${escapeHtml(args.page)}" hx-swap-oob="outerHTML" />
    <input type="hidden" id="library-current" name="current" value="${escapeHtml(args.currentId ?? "")}" hx-swap-oob="outerHTML" />`;
}

export function libraryOob(args) {
  return `<div id="library-results" hx-swap-oob="innerHTML">${libraryResults(args)}</div>
    ${libraryStateOob(args)}`;
}

export function workspace({ username, library, editor }) {
  return `
    <div id="workspace">
      <header class="flex items-center justify-between border-b border-secondary px-8 py-4">
        <p class="font-display text-sm font-medium tracking-tight text-foreground">Notes</p>
        <div class="flex items-center gap-4">
          <p class="text-xs font-mono uppercase text-muted-foreground">${escapeHtml(username)}</p>
          <button type="button" class="${button("muted", "xs", "w-fit")}" hx-post="/fragments/logout" hx-target="#app" hx-swap="innerHTML strip:false" hx-disable="this">Log out</button>
        </div>
      </header>
      <div class="grid grid-cols-1 lg:grid-cols-12">
        <div class="border-b border-secondary px-8 py-8 lg:sticky lg:top-0 lg:col-span-4 lg:self-start lg:border-r lg:border-b-0">
          <h2 class="${displaySM}">Your notes.</h2>
          <p class="${copy}">Newest edits first.</p>
          <form id="search-form" class="mt-8 flex flex-col gap-4" hx-get="/fragments/notes" hx-include="#library-current" hx-target="#library-results" hx-swap="innerHTML strip:false">
            <div class="flex flex-col gap-1">
              <label class="${label}" for="search">Search</label>
              <input id="search" name="q" autocomplete="off" class="${inputField}" />
            </div>
            <input type="hidden" name="page" value="1" />
            <button class="${button("muted", "xs", "w-fit")}" type="submit">Search</button>
          </form>
          <div class="mt-4">
            <button type="button" class="${button("accent", "sm", "w-fit")}" hx-get="/fragments/editor/new" hx-include="#library-state" hx-target="#editor" hx-swap="innerHTML strip:false">New note</button>
          </div>
          <div id="library-state">
            <input type="hidden" id="library-q" name="q" value="" />
            <input type="hidden" id="library-page" name="page" value="1" />
            <input type="hidden" id="library-current" name="current" value="" />
          </div>
          <div id="library-results">${library}</div>
        </div>
        <div id="editor" class="px-8 py-8 lg:col-span-8">${editor}</div>
      </div>
      <div id="request-sink" hidden></div>
    </div>`;
}

export function boardSyncScript(columns, generation) {
  return `
    <div id="board-sync" hidden>${boardMarkup(columns, "board")}</div>
    <script>
      (function () {
        var expected = ${JSON.stringify(String(generation))};
        var current = document.getElementById("generation");
        if (current && current.value === expected) {
          var board = document.getElementById("board");
          var sync = document.getElementById("board-sync");
          var empty = document.getElementById("board-empty");
          if (board && sync) {
            board.innerHTML = sync.innerHTML;
            if (window.htmx) window.htmx.process(board);
            if (empty) empty.hidden = board.children.length > 0;
          }
        }
      })();
    </script>`;
}
