# Ben development rules

These rules apply to every change in this project. Read them before planning or editing.

The project is `Ben/`. The frontend is `frontend/`. The backend is `backend/`.

## Stack

- Build this as a full-stack app. The frontend is Astro. The backend is Django.
- Connect them with the HTTP API. The browser does not call Django directly.
- Keep the frontend on Astro and HTMX. HTMX is the vendored file `frontend/public/htmx.min.js`.
- Before writing or changing `hx-*` attributes, read `frontend/htmx/htmx-guidance.md`. Use `frontend/htmx/htmx-debugging.md` when a request or swap misbehaves. Extension work reads `frontend/htmx/htmx-extension-authoring.md`. These are the htmx 4.0.0 guides.
- The visual language is Flabbergasted. Before creating or changing any UI, read `.cursor/skills/flabbergasted-design/SKILL.md`. Product behavior stays in `frontend/DESIGN.md`. The skill wins on type, color, spacing, and components.
- Add another UI framework, including Svelte or Alpine.js, only when Astro and HTMX cannot do the job. A few lines of plain script are preferable to a framework.
- Install as few dependencies as possible. Extra packages are extra security surface.

## Plan before code

- Write the plan before writing or changing application code.
- The plan covers the database structure, every API connection, and the pseudocode for each flow.
- The current plan is [PLAN.md](PLAN.md). Update that plan first when the design changes, then change the code to match it.

## Environment

- Read configuration from environment variables.
- Do not write the value of an environment variable in source code, tests, or committed examples.
- Name the variable at the point of use. The value lives in the environment, which is gitignored.

## Dependencies

- Do not add an npm package when the behavior is a short piece of code.
- The `is-odd` package is the example: a one-line check does not deserve a dependency.
- Astro stays because it is the frontend runtime. HTMX stays as a vendored file, not as a package.
- Tailwind CSS 4 stays because Flabbergasted is built on it. The allowed styling packages are `tailwindcss`, `@tailwindcss/vite`, and `@tailwindcss/forms`. Do not add the rest of the theme's marketing stack: Lenis, Keen Slider, MDX, RSS, sitemap, or the SEO package.
- Do not add another component framework or a client data library.

## Structure

- Use Interpretable Context Methodology. Folder structure is the map.
- Every working folder has a `CONTEXT.md` that states its job, what it reads, what it writes, and how it is checked.
- `AGENTS.md` at the Ben root only routes. It does not hold the rules or the plan.
- One fact has one home. Link to it. Do not copy it into a second file.

## Docs

- When Django or Django REST Framework behavior is unclear, read [the requests guide](https://www.django-rest-framework.org/api-guide/requests/) and follow it before writing the code.
- When Astro behavior is unclear, read [the getting started guide](https://docs.astro.build/en/getting-started/) and follow it before writing the code.
- If a step is still unclear, go back to those docs. Look the behavior up. Do not invent request handling, authentication, permissions, or framework APIs. Guessed framework code is how insecure code gets in.
