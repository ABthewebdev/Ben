# Notes frontend

Read this before creating or changing the notes UI. It is the design architecture for this app. The API contract is `backend/DATABASE.md`. The visual language is Alfred: tokens, type, `Text`, `Button`, `field`, and `Wrapper`. Lightning, chat, calendar, voice, and sharing are out of this version.

The browser keeps three values: the last saved note, unsaved local edits, and an optional preview. Pages stay thin. Sections live in `src/components/app/`. The client script is the only place that talks to `/api/`.

## Shell

```text
AppLayout:
    load Switzer and IBM Plex Serif
    load colors.css tokens through global.css
    no marketing navigation, footer, or smooth-scroll library

index:
    Gate
    Workspace
    start the client

Gate (signed out):
    serif heading, two lines, second line muted
    one grey card
    username and password, labels above the fields, no placeholders
    one button: Sign up or Log in
    a text control switches the mode
    field errors stay in the card

Workspace (signed in):
    hairline header: wordmark, username, Log out
    12 columns, 4px gap
    library sticky on the left (4)
    editor on the right (8)
```

## Library, editor, board, preview

```text
Library:
    search form with one button
    New note in its own block
    hairline list, dot on the open note
    20 notes per page, newest update first
    Newer and Older follow previous and next

Editor:
    title and body fields
    Save is the only button in that block
    Organize sits under a sentence that says the note is sent to the configured AI provider
    Delete is a text control and asks before DELETE
    an empty editor explains that nothing is open

Board:
    grey cards, 4px gap, square corners
    column name, then cards split by hairline
    Earlier, Later, Up, and Down change array order
    Add column is the button for that block
    new columns and cards are local until Save

Preview:
    hidden until a suggestion arrives
    same card editor, stored nowhere
    Accept is the button
    Discard drops the preview and sends nothing
    repeated Accept clicks are ignored while the request runs
```

## Client

```text
on open:
    show a short checking line
    user = GET auth/session/
    if user is null: show the gate
    else: hide the gate, GET notes/, show the library

on Sign up or Log in:
    POST auth/signup/ or auth/login/ with the CSRF token
    on 400: show the field error or detail
    on success: store {id, username} and open the library

on Log out:
    POST auth/logout/
    clear the note, the board, and the preview
    show the gate

on New note:
    saved = null
    columns = []
    preview = null
    show an empty title and body

on open a summary:
    GET notes/{id}/
    saved = that note
    columns = a copy of its columns and cards, ids kept, positions omitted
    clear the preview

on input in the note or the saved board:
    bump generation so a late suggestion cannot land on newer typing

on Save:
    if there is no saved note: POST {title, body}
    else if title or body changed: PATCH {version, changed fields}
    if the board differs from the saved columns: PUT {version, columns}
    send columns in screen order, without position
    existing items keep id; new items omit id
    replace saved only from a successful response
    if the user edited during a board save, keep the newer local columns
    on 409: stop, keep the local edit, fetch the saved note, and offer Use the saved note
    on other failure: keep the local edit and show detail

on Organize:
    run Save and stop if it fails
    remember the note id, the saved version, and the generation
    POST organize with that version
    ignore the response if the note, the generation, or the version changed
    preview = {version, columns}
    show it beside the saved text

on Discard:
    preview = null
    send no request

on Accept:
    if a request is already running: ignore the click
    PUT the preview note id, preview version, and edited columns
    on success: saved = response, columns = that board, preview = null
    on 409: keep the preview, keep the local edit, and offer a reload
    on other failure: keep the preview and show detail
    ignore a success that returns after another note was opened

on Use the saved note:
    replace the open note with the fetched copy
    drop the preview and the local edit

on Delete:
    confirm
    DELETE notes/{id}/
    close the editor and refresh the list

every unsafe request:
    credentials same-origin
    header X-CSRFToken from the csrftoken cookie
```
