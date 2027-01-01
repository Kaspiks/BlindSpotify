# BlindJam design system

## The idea: a blind, a light behind it, and a room full of characters

BlindJam plays a song and hides what it is. The interface is that hiding place: a **window blind** with a strong light behind it.
A song has five parts (drums, bass, guitar, melody, vocals), and the blind has **five slats**, one colour each.
Slats shut means nobody knows yet. Slats open means the answer, and the light comes in.
In front of the blind stand the players, as **Jammers**: toy-like creatures wearing blindfolds, because they cannot see the answer either.

It should look and feel like a video game that is running, not like a website about one. Three layers, back to front:

1. **The stage**: the lit blind. Depth, light, movement with the sound.
2. **The characters**: every player, always with their name.
3. **The HUD**: leaning outlined panels, big numbers, keys you want to press.

| Object | What it is here |
|---|---|
| Logo | Five slats in the text colour, one tipped open in red |
| App icon | A blindfolded Jammer on bass yellow |
| Guessing on the TV | Five glossy slats, one per part of the song, moving with the sound; light leaks between them. A removed part goes dark |
| Steal | The stage turns red and the title slams in |
| Reveal | Half a beat of dark, then the slats blast open and the cover and title are in the light |
| Loading | Slats closing and opening in turn |
| Progress and time | Segments filling, never a thin rounded bar |
| Playlist without a cover | A blind drawn from the playlist's own id: same id, same slat heights and colours |
| Final result | A podium with the players' Jammers, the winner crowned |

### How loud each place is

| Place | Stage | Characters | HUD |
|---|---|---|---|
| TV | Full | Large | Full |
| Phone in a game, live room | Flat colour ground, simple light at most | One to eight | Panels, chips and keys |
| Home, joining, solo game | One lit blind | A few | Titles and keys |
| Playlists, accounts, admin, forms | None | None, or one in an empty state | Only the keys (`.btn`) |

### Night and day

The blind also decides the light. This is a rule, not a theme switch.

- **Night** (`.night`): the answer is hidden. Guessing, listening, waiting, joining a room.
- **Day** (`.day`): nothing is hidden. Home, playlists, history, accounts, admin, and **the reveal and the final result**.
- **Colour ground** (`.on-drums`, `.on-bass`, `.on-guitar`, `.on-melody`, `.on-vocals`): the whole phone or a large area is one slat colour, so a state reads from across a room. Your turn = bass yellow. Steal = drums red. Correct = guitar green. Lobby / in the room = melody blue. Celebration = vocals pink.

Going from night to day on a reveal is the one big moment in the product. Nothing else may be as loud.

## What it must never look like

No purple neon, synthwave or stock e-sports look. No glass or `backdrop-filter`. No vinyl, cassettes, arcade or sheet-music decoration.
A gradient or a glow is allowed only when it is **light coming from the blind** or a hot HUD state (last seconds, a steal). Never as the background of a panel, a card or a page.
No soft drop shadows: depth is a hard edge in ink. No pills, no card grids of icon + heading + text, no small uppercase label above a heading,
no numbered 01/02 sections, no coloured stripe down the side of a card, no monospace for flavour, no emoji or typed symbols (✕ ← ♪ ·) as icons.
Do not box things that can sit directly on the ground: prefer full-width rows, bands and rules made of space.

## Tokens

Defined in `app/assets/tailwind/tokens.css`. Use the names, never a raw hex value or a Tailwind stock colour (no `slate-*`, `purple-*`…).

| Token (utility suffix) | Value | Use |
|---|---|---|
| `ink` | `#0E2226` | Night ground, text on day and on every slat colour |
| `ink-raised` | `#183238` | Raised areas at night |
| `ink-line` | `#37545A` | Lines at night |
| `daylight` | `#EDF2EE` | Day ground |
| `daylight-raised` | `#FFFFFF` | Raised areas by day |
| `daylight-line` | `#C3CFC9` | Lines by day |
| `drums` | `#FF6242` | Slat 1. Main action, steal |
| `vocals` | `#FF9BCB` | Slat 2. Celebration |
| `bass` | `#FFC52E` | Slat 3. Your turn, busy |
| `melody` | `#6FC3FF` | Slat 4. Room, information |
| `guitar` | `#35C98A` | Slat 5. Correct, ready |

**Slat order, top to bottom, is always drums, vocals, bass, melody, guitar** (`DesignHelper::SLATS`, `SLATS` in `live_room/ui`). In the order of the rainbow the blind reads as a flag, so never sort it that way. Drawn covers mix the order per playlist.
Text on a slat colour is always `ink`.
Players do **not** get a slat colour while a song plays, because colours mean parts of the song there.

Mode-aware names, which change with `.night` / `.day` / `.on-*`. **Use these by default:**
`ground`, `raised`, `line`, `fg`, `fg-soft`, `action`, `action-hover`, `on-action`, `bad`, `good`, and `--edge` (the outline of keys and panels: ink, or a light line at night where ink would vanish) → `bg-ground`, `bg-raised`, `border-line`, `text-fg`, `text-fg-soft`, `bg-action`, `text-on-action`, `text-bad`, `text-good`.
On a colour ground, `action` becomes ink. Every text pair has a contrast of at least 4.5 on its ground and on `raised`.

- **Type:** `font-display` (Anybody, variable width; wide and very heavy for titles, codes, scores, names on the TV) and `font-sans` (body and controls). Sentence case. Display tracking never tighter than −0.03em. Digits that change use `tabular-nums`.
  Both are self-hosted in `app/assets/fonts` (Open Font License) and cover Latvian. The body face is Familjen Grotesk, 400 to 700.
  Classes: `.title-xl`, `.title-lg`, `.title-md`, `.title-sm`, `.body`, `.small`.
- **Corners:** 6 to 8px on keys (they are objects), 2px on fields and tags, 0 on slats, bands and pictures. Only characters are round.
- **Space:** multiples of 4px; 8/12/16 inside a group, 32/48/72 between groups.
- **Targets:** at least 48px high on phones, 44px elsewhere.
- **Focus:** 3px solid `fg` outline, 3px offset, always visible.

## Shared classes (`components.css`)

`.page` (centred width + side padding, `.page-narrow`, `.page-wide`), `.page-head` (title, supporting line, actions),
`.btn` + `.btn-primary` / `.btn-quiet` / `.btn-danger` / `.btn-lg` / `.btn-sm` / `.btn-icon` / `.btn-block`,
`.field`, `.field-label`, `.field-input` (inputs, selects, textareas), `.field-hint`, `.field-error`, `.check` (checkbox/radio row),
`.rows` > `.row` (full-width list of slats) with `.row-main` (title, may wrap) and `.row-side` (tags, numbers), `.band` (full-bleed strip), `.panel` (square raised area, use sparingly),
`.tag` + `.tag-good` / `.tag-busy` / `.tag-bad`, `.notice` + `.notice-good` / `.notice-bad`, `.table`,
`.empty` (empty state), `.dialog`, `.toast`, `.meter` (segmented progress), `.code-tiles` (room code, sized by font size), `.link`.

- `.btn` is a **physical key**: an outline, a highlight on top and a lip of `--key` pixels below it. Pressing it moves the key down onto the lip. Quiet, danger, disabled and chosen buttons are flat (`--key: 0`). A chosen button in a set uses `aria-pressed="true"`. The lip needs its own space, so never cut a button off with `overflow: hidden`.
- Scripts move a `.meter` by setting the style property `--value` (0 to 1), never a width.
- Status is never colour alone: a `.tag` or `.notice` always says it in words.
- `.times` (partial `shared/_listening_time`): a few short values as keys, all in sight. Use it instead of a select when there are at most eight.
- `.switch` + `.switch-key`: two places to go, side by side (Spotify or Deezer). The current one has `aria-current`.
- `.drop`: picking or dropping files, with a checked list under it (`source_files_controller.js`).

## Jammers

`<Jammer seed={player.displayName} mood size className/>` in React, `jammer(name, mood:, class:)` in Slim, `jammerSvg(name, mood)` from `controllers/fx/jammer` in plain scripts (put the string in `<span class="jammer" data-mood="…">`).

- **The seed is the player's name.** Capitals and outer spaces make no difference. The same name gives the same Jammer on the join page, the phone and the TV, before and after joining. Two people with one name look alike.
- 12 bodies, 12 colours with 3 blindfolds each, 6 patterns, 10 kinds of ears, horns and hair, 5 sets of eyes, 5 mouths and 6 markings.
- **Moods:** `idle`, `listening` (hand at the ear), `guessing` (hand at the chin), `happy` (blindfold pushed up, eyes open), `sad`, `stealing` (sly eyes through the blindfold), `winner` (crown).
  Eyes are open only when the player may see the answer, or is stealing.
- The box is square, the feet stand on its bottom edge. Stand them on something: a panel, a slat, or `.hud-floor`. Never let them float.
- A Jammer is decoration for screen readers (`aria-hidden`), so **the name is always written next to it**, and a state it shows is also said in words.
- **In 3D** they are soft vinyl toys: `createJammer(name)` for a running scene and `jammerImage(name, mood, size)` for a still picture, both in `app/javascript/stage3d/`. `<Jammer>` shows that picture by itself where the page has the `stage3d` meta tag and the device can draw it; the flat drawing stays as the fallback. Both are built from the same choices and measurements, so a new body, top, eye set or mouth has to be added to `jammer-shapes.ts` too.
- `.is-still` freezes one. Below 4rem the arms, eyes and knot stay still by themselves.
- Drawing data and code are in one file, `app/javascript/controllers/fx/jammer.js`; `app/helpers/jammer_drawing.rb` reads the same data. **Change the choosing or filling-in code in both**, or phones and Rails pages will show different characters. A new body must have all the measurements the others have. Adding or removing an entry changes everybody's character.

## HUD (`hud.css`)

Everything is sized in `em`, so the font size scales outline, edge and bevel together.

| Class | Use |
|---|---|
| `.hud-title` | Outlined, leaning title for a moment: a turn, a steal, a result. Readable on any scene. `.is-flat` stands straight. At most one large one on screen |
| `.hud-panel` | Leaning panel. Only its face leans, never the text in it |
| `.hud-chip` | Small label: points, streak, a card |
| `.hud-meter` > `i` | Energy bar with `--segments` and `--value` (0 to 1) |
| `.hud-floor` | Shadow under characters |
| `.hud-drums` … `.hud-guitar`, `.hud-white`, `.hud-dark` | The colour of any of these |

Panels lean one way (−7deg). Do not lean forms, long text or lists.

## Cards and tokens

- `<SongCard>`: a song as a card to collect. The year is always the largest thing on it, on a plain slat colour at the top. The frame colour is the decade (`decadeTone`), only as a help: the year is printed. `state="hidden"` shows the back and puts nothing about the song in the page; when it changes, the card turns over. "Won" and "Lost" are written on the card, and hang half below its edge, so leave room there. Both have one ring, green or red (white on a ground of that colour), and their badges sit in the same place. The title always has room for two lines, so the picture and the artist never move.
- `<Token>`: the coin players win and spend, gold with the blind on it. With `owner` it has the colour of that player's Jammer, who looks out of it.

## Sound

Only the TV makes game sounds, made in code by `live_room/fx/sfx.ts`. They stay under the song, never play while people need to hear it closely, and the mute button on screen (or the key M) silences them together with the song. Muting lasts for that tab only.

## Shared pieces

| Slim (`app/helpers/design_helper.rb`) | React (`app/javascript/live_room/ui/`) | What |
|---|---|---|
| `brand_mark(class:)`, `brand_lockup` | `<BrandMark/>` | Logo |
| `icon(name, …)` (exists) | `<Icon name className/>` | Icon from the SVG sprite, `aria-hidden` |
| `blind(open: false, class:) { content }` | `<Blind open className>{content}</Blind>` | Five equal slats over content; the class `is-open` reveals it. Shut content is hidden from screen readers in Slim and not rendered at all in React |
| `cover(url, seed:, class:, alt:)` | `<Cover url seed className/>` | Cover picture, or a drawn blind when there is none or it fails. In React the slats dim in turn until the picture is there |
| `slat_loader(label:)` | `<SlatLoader label/>` | Loading |
| `slat_meter(value:, max:, label:)` | `<SlatMeter value max label/>` | Segmented progress |
| `code_tiles(code)` | `<CodeTiles code/>` | Room code, read out letter by letter |

## Motion

Owned by `app/assets/tailwind/motion.css`, `characters.css` (Jammers) and `app/javascript/live_room/fx/` (stage, bursts, sound).
Slats turn on their long edge. Keys go down. Titles slam in: from 1.4 times their size to normal in 180 to 260 ms. Characters bob, nod and hop. Numbers roll.
Save the biggest moves for a steal, a reveal and the winner. If everything shakes, nothing does.

- Curves: `--ease-out: cubic-bezier(0.16,1,0.3,1)`, `--ease-shut: cubic-bezier(0.7,0,0.84,0)`. Times: `--t-tap: 120ms`, `--t-move: 240ms`, `--t-open: 520ms`, `--t-stagger: 60ms`.
- Only `transform` and `opacity` animate. Nothing animates width, height, blur, filters or shadow. Endless motion is only for the stage, the characters and the loader, and it stops when the page is hidden.
- **At most three flashes a second**, and never the whole screen going back and forth between dark and light.
- With reduced motion the stage is a still, lit scene: no shaking, no flashes, no loops, Jammers stand still, slats switch state without turning.
- The TV may use WebGL2 for the stage. When it is missing or slow, the CSS slats take over and the game plays the same.
- Phones run in an Android WebView: only transforms, opacity and small SVG. No WebGL, no `backdrop-filter`, no `transition-all`, no `hover:scale` on large controls.

## Reading it

Text keeps a contrast of at least 4.5 on its ground, also on a disabled button. On the TV everything must be readable from three metres, and text never sits straight on the moving stage without an outline (`.hud-title`) or a panel behind it.

## Words

Short and plain, like a friend running the game. Say what happened and what to do next. No exclamation marks except when somebody wins.

## Newsletter editor

`app/assets/tailwind/composer.css`, markup in `app/views/admin/email_editor`. Day mode like the rest of admin, and only the keys.

- Three columns from 85rem: blocks to add, the real email, settings of the chosen block. Below 64rem the blocks are one strip and the settings come up from below, so the email stays in sight.
- Every drag has another way: press a block to add it, and move it with the arrow buttons or Alt and the arrow keys.
- Blue marks the chosen block, red the place where a dragged one lands. Both are drawn on the canvas and are never part of the email.
- Emails use their own colours and fonts from `EmailHelper` (`EMAIL_TONES`, `EMAIL_FONTS`), because email programs know neither variables nor our typefaces.
