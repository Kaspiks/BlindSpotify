// Jammers: the characters. The same seed always gives the same one, on the TV, on phones and on Rails pages.
// The drawing data at the end is plain JSON and is also read by app/helpers/jammer_drawing.rb, which must
// choose and fill in exactly like the two functions here.
export const JAMMER_MOODS = ["idle", "listening", "guessing", "happy", "sad", "stealing", "winner"]

let count = 0

/** The text a player's character is made from. The other functions here already apply it. */
export function jammerSeed(name) {
  return String(name).trim().toLowerCase()
}

/** What the seed chooses. The 3D characters (app/javascript/stage3d/jammer.ts) are built from the same choices. */
export function jammerParts(seed) {
  const pick = chooser(seed)
  const choose = (list) => list[pick(list.length)]
  const body = choose(PARTS.bodies)
  const { folds, ...colour } = choose(PARTS.colours)
  const [b, bd, p] = choose(folds)
  const top = choose(body.solo ? PARTS.tops.filter((t) => t.side) : PARTS.tops)
  const mark = choose(PARTS.marks)
  const pattern = choose(PARTS.patterns)
  const eyes = choose(PARTS.eyes)
  const smile = choose(PARTS.smiles)
  return { body, colour: { ...colour, b, bd, p }, top, mark: body.plain ? "" : mark, pattern, eyes, smile }
}

/** The same choices as places in the lists, for drawing them in another way. */
export function jammerTraits(seed) {
  const parts = jammerParts(seed)
  return {
    body: parts.body, colour: parts.colour,
    kind: PARTS.bodies.indexOf(parts.body), top: PARTS.tops.indexOf(parts.top), mark: PARTS.marks.indexOf(parts.mark),
    pattern: PARTS.patterns.indexOf(parts.pattern), eyes: PARTS.eyes.indexOf(parts.eyes), smile: PARTS.smiles.indexOf(parts.smile)
  }
}

/** The drawing as an SVG string. `seed` is the player's name; capitals and outer spaces make no difference. */
export function jammerSvg(seed, mood = "idle") {
  const { body, colour, top, mark, pattern, eyes, smile } = jammerParts(seed)
  const { a, s, f, w, wu, m, face } = body
  const values = {
    x: "", over: "", ...body, ...colour, ...eyes, mark, pattern, smile,
    ...PARTS.moods[mood],
    side: top.side, mid: mood === "winner" ? "" : top.mid,
    o: PARTS.o, cloth: PARTS.cloth, knot: PARTS.knot, knotTop: PARTS.knotTop, feet: f ? PARTS.feet : "",
    al: 100 - a, ar: 100 + a, sl: 100 - s, sr: 100 + s, fl: 100 - f, fr: 100 + f,
    lift: f ? -15 : 0, kx: 102 + w, kxu: 102 + wu, gy: m + 26, cl: 100 - Math.round(w * 0.6), cr: 100 + Math.round(w * 0.6), cup: 106 - w, tear: face + 34, eye: body.up + 40,
    id: `jm${++count}`
  }
  let svg = PARTS.svg
  for (let depth = 0; depth < 5; depth++) svg = svg.replace(/\{(\w+)\}/g, (_, key) => values[key])
  return svg
}

/** A number from 0 to 1 per seed, so a row of Jammers does not move in step. */
export function jammerPhase(seed) {
  return chooser(`${seed}~`)(100) / 100
}

function chooser(seed) {
  let h = 2166136261
  for (const c of jammerSeed(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0
  return (size) => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
    h = (h ^ (h >>> 13)) >>> 0
    return h % size
  }
}

const PARTS =
{
  "svg": "<svg viewBox='-20 -24 240 240' aria-hidden='true' focusable='false'><defs><clipPath id='{id}'><path d='{d}'/></clipPath></defs>{feet}<g transform='translate(0 {lift})'>{side}{mid}{back}{knot}<g clip-path='url(#{id})'><path d='{d}' fill='{r}'/><path d='{d}' fill='{k}' transform='translate(-6 -3)'/><path d='{d}' fill='{c}' transform='translate(-19 -13)'/><path d='{d}' fill='{l}' transform='translate({hx} {hy}) scale(.34 .22) rotate(-18) translate(-100 -120)' opacity='.9'/>{mark}{x}<g transform='translate(0 {band})'>{cloth}</g></g><path d='{d}' fill='none' {o}/>{over}<ellipse cx='{hx}' cy='{hy}' rx='9' ry='5.5' transform='rotate(-35 {hx} {hy})' fill='#fff'/>{knotTop}{eyes}{mouth}{front}</g></svg>",
  "eyes": [
    {"open":"<g transform='translate(100 {eye})'><g class='jm-blink'><g transform='translate(-23 0)'><ellipse rx='17' ry='20' fill='#fff' {o}/><circle cx='1' cy='2' r='10.5' fill='#0e2226'/><circle cx='-3.1' cy='-3.7' r='4.4' fill='#fff'/></g><g transform='translate(23 0)'><ellipse rx='17' ry='20' fill='#fff' {o}/><circle cx='1' cy='2' r='10.5' fill='#0e2226'/><circle cx='-3.1' cy='-3.7' r='4.4' fill='#fff'/></g></g></g>","sly":"<g transform='translate(100 {face})'><g class='jm-blink'><path transform='translate(-27 0) scale(1 1)' d='M-18 -11L18 2Q14.4 16 0 16Q-18 13 -18 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='-22' cy='6' r='6.5' fill='#0e2226'/><path transform='translate(27 0) scale(-1 1)' d='M-18 -11L18 2Q14.4 16 0 16Q-18 13 -18 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='32' cy='6' r='6.5' fill='#0e2226'/></g></g>"},
    {"open":"<g transform='translate(100 {eye})'><g class='jm-blink'><g transform='translate(0 0)'><ellipse rx='28' ry='28' fill='#fff' {o}/><circle cx='1' cy='2' r='16' fill='#0e2226'/><circle cx='-4.8' cy='-5.6' r='6.7' fill='#fff'/></g></g></g>","sly":"<g transform='translate(100 {face})'><g class='jm-blink'><path d='M-34 -12Q0 6 34 -12Q32 17 0 18Q-32 17 -34 -12Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='9' cy='7' r='9' fill='#0e2226'/></g></g>"},
    {"open":"<g transform='translate(100 {eye})'><g class='jm-blink'><g transform='translate(-21 0)'><ellipse rx='21' ry='24' fill='#fff' {o}/><circle cx='1' cy='2' r='12' fill='#0e2226'/><circle cx='-3.6' cy='-4.2' r='5' fill='#fff'/></g><g transform='translate(26 0)'><ellipse rx='14' ry='15' fill='#fff' {o}/><circle cx='1' cy='2' r='8.5' fill='#0e2226'/><circle cx='-2.5' cy='-3' r='3.6' fill='#fff'/></g></g></g>","sly":"<g transform='translate(100 {face})'><g class='jm-blink'><path transform='translate(-27 0) scale(1 1)' d='M-20 -11L20 2Q16 16 0 16Q-20 13 -20 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='-22' cy='6' r='6.5' fill='#0e2226'/><path transform='translate(26 0) scale(-1 1)' d='M-15 -11L15 2Q12 16 0 16Q-15 13 -15 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='31' cy='6' r='6.5' fill='#0e2226'/></g></g>"},
    {"open":"<g transform='translate(100 {eye})'><g class='jm-blink'><g transform='translate(-31 0)'><ellipse rx='12' ry='14' fill='#fff' {o}/><circle cx='1' cy='2' r='7.5' fill='#0e2226'/><circle cx='-2.2' cy='-2.6' r='3.2' fill='#fff'/></g><g transform='translate(31 0)'><ellipse rx='12' ry='14' fill='#fff' {o}/><circle cx='1' cy='2' r='7.5' fill='#0e2226'/><circle cx='-2.2' cy='-2.6' r='3.2' fill='#fff'/></g><g transform='translate(0 0)'><ellipse rx='15' ry='17' fill='#fff' {o}/><circle cx='1' cy='2' r='9.5' fill='#0e2226'/><circle cx='-2.8' cy='-3.3' r='4' fill='#fff'/></g></g></g>","sly":"<g transform='translate(100 {face})'><g class='jm-blink'><path transform='translate(-32 0) scale(1 1)' d='M-13 -11L13 2Q10.4 16 0 16Q-13 13 -13 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='-27' cy='6' r='6.5' fill='#0e2226'/><path transform='translate(32 0) scale(-1 1)' d='M-13 -11L13 2Q10.4 16 0 16Q-13 13 -13 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='37' cy='6' r='6.5' fill='#0e2226'/><ellipse cy='4' rx='11' ry='8' fill='#fff' stroke='#0e2226' stroke-width='6'/><circle cx='3' cy='5' r='5' fill='#0e2226'/></g></g>"},
    {"open":"<g transform='translate(100 {eye})'><g class='jm-blink'><g transform='translate(-23 0)'><ellipse rx='17' ry='20' fill='#fff' {o}/><circle cx='1' cy='2' r='10.5' fill='#0e2226'/><circle cx='-3.1' cy='-3.7' r='4.4' fill='#fff'/><path d='M-17 -3C-17 -26 17 -26 17 -3Z' fill='{k}' {o}/></g><g transform='translate(23 0)'><ellipse rx='17' ry='20' fill='#fff' {o}/><circle cx='1' cy='2' r='10.5' fill='#0e2226'/><circle cx='-3.1' cy='-3.7' r='4.4' fill='#fff'/><path d='M-17 -3C-17 -26 17 -26 17 -3Z' fill='{k}' {o}/></g></g></g>","sly":"<g transform='translate(100 {face})'><g class='jm-blink'><path transform='translate(-27 0) scale(1 1)' d='M-18 -11L18 2Q14.4 16 0 16Q-18 13 -18 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='-22' cy='6' r='6.5' fill='#0e2226'/><path transform='translate(27 0) scale(-1 1)' d='M-18 -11L18 2Q14.4 16 0 16Q-18 13 -18 -11Z' fill='#fff' stroke='#0e2226' stroke-width='6' stroke-linejoin='round'/><circle cx='32' cy='6' r='6.5' fill='#0e2226'/></g></g>"}
  ],
  "smiles": [
    "<g transform='translate(100 {m})'><path d='M-14 -3Q0 11 14 -3' fill='none' {o}/></g>",
    "<g transform='translate(100 {m})'><path d='M-6 4V15H6V4Z' fill='#fff' stroke='#0e2226' stroke-width='5' stroke-linejoin='round'/><path d='M-15 -1Q0 11 15 -1' fill='none' {o}/></g>",
    "<g transform='translate(100 {m})'><path d='M-15 2L-10 14L-4 5ZM15 2L10 14L4 5Z' fill='#fff' stroke='#0e2226' stroke-width='5' stroke-linejoin='round'/><path d='M-20 -2Q0 10 20 -2' fill='none' {o}/></g>",
    "<g transform='translate(100 {m})'><path d='M-16 -3Q-8 9 0 -1Q8 9 16 -3' fill='none' {o}/></g>",
    "<g transform='translate(100 {m})'><ellipse cy='2' rx='8' ry='9' fill='#7a1328' {o}/></g>"
  ],
  "o": "stroke='#0e2226' stroke-width='7' stroke-linejoin='round' stroke-linecap='round'",
  "feet": "<g transform='translate({fl} 208) scale(-1 1)'><path d='M-21 0C-27 -30 -14 -38 0 -38S28 -28 25 0Z' fill='{b}' {o}/><path d='M-21 0C-23 -8 -22 -16 -20 -20C-12 -8 14 -8 24 -14Q26 -8 25 0Z' fill='{bd}'/><path d='M-20 -2H24' stroke='#0e2226' stroke-width='16' stroke-linecap='round'/><path d='M-19 -2H23' stroke='#fff6e4' stroke-width='7.5' stroke-linecap='round'/></g><g transform='translate({fr} 208)'><path d='M-21 0C-27 -30 -14 -38 0 -38S28 -28 25 0Z' fill='{b}' {o}/><path d='M-21 0C-23 -8 -22 -16 -20 -20C-12 -8 14 -8 24 -14Q26 -8 25 0Z' fill='{bd}'/><path d='M-20 -2H24' stroke='#0e2226' stroke-width='16' stroke-linecap='round'/><path d='M-19 -2H23' stroke='#fff6e4' stroke-width='7.5' stroke-linecap='round'/></g>",
  "knot": "<g transform='translate({kn} {band})'><g class='jm-tail'><path d='M0 0C14 -20 34 -22 48 -12L38 -2L46 10C28 12 12 12 0 0Z' fill='{b}' {o}/><path d='M0 0C12 8 26 18 28 38L16 34L8 44C-2 30 -6 14 0 0Z' fill='{bd}' {o}/></g></g>",
  "knotTop": "<g transform='translate({kn} {band})'><circle cx='2' cy='0' r='10' fill='{b}' {o}/></g>",
  "cloth": "<path d='M-20 -12Q100 14 220 -12' fill='none' stroke='#0e2226' stroke-width='47'/><path d='M-20 -12Q100 14 220 -12' fill='none' stroke='{b}' stroke-width='34'/>{pattern}<path d='M-20 -12Q100 14 220 -12' transform='translate(0 13)' fill='none' stroke='{bd}' stroke-width='8' opacity='.8'/><path d='M-20 -12Q100 14 220 -12' transform='translate(0 -12)' fill='none' stroke='#fff' stroke-width='5' opacity='.45'/>",
  "bodies": [
    {"d":"M100 40C144 40 158 72 158 116S150 200 100 200 42 162 42 116 56 40 100 40Z","face":96,"up":66,"w":57,"wu":47,"m":136,"a":52,"ay":140,"t":42,"s":34,"sy":52,"f":31,"hx":68,"hy":70},
    {"d":"M100 70C156 70 184 100 184 138S156 202 100 202 16 176 16 138 44 70 100 70Z","face":118,"up":91,"w":80,"wu":62,"m":158,"a":74,"ay":152,"t":72,"s":48,"sy":80,"f":36,"hx":50,"hy":98},
    {"d":"M58 54H142C162 54 170 64 170 84V172C170 192 162 202 142 202H58C38 202 30 192 30 172V84C30 64 38 54 58 54Z","face":104,"up":76,"w":70,"wu":72,"m":146,"a":66,"ay":148,"t":56,"s":46,"sy":58,"f":34,"hx":54,"hy":78},
    {"d":"M100 34C128 34 142 54 144 80C146 104 178 124 178 160C178 190 146 202 100 202S22 190 22 160C22 124 54 104 56 80C58 54 72 34 100 34Z","face":82,"up":56,"w":45,"wu":40,"m":122,"a":70,"ay":152,"t":36,"s":28,"sy":44,"f":34,"hx":74,"hy":60},
    {"d":"M112 8C104 34 166 72 170 128C173 176 144 202 100 202S27 176 30 128C34 82 90 66 88 32C87 14 100 6 112 8Z","face":116,"up":86,"w":68,"wu":48,"m":156,"a":62,"ay":156,"t":66,"s":42,"sy":80,"f":31,"hx":60,"hy":104,"solo":1},
    {"d":"M100 30C160 30 194 66 194 96C194 114 178 118 158 118C154 118 152 120 153 127L161 174C164 192 152 202 134 202H66C48 202 36 192 39 174L47 127C48 120 46 118 42 118C22 118 6 114 6 96C6 66 40 30 100 30Z","face":138,"up":104,"w":53,"wu":86,"m":172,"a":52,"ay":164,"t":32,"s":58,"sy":48,"f":31,"hx":52,"hy":62,"plain":1,"x":"<path d='M6 96C6 66 40 30 100 30S194 66 194 96C194 114 178 118 158 118H42C22 118 6 114 6 96Z' fill='{b}'/><path d='M20 100C40 118 160 118 188 92V120H10Z' fill='{bd}'/><g fill='{p}'><ellipse cx='60' cy='70' rx='15' ry='12'/><ellipse cx='112' cy='54' rx='17' ry='11'/><ellipse cx='154' cy='82' rx='13' ry='11'/></g>","over":"<path d='M42 118H158' {o}/>"},
    {"d":"M90.7,52.1Q100,37.6 109.3,52.1Q118.6,66.5 134.7,59.1Q150.8,51.7 150.3,68.5Q149.9,85.4 167.7,87.3Q185.5,89.3 175.4,103.2Q165.3,117.2 179.2,127.9Q193,138.6 176.5,145.2Q160,151.8 165.5,167.8Q171,183.9 153.4,181Q135.7,178.2 131.1,194.5Q126.5,210.8 113.2,199.4Q100,188 86.8,199.4Q73.5,210.8 68.9,194.5Q64.3,178.2 46.6,181Q29,183.9 34.5,167.8Q40,151.8 23.5,145.2Q7,138.6 20.8,127.9Q34.7,117.2 24.6,103.2Q14.5,89.3 32.3,87.3Q50.1,85.4 49.7,68.5Q49.2,51.7 65.3,59.1Q81.4,66.5 90.7,52.1Z","face":112,"up":84,"w":74,"wu":68,"m":152,"a":66,"ay":148,"t":48,"s":44,"sy":64,"f":32,"hx":58,"hy":92},
    {"d":"M100 34C150 34 164 74 164 116V196C164 212 150 213 143 201C135 189 128 189 121 201C113 214 87 214 79 201C72 189 65 189 57 201C50 213 36 212 36 196V116C36 74 50 34 100 34Z","face":92,"up":62,"w":62,"wu":54,"m":134,"a":60,"ay":142,"t":36,"s":36,"sy":48,"f":0,"hx":66,"hy":66},
    {"d":"M100 26C116 26 126 40 134 56L182 160C192 186 180 202 156 202H44C20 202 8 186 18 160L66 56C74 40 84 26 100 26Z","face":106,"up":76,"w":57,"wu":45,"m":146,"a":66,"ay":156,"t":28,"s":22,"sy":42,"f":40,"hx":78,"hy":66},
    {"d":"M100 64C108 48 124 38 142 38C172 38 184 64 182 96C180 130 166 144 166 172C166 194 156 202 136 202H64C44 202 34 194 34 172C34 144 20 130 18 96C16 64 28 38 58 38C76 38 92 48 100 64Z","face":102,"up":74,"w":80,"wu":80,"m":144,"a":66,"ay":148,"t":58,"s":48,"sy":42,"f":32,"hx":46,"hy":68},
    {"d":"M100 32C142 32 160 56 160 84C160 104 148 110 148 122C148 134 172 142 172 166C172 194 144 202 100 202S28 194 28 166C28 142 52 134 52 122C52 110 40 104 40 84C40 56 58 32 100 32Z","face":78,"up":52,"w":59,"wu":53,"m":112,"a":64,"ay":156,"t":34,"s":38,"sy":44,"f":34,"hx":64,"hy":56},
    {"d":"M80.2,41.3Q100,10 119.8,41.3Q139.6,72.6 176,81.4Q212.5,90.2 188.3,118.3Q164,146.4 166.8,183.1Q169.5,219.8 134.8,205.9Q100,192 65.2,205.9Q30.5,219.8 33.2,183.1Q36,146.4 11.7,118.3Q-12.5,90.2 24,81.4Q60.4,72.6 80.2,41.3Z","face":106,"up":80,"w":86,"wu":60,"m":142,"a":58,"ay":142,"t":42,"s":60,"sy":84,"f":40,"hx":74,"hy":84,"solo":1}
  ],
  "tops": [
    {"side":"<g transform='translate({sr} {sy})'><path d='M-14 14C-10 -12 8 -36 24 -40C30 -20 26 0 16 18Z' fill='#fff6e4' {o}/><path d='M16 18C26 0 30 -20 24 -40C18 -22 14 -4 4 16Z' fill='#cdbfa5'/></g><g transform='translate({sl} {sy}) scale(-1 1)'><path d='M-14 14C-10 -12 8 -36 24 -40C30 -20 26 0 16 18Z' fill='#fff6e4' {o}/><path d='M16 18C26 0 30 -20 24 -40C18 -22 14 -4 4 16Z' fill='#cdbfa5'/></g>","mid":""},
    {"side":"<g transform='translate({sr} {sy})'><path d='M-14 12C-22 -30 -8 -58 8 -58S30 -26 16 14Z' fill='{c}' {o}/><path d='M-3 6C-7 -24 0 -42 8 -42S16 -20 9 8Z' fill='{p}'/></g><g transform='translate({sl} {sy}) scale(-1 1)'><path d='M-14 12C-22 -30 -8 -58 8 -58S30 -26 16 14Z' fill='{c}' {o}/><path d='M-3 6C-7 -24 0 -42 8 -42S16 -20 9 8Z' fill='{p}'/></g>","mid":""},
    {"side":"<g transform='translate({sr} {sy})'><path d='M-18 14L4 -30C8 -36 14 -34 16 -28L24 18Z' fill='{c}' {o}/><path d='M-4 8L8 -14L14 10Z' fill='{k}'/></g><g transform='translate({sl} {sy}) scale(-1 1)'><path d='M-18 14L4 -30C8 -36 14 -34 16 -28L24 18Z' fill='{c}' {o}/><path d='M-4 8L8 -14L14 10Z' fill='{k}'/></g>","mid":""},
    {"side":"<g transform='translate({sr} {sy})'><circle cx='6' cy='-2' r='22' fill='{c}' {o}/><circle cx='7' cy='-3' r='10' fill='{k}'/></g><g transform='translate({sl} {sy}) scale(-1 1)'><circle cx='6' cy='-2' r='22' fill='{c}' {o}/><circle cx='7' cy='-3' r='10' fill='{k}'/></g>","mid":""},
    {"side":"","mid":"<g transform='translate(100 {t})'><path d='M0 8C-2 -10 2 -18 10 -26' fill='none' {o}/><circle cx='13' cy='-34' r='13' fill='{b}' {o}/><circle cx='9' cy='-39' r='4' fill='#fff'/></g>"},
    {"side":"","mid":"<g transform='translate(100 {t})'><path d='M-34 14L-30 -14L-14 -2L-2 -34L12 -4L30 -18L34 14Z' fill='{b}' {o}/><path d='M-2 -34L12 -4L30 -18L34 14H14Z' fill='{bd}'/></g>"},
    {"side":"","mid":"<g transform='translate(100 {t})'><path d='M-22 12C-34 -10 -20 -24 -10 -14C-14 -36 10 -42 10 -22C22 -38 40 -22 24 12Z' fill='{k}' {o}/><path d='M-14 8C-20 -4 -14 -10 -8 -4' fill='none' stroke='{c}' stroke-width='6' stroke-linecap='round'/></g>"},
    {"side":"","mid":"<g transform='translate(100 {t})'><path d='M-14 10L4 -46L18 10Z' fill='#ffd23d' {o}/><path d='M-8 -6L12 -12M-3 -22L8 -26' fill='none' stroke='#b97a08' stroke-width='6' stroke-linecap='round'/></g>"},
    {"side":"","mid":"<g transform='translate(100 {t})'><path d='M0 10C0 -4 -2 -12 0 -20' fill='none' {o}/><path d='M0 -18C-8 -38 -34 -34 -38 -26C-30 -12 -12 -10 0 -18Z' fill='#9ddc36' {o}/><path d='M0 -18C6 -40 30 -42 38 -34C34 -18 14 -10 0 -18Z' fill='#5fb81e' {o}/></g>"},
    {"side":"<g transform='translate({sr} {sy})'><path d='M-8 8L30 -16L26 0L42 2L24 14L34 26L2 24Z' fill='{b}' {o}/></g><g transform='translate({sl} {sy}) scale(-1 1)'><path d='M-8 8L30 -16L26 0L42 2L24 14L34 26L2 24Z' fill='{b}' {o}/></g>","mid":""}
  ],
  "marks": [
    "",
    "<ellipse cx='100' cy='190' rx='44' ry='40' fill='{l}' opacity='.75'/>",
    "<g fill='{k}' opacity='.55'><circle cx='48' cy='172' r='11'/><circle cx='74' cy='192' r='8'/><circle cx='150' cy='176' r='13'/><circle cx='128' cy='196' r='8'/><circle cx='58' cy='60' r='9'/></g>",
    "<path d='M-10 176Q100 206 210 176M-10 200Q100 230 210 200' fill='none' stroke='{k}' stroke-width='13' opacity='.55'/>",
    "<g fill='#ff6f8f' opacity='.75'><ellipse cx='{cl}' cy='{m}' rx='12' ry='8'/><ellipse cx='{cr}' cy='{m}' rx='12' ry='8'/></g>",
    "<path d='M100 170L107 184L122 186L111 196L114 212L100 204L86 212L89 196L78 186L93 184Z' fill='{b}' stroke='{bd}' stroke-width='3' stroke-linejoin='round'/>"
  ],
  "patterns": [
    "",
    "<path d='M-20 -12Q100 14 220 -12' fill='none' stroke='{p}' stroke-width='12' stroke-linecap='round' stroke-dasharray='0 23'/>",
    "<path d='M-20 -12Q100 14 220 -12' fill='none' stroke='{p}' stroke-width='34' stroke-dasharray='12 15'/>",
    "<path d='M-20 -12Q100 14 220 -12' transform='translate(0 -8)' fill='none' stroke='{p}' stroke-width='15' stroke-dasharray='15 15'/><path d='M-20 -12Q100 14 220 -12' transform='translate(0 8)' fill='none' stroke='{p}' stroke-width='15' stroke-dasharray='15 15' stroke-dashoffset='15'/>",
    "<path d='M-20 -12Q100 14 220 -12' fill='none' stroke='{p}' stroke-width='9'/>",
    "<path d='M-10 8L6 -10L22 12L38 -6L54 14L70 -4L86 14L100 -2L114 14L130 -4L146 14L162 -6L178 12L194 -10L210 8' fill='none' stroke='{p}' stroke-width='9' stroke-linejoin='round'/>"
  ],
  "colours": [
    {"c":"#f0463c","l":"#ff8a6e","k":"#b3202f","r":"#ffb59c","folds":[["#ffd23d","#d99a12","#0e2226"],["#fff6e4","#cdbfa5","#2f62e8"],["#1d3a8f","#102358","#ffd23d"]]},
    {"c":"#ff8f1f","l":"#ffc062","k":"#c65a08","r":"#ffe0a0","folds":[["#2459d6","#143889","#fff6e4"],["#fff6e4","#cdbfa5","#d92f3a"],["#17424a","#0b272d","#7ff0d0"]]},
    {"c":"#ffd531","l":"#fff08e","k":"#d6950c","r":"#fffbd0","folds":[["#e0342f","#981a26","#fff6e4"],["#22388f","#121f58","#ff9bcb"],["#0f8f78","#07584c","#fff6e4"]]},
    {"c":"#9ddc36","l":"#d6f885","k":"#5a9a14","r":"#efffba","folds":[["#d8327f","#8f1a52","#ffd23d"],["#20408f","#112458","#fff6e4"],["#fff6e4","#cdbfa5","#f0463c"]]},
    {"c":"#15a86b","l":"#63e0a2","k":"#0a6a49","r":"#a9f7ce","folds":[["#ffd23d","#d99a12","#b3202f"],["#ff9bcb","#cf5f98","#7d1246"],["#fff6e4","#cdbfa5","#0a6a49"]]},
    {"c":"#19bdb8","l":"#7df0e2","k":"#0b7480","r":"#c2fff4","folds":[["#ff7a2f","#bf4a0e","#fff6e4"],["#8c1d3f","#560e25","#ffd23d"],["#fff6e4","#cdbfa5","#19607a"]]},
    {"c":"#4aaeff","l":"#a3dcff","k":"#1a6fc4","r":"#d8f2ff","folds":[["#ffd23d","#d99a12","#14458f"],["#e0342f","#981a26","#fff6e4"],["#fff6e4","#cdbfa5","#f0628f"]]},
    {"c":"#2f62e8","l":"#7ba4ff","k":"#17359c","r":"#b7ceff","folds":[["#9ddc36","#5a9a14","#17359c"],["#ff8f1f","#c65a08","#fff6e4"],["#ff9bcb","#cf5f98","#fff6e4"]]},
    {"c":"#ff7db9","l":"#ffbfdd","k":"#c73f83","r":"#ffe0ee","folds":[["#17424a","#0b272d","#ffd23d"],["#ffd23d","#d99a12","#c73f83"],["#2459d6","#143889","#fff6e4"]]},
    {"c":"#f4ead6","l":"#ffffff","k":"#bda98a","r":"#ffffff","folds":[["#f0463c","#b3202f","#fff6e4"],["#2459d6","#143889","#ffd23d"],["#0f8f78","#07584c","#ffd23d"]]},
    {"c":"#a5603a","l":"#d99a6a","k":"#693418","r":"#f3c79c","folds":[["#7df0e2","#2b9d97","#0b4a55"],["#ffd23d","#d99a12","#693418"],["#fff6e4","#cdbfa5","#f0463c"]]},
    {"c":"#5d7780","l":"#9db7bd","k":"#34474f","r":"#d4e6e8","folds":[["#ff9bcb","#cf5f98","#fff6e4"],["#ffd23d","#d99a12","#34474f"],["#f0463c","#b3202f","#ffd23d"]]}
  ],
  "moods": {
    "idle": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g><g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g>","band":"{face}","kn":"{kx}","mouth":"{smile}","eyes":"","front":""},
    "listening": {"back":"<g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g>","band":"{face}","kn":"{kx}","mouth":"{smile}","eyes":"","front":"<g transform='translate({cup} {face}) scale(-1 1)'><g class='jm-hand'><path d='M-6 -18C12 -26 26 -12 24 6S8 28 -4 20Z' fill='{c}' {o}/><path d='M34 -22Q46 0 34 22' fill='none' stroke='{r}' stroke-width='6' stroke-linecap='round'/></g></g>"},
    "guessing": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g>","band":"{face}","kn":"{kx}","mouth":"<g transform='translate(100 {m})'><path d='M-13 3Q-6 -6 0 1T13 -2' fill='none' {o}/></g>","eyes":"","front":"<g class='jm-hand'><path d='M{ar} {ay}Q{ar} {gy} 126 {gy}' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M{ar} {ay}Q{ar} {gy} 126 {gy}' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='122' cy='{gy}' r='15' fill='{c}' {o}/><circle cx='118' cy='{gy}' r='4.5' fill='{l}'/></g>"},
    "happy": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='20' cy='-46' r='15' fill='{c}' {o}/><circle cx='16' cy='-51' r='4.5' fill='{l}'/></g></g><g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='20' cy='-46' r='15' fill='{c}' {o}/><circle cx='16' cy='-51' r='4.5' fill='{l}'/></g></g>","band":"{up}","kn":"{kxu}","mouth":"<g transform='translate(100 {m})'><path d='M-22 -6Q0 2 22 -6Q22 24 0 24T-22 -6Z' fill='#7a1328' {o}/><path d='M-17 -3Q0 5 17 -3L14 4Q0 11 -14 4Z' fill='#fff'/><ellipse cy='17' rx='10.559999999999999' ry='6' fill='#ff7d92'/></g>","eyes":"{open}","front":""},
    "sad": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g><g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C10 4 14 12 12 24' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='12' cy='26' r='15' fill='{c}' {o}/><circle cx='8' cy='21' r='4.5' fill='{l}'/></g></g>","band":"{face}","kn":"{kx}","mouth":"<g transform='translate(100 {m})'><path d='M-14 9Q0 -8 14 9' fill='none' {o}/></g>","eyes":"","front":"<g transform='translate({cl} {tear})'><path class='jm-tear' d='M0 -12C9 0 11 5 11 10A11 11 0 0 1 -11 10C-11 5 -9 0 0 -12Z' fill='#6fc3ff' stroke='#0e2226' stroke-width='5'/></g>"},
    "stealing": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C14 4 24 -6 22 -22' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C14 4 24 -6 22 -22' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='21' cy='-26' r='15' fill='{c}' {o}/><circle cx='17' cy='-31' r='4.5' fill='{l}'/></g></g><g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C14 4 24 -6 22 -22' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C14 4 24 -6 22 -22' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='21' cy='-26' r='15' fill='{c}' {o}/><circle cx='17' cy='-31' r='4.5' fill='{l}'/></g></g>","band":"{face}","kn":"{kx}","mouth":"<g transform='translate(100 {m})'><path d='M-19 -1Q4 15 21 -8' fill='none' {o}/><path d='M6 6L12 17L17 2Z' fill='#fff' stroke='#0e2226' stroke-width='4' stroke-linejoin='round'/></g>","eyes":"{sly}","front":""},
    "winner": {"back":"<g transform='translate({al} {ay}) scale(-1 1)'><g class='jm-arm-l'><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='20' cy='-46' r='15' fill='{c}' {o}/><circle cx='16' cy='-51' r='4.5' fill='{l}'/></g></g><g transform='translate({ar} {ay})'><g class='jm-arm-r'><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='#0e2226' stroke-width='29' stroke-linecap='round'/><path d='M0 0C16 -6 22 -22 20 -42' fill='none' stroke='{k}' stroke-width='16' stroke-linecap='round'/><circle cx='20' cy='-46' r='15' fill='{c}' {o}/><circle cx='16' cy='-51' r='4.5' fill='{l}'/></g></g>","band":"{up}","kn":"{kxu}","mouth":"<g transform='translate(100 {m})'><path d='M-27 -6Q0 2 27 -6Q27 30 0 30T-27 -6Z' fill='#7a1328' {o}/><path d='M-22 -3Q0 5 22 -3L19 4Q0 11 -19 4Z' fill='#fff'/><ellipse cy='23' rx='12.959999999999999' ry='6' fill='#ff7d92'/></g>","eyes":"{open}","front":"<g transform='translate(100 {t}) rotate(-7)'><path d='M-42 8L-48 -36L-23 -16L0 -48L23 -16L48 -36L42 8Q0 20 -42 8Z' fill='#ffd23d' {o}/><path d='M0 -48L23 -16L48 -36L42 8Q30 13 10 14Z' fill='#f0a71a'/><path d='M-40 2Q0 14 40 2' fill='none' stroke='#fff6c9' stroke-width='5' stroke-linecap='round'/><circle cy='-12' r='7' fill='#f0463c' stroke='#0e2226' stroke-width='4'/></g>"}
  }
}
