---
name: flabbergasted-design
description: Flabbergasted's design system - typography, color, spacing, and component rules. Use whenever creating or modifying UI in this theme (new pages, sections, components) so the result matches Flabbergasted's visual language.
---

# Flabbergasted design system

Flabbergasted is a dark, terminal-flavored SaaS marketing theme: a near-black
canvas, one hairline-bordered central column, pinstripe textures, plus-sign
corner markers, and loud mesh-gradient color pops. When you build new UI here,
it should be indistinguishable from the existing pages.

This project is the notes app in `Ben/`, not the Flabbergasted marketing site.
Keep the notes behavior in `frontend/DESIGN.md` and `PLAN.md`: accounts, notes,
boards, and a suggestion that is not stored until it is accepted. Keep Astro
and HTMX. The browser does not call Django. Fragment HTML in
`frontend/src/lib/render.mjs` uses the same class recipes as `Text`, `Button`,
and the sign-in fields, because those responses are strings rather than Astro
components. Do not add a marketing nav, footer, Lenis, or Keen Slider. Do not
invent a second palette.

## Design personality

- Dark-only and technical: the whole site sits on `bg-background` inside a
  `max-w-7xl` column framed by `border-x border-secondary` hairlines - a
  blueprint/terminal look.
- Precise decoration: 1px pinstripe backgrounds (`StripesBG`) and tiny `Cross`
  plus-markers at section corners, never blobs or soft glows.
- Color arrives as noisy mesh gradients (`bg-mesh*`) and an electric violet
  accent - small doses on a monochrome base.
- Pill-shaped buttons against square everything else.

## Typography

Fonts are **InterDisplay** (`font-display`, headings), **Inter /
InterVariable** (`font-sans`, body - set on `:root` with `"liga" 1, "calt" 1`
font-feature-settings), and **Geist Mono** (`font-mono`, micro-labels and
code-ish UI). All three are declared in `src/styles/global.css` `@theme` and
loaded in `fundations/head/Fonts.astro`. Never introduce another font.

Always use the `Text` component (`@/components/fundations/elements/Text.astro`)
instead of raw tags with ad-hoc sizes. Variants run `display6XL`-`displayXS`
and `textXL`-`textXS`. The working set:

- Page hero title: `tag="h1" variant="displayLG"` on the landing, `displayMD` on inner pages, + `tracking-tight text-foreground font-display`.
- Section heading: `tag="h2" variant="displayMD"` + `text-foreground font-display`
  (this is the standard - 30 of the 41 display-variant uses are `displayMD`).
  The giant `display2XL`-`6XL` variants are reserved for the 404/system pages.
- Card / row title: `tag="h3" variant="textBase"` + `text-foreground` (not a display variant).
- Supporting paragraph under a heading: `variant="textBase"` + `mt-4 text-muted-foreground`; card body: `variant="textSM"` or `textXS`
  + `mt-2 text-muted-foreground`.
- Micro-labels ("This plan includes"): `variant="textXS"` + `font-mono uppercase`.

Weight stays at `font-medium` or below (74 `font-medium` vs a single
`font-semibold` in the whole repo). No `font-bold` anywhere. Wrap heading
blocks in `text-balance` and constrain them (`max-w-2xl mx-auto text-center`
for centered sections, `max-w-md`/`max-w-2xl` left-aligned otherwise).

## Color system

Seven semantic tokens live in `src/styles/colors.css` (imported by
`global.css`). Use nothing else: no default Tailwind palettes, no hex values
in markup.

| Token | Use |
| --- | --- |
| `background` | Page ground (set on `<body>`) |
| `foreground` | Headings, strong text, the `default` button |
| `muted-foreground` | Body copy, labels, placeholders |
| `muted` | Raised surfaces: cards, tiles, inputs, panels |
| `secondary` | Hairlines, rings, divides, the `muted` button, base stripes |
| `accent` | Electric violet: `accent` button, focus rings, accent stripes |
| `accent-light` | Lighter violet: link hovers, prose markers |

- All structural borders are `border-secondary` hairlines (`border-t` between
  sections, `border-x` on the page column, `border-b` on list rows).
- Big color moments come from the mesh gradient utilities in
  `src/styles/gradients.css`: `bg-meshLightBlue`, `bg-meshRainbow`,
  `bg-meshPurple`, `bg-meshYellow`, `bg-meshMagenta`, `bg-meshGreen`. Noisy
  panels used as feature-card art (`aspect-12/8` blocks), pricing-card strips
  and the `alternative` button. Vary the mesh between neighbours.
- Pinstripes (`bg-{base|accent|light}-{vertical|horizontal}-stripes`) are
  applied via the `StripesBG` component, not raw classes.
- The theme is dark-only. Never add `dark:` classes.

## Layout and spacing

- `BaseLayout` owns the frame: `<body>` is `py-16 bg-background lg:py-25`, and
  everything renders inside one `max-w-7xl mx-auto border-b xl:border-x
  border-secondary` column. The nav is `fixed` at the top with `bg-background`.
- Every section is `<section>` wrapping `Wrapper`
  (`@/components/fundations/containers/Wrapper.astro`):
  `variant="standard"` (full width, `px-8 2xl:px-12`, no max-w - the layout
  column constrains it) for page sections; `variant="paddinglessDesktop"`
  (`max-w-7xl px-4 xl:px-0`) for nav and split CTAs; `variant="prose"` for
  markdown bodies (dark prose: white headings, accent links, `///` list markers).
- Standard section anatomy: Wrapper gets `class="relative pt-32 pb-8 border-t
  border-secondary"` (hero: `pt-32 pb-12`, no border-t), then two
  `Cross` markers pinned at the top corners
  (`-top-2.5 -right-2.5` / `-top-2.5 -left-2.5`), then an absolutely
  positioned `StripesBG` strip anchored to the bottom
  (`absolute inset-0 mt-auto -mx-px border-t border-secondary h-24`/`h-1/5`),
  then the `relative` content.
- Rhythm: heading → supporting paragraph is `mt-4`; heading block → section
  content is `mt-12`; CTA row after copy is `mt-8` with `gap-2`; inside cards
  `mt-2`.
- Feature grids are hairline grids: `grid grid-cols-1 md:grid-cols-2
  lg:grid-cols-4 gap-px` where each cell is a `bg-muted` card - the
  `gap-px` lets the `background` show through as 1px rules. Looser
  stacks/galleries use `gap-4`.
- Images and mesh panels run square and full-bleed in their cell
  (`aspect-12/8`, `w-full`), no rounding, no shadow.

## Components

Reuse these before writing anything new:

- **Button** (`fundations/elements/Button.astro`): variants `default` (`foreground`
  bg, `background` text), `accent` (`accent`, `foreground` text), `muted`
  (`secondary` - the workhorse, most-used variant on dark surfaces),
  `alternative` (mesh gradient `bg-meshLightBlue` → `hover:bg-meshYellow`,
  black text - reserved for the highest-value CTA, e.g. hero "Get started"
  and the featured pricing tier), `none`. Sizes `xxs`-`xl` (fixed heights
  `h-7.5`-`h-14`); marketing sections mostly use `size="xs"`/`"sm"`.
  `isLink` + `href` renders an anchor; `iconOnly` renders a square (`size-*`);
  optional `gap` prop (`xs`-`lg`) spaces slotted icons. Buttons are
  **pill-shaped** (`rounded-full` is baked in) with a slow
  `duration-500` color transition - don't fight either.
  **Width is a per-use decision** (the component is a block-level `flex` and
  stretches to its container): standalone CTAs get `w-fit`; form submits and
  pricing-card CTAs get `w-full`; the responsive middle ground is
  `w-full md:w-fit`; buttons in a `flex` row need no width class.
- **Text**: the only sanctioned type scale (see Typography).
- **Wrapper**: the only page-width container. Don't hand-roll
  `max-w-* mx-auto` wrappers inside sections.
- **Cross** (`assets/Cross.astro`): the `size-5` hairline plus-marker
  (hidden below `lg`). Place a pair at a section's top corners at the exact
  offsets used elsewhere so they sit on the column borders.
- **StripesBG** (`assets/StripesBG.astro`): pinstripe texture panel;
  `variant` `base`/`accent`/`light`, `direction`
  `vertical`/`horizontal`. Always absolutely positioned and
  `pointer-events-none`; can be clipped with `.clip-rect-inset`.
- **Form inputs** share one recipe (see `components/forms/*.astro`,
  `Subscribe`): `bg-muted ring-1 ring-secondary rounded-md h-9 px-4
  text-xs text-muted-foreground placeholder-muted-foreground shadow-sm
  focus:ring-accent focus:ring-2`. Copy it verbatim.
- Icons live in `fundations/icons/` as individual Astro components with a
  `size` prop; add new ones there in the same stroke style rather than
  importing icon packs.

## Corners, borders, shadows

- Default is **square**. The entire repo has ~21 `rounded-*` usages:
  `rounded-md` (11) on form inputs, `rounded-full` on buttons/pill toggles,
  one `rounded-lg` on the hero terminal panel, `rounded-xl` only in prose
  code blocks. Never round cards, images, mesh panels, or section containers.
- Separation is done with 1px lines - `border-secondary` borders and `gap-px`
  grids - not with shadows or background contrast jumps.
- Shadows are near-absent: `shadow-sm` on form inputs and the custom
  `shadow-dimensional` token (layered inset ring + drop, defined in `@theme`)
  on the hero terminal. Don't add `shadow-md`/`lg`/`xl` to anything.
- Focus states use `ring`/`focus:outline` in `accent` or the
  variant's own hover color.

## Voice and copy

Copy is sarcastic, self-aware dev humor: "Because you're too smart for slow,
Fake-Sounding AI", "Type something... or don't. I'm not your boss.", "For
teams too big to fail. Or explain." Headlines are blunt statements; body copy
is short, punchy, and jokes at the product's own expense. Sentence case
everywhere - no Title Case, no exclamation marks, no emoji.

## Do / Don't

Do:

- Copy an existing section's structure (Wrapper padding, Cross pair,
  StripesBG strip) before inventing a new layout.
- Keep new surfaces on `background` / `muted` / `secondary` with
  `border-secondary` hairlines.
- Use mesh gradients for color moments and vary the mesh between neighbors.
- Use `text-balance` on heading blocks and `max-w-2xl`/`max-w-md` to keep
  line lengths short.

Don't:

- Don't round cards, panels, or images; don't un-round buttons.
- Don't introduce new fonts, colors outside `@theme`, CSS gradients other
  than the existing mesh/stripe utilities, or new shadows.
- Don't exceed `font-medium`, and don't use `dark:` variants - the theme is
  dark-only.
- Don't use default Tailwind `slate`/`gray`/`zinc`/`violet` classes - use the
  seven semantic tokens.
- Don't use arbitrary values (`[...]`), `mb-*`, `text-right` or `@apply`, and
  keep margins and padding to one value (no `mt-12 lg:mt-16` steps).
- Don't write sections inline in `src/pages/`: every page composes section
  components from `src/components/<page>/`.
- Don't inline a heading with raw size classes when `Text` has a variant, and
  don't forget `font-display` on display headings.

## Quality check before finishing

1. Fonts, colors, and spacing all come from existing tokens and match a
   sibling section.
2. New section reads correctly at `sm`, `md`, and `lg` breakpoints (Cross
   markers hide below `lg`; hairline grids collapse to one column).
3. Headings use `Text` variants with `font-display text-foreground`; buttons use
   `Button` variants with a deliberate width decision.
4. No new dependencies, no unused imports, minimal diff.
