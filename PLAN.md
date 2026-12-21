# Ben plan

Read [RULES.md](RULES.md) first. This file is the plan for the notes app. Code follows this document. The product is a private notes app: an account, notes, and a board of columns and cards. A suggestion is not stored until the owner accepts it. Lightning, chat, calendar, voice, and sharing are out of this version.

## Where the work lives

| Path | Job |
| --- | --- |
| `backend/` | Django REST Framework. JSON API at `/api/`. PostgreSQL. Owns accounts, notes, columns, and cards. |
| `frontend/` | Astro pages and HTMX. The browser talks only to Astro. |
| `frontend/src/lib/django.mjs` | The only module that opens a connection to Django. |
| `frontend/src/pages/fragments/` | HTML fragments HTMX swaps in. These routes call `django.mjs`. |
| `frontend/public/htmx.min.js` | Vendored HTMX 4. Not an npm package. |
| `frontend/htmx/` | htmx 4.0.0 guides. Read `htmx-guidance.md` before changing `hx-*` attributes. |
| `.cursor/skills/flabbergasted-design/SKILL.md` | Visual rules. Type, color, spacing, and components follow Flabbergasted. Behavior stays in this plan and `frontend/DESIGN.md`. |
| `backend/DATABASE.md` | Backend contract notes. This plan is the working copy for the connection. |

The browser origin is the Astro dev server. Django is a different origin. Astro forwards the session cookie and the CSRF cookie. The Django origin is the value of `API_ORIGIN`. Source code reads that name and does not contain the value.

## Database

PostgreSQL. Django owns `auth_user` and `django_session`. django-allauth owns the account email tables (`account_emailaddress`, `account_emailconfirmation`). This version signs up with a username and one password, and email verification is off, so those email rows stay empty. The app adds three tables. Primary keys for those tables are UUIDs. Timestamps are `timestamptz` in UTC. Account deletion is not an API in this version. Foreign keys still cascade.

### `note`

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `owner_id` | integer FK to `auth_user.id` | `ON DELETE CASCADE`. Taken from the session, never from the request body. |
| `title` | varchar(255) | Not null, default `''`. Stored as submitted. |
| `body` | text | Not null, default `''`. Whitespace preserved. |
| `version` | bigint | Not null, default `1`, check `version >= 1`. |
| `created_at` | timestamptz | Not null |
| `updated_at` | timestamptz | Not null |

Index: `(owner_id, updated_at DESC, id)`.

### `note_column`

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `note_id` | uuid FK to `note.id` | Not null, `ON DELETE CASCADE` |
| `name` | varchar(100) | Not null. Stored trimmed and nonblank. |
| `position` | integer | Not null, check `position >= 0`. Unique `(note_id, position)`, deferred until commit. |

### `card`

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `column_id` | uuid FK to `note_column.id` | Not null, `ON DELETE CASCADE` |
| `text` | text | Not null. Stored trimmed and nonblank. May repeat. |
| `position` | integer | Not null, check `position >= 0`. Unique `(column_id, position)`, deferred until commit. |

A note with no `note_column` rows has no board. Deleting a note deletes its columns and cards. Deleting a column deletes its cards. A card moved between columns of the same note in one save is not deleted. `title` and `body` change only on create and `PATCH`. The board routes do not write them.

Positions start at zero. The client never sends `position`. Array order is the position.

## API

Paths are under `/api/`. Bodies are JSON. Unknown fields are `400`. `GET /api/auth/session/` is anonymous and sets the `csrftoken` cookie. Every other route requires a session. Note queries are `owner = request.user` before lookup. Another person's note, or a missing note, is `404`.

Accounts are django-allauth. The Astro app still calls only `/api/auth/session/`, `/api/auth/signup/`, `/api/auth/login/`, and `/api/auth/logout/`, and those four responses stay as written below. The documented headless API is mounted at `/_allauth/` and the Astro app does not call it. `HEADLESS_ONLY` is on, so the HTML account pages are not the product UI. Login is by username. `ACCOUNT_SIGNUP_FIELDS` is `username*` and `password1*`. `ACCOUNT_EMAIL_VERIFICATION` is `none`. `ACCOUNT_SESSION_REMEMBER` is true, so a session lasts for Django's `SESSION_COOKIE_AGE`. There is no social provider. The only authentication backend is `allauth.account.auth_backends.AuthenticationBackend`.

Unsafe methods send the session cookie and `X-CSRFToken`. Signup and login do too, because login rotates the token.

Successful account bodies are `{id, username}`. `id` is the integer user id. Passwords are never returned.

| Status | When |
| --- | --- |
| 400 | Invalid body, or no note text to organize |
| 403 | Missing session, or a missing or stale CSRF token |
| 404 | Missing note, or a note owned by someone else |
| 409 | `{"code": 409, "detail": "Note changed"}` |
| 429 | This user exceeded the organize limit |
| 502 | The organizer response is unusable |
| 504 | The organizer timed out |

`409` means keep the local edit and offer a reload. The client does not resend old data with a newer version on its own.

### `GET /api/auth/session/`

Returns `{id, username}` or JSON `null`. Sets `csrftoken`.

### `POST /api/auth/signup/`

Request `{username, password}`. Invalid input or a taken username is `400` with field errors, and a taken username includes the key `username`. Signing up again while that same session is still logged in is that `400`, not a conflict. More signups than allauth's signup rate from one address is `429` with `{code: 429, detail: "Too many requests. Please try again later."}`. Success creates the user, starts the session, and returns `201` with `{id, username}`.

### `POST /api/auth/login/`

Request `{username, password}`. Every failure, including a wrong password and allauth's login rate limit, is `400` with `{code: 400, detail: "Invalid username or password"}`. Success returns `200` with `{id, username}` and a new session.

### `POST /api/auth/logout/`

Ends the session, including allauth's login-stage keys. Returns `204`.

### `GET /api/notes/?q=&page=1`

Twenty summaries, newest `updated_at` first, then `id` ascending. A nonblank `q` matches `title` or `body`, case-insensitive. Excerpt is the first 140 characters of `body`.

```json
{
  "count": 1,
  "next": null,
  "previous": null,
  "results": [
    {"id": "n1", "title": "Errands", "updated_at": "2026-12-17T17:00:00Z", "excerpt": "Buy oats; call Sam"}
  ]
}
```

### `POST /api/notes/`

Request `{title, body}`. Omitted fields become `""`. Owner is the session. `version` starts at `1`. Returns `201` and the full note with `columns: []`.

### `GET /api/notes/{id}/`

Full note. Columns and cards are ordered by `position`.

```json
{
  "id": "n1",
  "title": "Errands",
  "body": "Buy oats; call Sam",
  "version": 2,
  "created_at": "2026-12-17T17:00:00Z",
  "updated_at": "2026-12-17T17:05:00Z",
  "columns": [
    {"id": "c1", "name": "Shopping", "position": 0, "cards": [{"id": "k1", "text": "Buy oats", "position": 0}]}
  ]
}
```

### `PATCH /api/notes/{id}/`

Request `{version, title?, body?}`. `version` is required. Only supplied text fields change. The board is untouched. The row is locked. A mismatched version is `409`. Version increments. Returns the full note.

### `DELETE /api/notes/{id}/`

Deletes the owned note, its columns, and its cards. Returns `204`.

### `POST /api/notes/{id}/organize/`

Request `{version}`. No database write. Blank body is `400` with detail `Add some text first`. Success:

```json
{
  "version": 1,
  "columns": [
    {"name": "Shopping", "cards": [{"text": "Buy oats"}]},
    {"name": "Calls", "cards": [{"text": "Call Sam"}]}
  ]
}
```

When the saved board already has columns, the proposal keeps those ids and appends id-less cards. The returned `version` is the copied version, not a new one.

### `PUT /api/notes/{id}/board/`

Request `{version, columns}`. `columns` is required. Array order assigns positions. An existing column or card includes its id. A new one omits it. `columns: []` removes the board and leaves the text. The locked transaction checks `version`, replaces the board all or nothing, increments `version`, and returns the full note.

## Browser state

The page keeps three values. None of them is a client-side store.

| Value | Where it lives |
| --- | --- |
| Last saved note | Hidden fields `note-id`, `saved-version`, `saved-title`, `saved-body`, `saved-board` |
| Unsaved edit | The title input, the body textarea, and the board inputs inside `#editor-form` |
| Preview | `#preview-form`, outside the editor form, absent until a suggestion arrives |

`generation` is a hidden counter. Input in the editor form increments it. A board control increments it on click. Preview edits do not increment it. Organize echoes the submitted generation. The swapped suggestion removes itself when the live counter no longer matches, so a late response cannot land on newer typing.

Discard removes `#preview-slot` in the browser. It does not call Astro or Django.

## Fragment routes

HTMX requests these Astro routes. They return HTML. They forward `Cookie` and, on unsafe methods, `X-CSRFToken`. They copy `Set-Cookie` from Django onto the Astro response.

| Fragment | Method | Django calls |
| --- | --- | --- |
| `/fragments/session` | GET | `GET /api/auth/session/`, then `GET /api/notes/` when a user is present |
| `/fragments/gate?mode=login` | GET | none |
| `/fragments/signup` | POST | `POST /api/auth/signup/`, then `GET /api/notes/` |
| `/fragments/login` | POST | `POST /api/auth/login/`, then `GET /api/notes/` |
| `/fragments/logout` | POST | `POST /api/auth/logout/` |
| `/fragments/notes` | GET | `GET /api/notes/?q=&page=` |
| `/fragments/editor/new` | GET | none |
| `/fragments/editor/{id}` | GET | `GET /api/notes/{id}/` and `GET /api/notes/` |
| `/fragments/editor/{id}` | DELETE | `DELETE /api/notes/{id}/` and `GET /api/notes/` |
| `/fragments/save` | POST | `POST /api/notes/`, `PATCH /api/notes/{id}/`, `PUT /api/notes/{id}/board/` as planned below, then list |
| `/fragments/board` | POST | none. Reorders the submitted columns and returns the board markup. |
| `/fragments/organize` | POST | the save sequence, then `POST /api/notes/{id}/organize/` |
| `/fragments/accept` | POST | `PUT /api/notes/{id}/board/` with the preview columns |

A Django `403` retargets the swap to `#app` and renders the gate.

Save, organize, and accept do not replace the title and body inputs. They update the hidden saved fields out of band. The visible board is replaced from the server only when `generation` still matches. Opening a note, starting a new note, deleting, accepting, and choosing the saved copy replace `#editor`.

## Pseudocode

### Accounts

```text
POST /api/auth/signup/:
    require the CSRF token
    reject unknown fields
    if the signup rate limit is spent: return 429 {code, detail}
    form = allauth SignupForm {username, password1: password}
    if invalid: return 400 field errors (password1 and password2 under "password")
    user = form.save(request)
    complete_signup(request, user)
    ignore the redirect complete_signup returns
    return 201 {id, username}

POST /api/auth/login/:
    require the CSRF token
    reject unknown fields
    if the login rate limit is spent, or LoginForm is invalid:
        return 400 {code: 400, detail: "Invalid username or password"}
    form.login(request)
    ignore the redirect
    return 200 {id, username}

POST /api/auth/logout/:
    allauth logout(request), which clears login stages and the Django session
    return 204
```

### Session

```text
on GET /fragments/session:
    result = GET /api/auth/session/
    forward Set-Cookie
    if the call failed: render the gate with the error
    if result is null: render the gate
    else: GET /api/notes/ and render the workspace
```

### Sign up, log in, log out

```text
on POST /fragments/signup or /fragments/login:
    POST the matching auth route with {username, password}
    forward Set-Cookie, including a rotated CSRF cookie
    on 400: render the same gate with the field error or detail
    on success: GET /api/notes/ using the new cookie jar
    render the workspace

on POST /fragments/logout:
    POST /api/auth/logout/
    render the gate

on the gate switch:
    GET /fragments/gate?mode=login or signup
    render the other form
    send no Django request
```

### Library

```text
on search:
    page = 1
    q = trimmed search
    GET /api/notes/?q=&page=
    replace #library-results

on Newer or Older:
    move page when previous or next is set
    GET /api/notes/ with the same q
    replace #library-results

each summary button:
    GET /fragments/editor/{id}
    replace #editor
    refresh the list so the open note keeps the dot
```

### Open, new, delete

```text
on GET /fragments/editor/new:
    replace #editor with an empty form
    saved = null
    columns = []
    preview = null

on GET /fragments/editor/{id}:
    GET /api/notes/{id}/
    saved = that note
    columns = a copy of its columns and cards, ids kept, positions omitted
    preview = null
    generation starts at 0

on delete when there is no note id:
    replace #editor with the empty state
    send no Django request

on DELETE /fragments/editor/{id}:
    confirm in the browser first
    DELETE /api/notes/{id}/
    on failure: keep the editor and show detail
    on success: empty the editor and refresh the list
```

### Board controls

```text
on Earlier, Later, Up, Down, Add card, Remove, Remove column, or Add column:
    read the columns from the submitted form
    apply that one move in memory
    return the board markup
    send no Django request
    a saved-board control increments generation
    a preview control does not
```

New columns and cards exist only in the form until Save or Accept.

### Save

```text
on POST /fragments/save:
    if there is no note id:
        POST /api/notes/ {title, body}
        stop on failure
        current = that note
    else if title or body differs from the hidden saved text:
        PATCH /api/notes/{id}/ {version, changed fields only}
        on 409: stop, keep the form, GET the note, show Use the saved note
        on other failure: stop and show detail
        current = the patched note
    else:
        current = the hidden saved note
    if the board inputs differ from current.columns:
        PUT /api/notes/{id}/board/ {version: current.version, columns}
        send columns in screen order, without position
        existing items keep id; new items omit id
        on 409: stop, keep the local board, show Use the saved note
        on other failure: stop and show detail
        current = the returned note
    update the hidden saved fields from current
    if generation still matches: replace the visible board from current
    if generation changed: leave the visible title, body, and board
    refresh the list
    show Saved, or Nothing new to save when no call wrote
```

### Organize, discard, accept

```text
on POST /fragments/organize:
    run Save
    stop if Save failed
    remember the submitted generation
    POST /api/notes/{id}/organize/ {version: current.version}
    on failure: keep the form, show detail, store nothing
    on success: put the suggestion in #preview-slot
    if the live generation differs from the submitted one: remove that suggestion
    the suggestion form is not the editor form

on Discard:
    remove #preview-slot
    send no request

on POST /fragments/accept:
    hx-disable ignores a second click while the request runs
    PUT /api/notes/{id}/board/ {version: preview version, columns: preview columns}
    on success, and the open note id is still this note:
        replace the editor from the response
        clear the preview
        refresh the list
    on 409: keep the preview, keep the local edit, show Use the saved note
    on other failure: keep the preview and show detail
    ignore a success whose note id is no longer the open note
```

### Use the saved note

```text
on Use the saved note:
    GET /api/notes/{id}/
    replace the editor with that copy
    drop the preview and the local edit
```

## Check

- `node --test frontend/src/lib/logic.test.mjs` passes. Verified: 7 passed.
- With Django running and `API_ORIGIN` set, the fragment routes sign up, create a note, save a board, organize, accept, and delete. Verified over HTTP against the Astro dev server: session cookie, signup, create, column edit, organize (`Buy oats; call Sam` previews Shopping and Calls), accept, stale save, stale accept, blank organize, delete, login, and logout. Clicks in a browser were not run.
- The frontend `package.json` depends on Astro, Tailwind CSS 4, `@tailwindcss/vite`, and `@tailwindcss/forms`.
- No source file contains a literal value for `API_ORIGIN`, the database password, or the Django secret.
