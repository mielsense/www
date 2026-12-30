# miel.design

Personal site for [@mielsense](https://github.com/mielsense). SvelteKit on Vercel, Tailwind v4, plain WebGL for him, every page prerendered.

```sh
pnpm install
pnpm dev       # http://localhost:5173
pnpm check
pnpm build     # Vercel output in .vercel/output
pnpm sync      # refresh src/lib/data/github.json from the GitHub API
```

## Pages

- `/` is the intro, the tools, and him in a design file: outlines everywhere, finished inside the selection boxes. The boxes can be dragged, resized, and deleted with the bin in their corner or the Delete key, and dragging where there is none draws a new one. The list in the corner (`Play.svelte`) opens when you point at it, shows each of these on him, and ticks off what you have done. His soles are links: Work goes to the projects, Hello copies my email.
- `/projects` is one big canvas with an index, on the checkerboard of the home page. Drag, scroll or pinch to move around. He sits in the corner and is the way back home.
- `/projects/<id>` is the same canvas, seen from closer, with his tee in that project's colour. In the corner he is a drawing, and pointing at him finishes him. Arrow keys go through the projects, Esc goes back. Phones get the index and the screens in one column.
- The home page opens on his outlines being drawn in the middle, then he moves aside and the page comes in. Not when you go back to it, and not when it takes over 3 s to load him. A press or a scroll hurries it.
- A missing page has him asleep, still a drawing, in an empty selection.
- Each page also exists in French under `/fr`. `/rss.xml` is the feed of recent commits.

## Him

One canvas, mounted once in the root layout (`src/lib/components/Him.svelte`), so he can jump from one page to the next. A page tells him where to be with `stage.show(...)` in `afterNavigate` (`src/lib/him/stage.svelte.ts`): on the checkerboard of the home page or sitting small in a corner.

- `him.ts` decides what he does: arriving, hopping, looking, waving, reacting to the pointer.
- `puppet.ts` and `shaders.ts` draw him. Each pose is a render with a depth map and a normal map, bent as relief. His head turns through five renders. `turn.bin` holds the maps that carry one render into the next and keep his jaw the same size on the way.
- `poses.ts` holds every position measured on the renders. If a render changes, measure again.
- `boxes.ts` moves the selection boxes and tells the shader where he is finished. `*-o.webp` hold his outlines as distances, `*-q.webp` the order they are drawn in.
- `eggs.ts` listens for the easter eggs that start from the keyboard. What they do is in `him.ts`, what they say in `src/lib/copy.ts`.
- `backdrop.ts` is his shadow and the squares that light up, `watch.ts` his watch, which shows the time in Paris.
- `gl.ts` is all the WebGL he needs, instead of a 3D library. `assets.ts` loads his pictures: first the few that make the drawing, then the ones that finish him, then the other poses.
- `device.ts` guesses what a small machine can take. After that `him.ts` watches its own frames: it draws fewer pixels when they come late, and half as many frames while he only breathes.
- `tune.ts` has the numbers worth playing with.
- Without WebGL or JavaScript, `src/lib/assets/him.webp` stands in for him. With reduced motion he holds still.

## The rest

- `src/lib/copy.ts` has every string in both languages, except the intro, which has links and hovers inside its sentences and lives in `components/Intro.svelte`.
- `src/lib/data/projects.ts` has the projects: colours, screens, and where each one is on the canvas. `src/lib/camera.ts` is what moves over it.
- `src/lib/sound.svelte.ts` has the sounds, made with ruido: one instrument, a tapped piece of plastic, on one five-note scale. Every link and button makes the `press` sound by itself, and `data-sound` picks another. The choice to mute is remembered.
- Colours, easings and durations are at the top of `src/app.css`. So is the grain on the page, the checkerboard and the canvas (`--grain`, a tile in `src/lib/assets`). The page is `#f5f6f2` by day and `#10120f` by night.
- The font is Suisse Intl Trial where it is installed, and Manrope (OFL, `static/fonts`) for everyone else. The trial can't be shipped: its licence is for testing only.
- `scripts/sync-github.mjs` refreshes the commits for the feed, daily, from `.github/workflows/sync-github.yml`.

## Shipping

- The site URL is set once in `src/lib/data/site.ts`.
- `static/og.png` is the share card, 1200 × 630, exported from the Paper file. Bump its version in the layout when it changes.
- Pushes deploy through the Vercel Git integration.
