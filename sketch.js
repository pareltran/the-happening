// noprotect
/*
  SONIC LACE (web demo, from version 54)
  Sound -> lace, white thread on black.

  Premise: the disorder of sound is let loose inside the strict logic of
  lace-making, so every sound both follows and breaks its rules.

  HOW IT WORKS
    Every sound (microphone or TEST button) is measured (loudness, pitch,
    brightness, noisiness, rhythm, layering), scored against five kinds, and
    built as one MOTIF: a closed patch filled with lace, tied to its
    neighbours with twisted bars (brides). Wandering threads weave over and
    under the lace; rungs join threads that run side by side.

  KINDS AND THEIR MOTIFS (on-screen names in KIND_NAMES)
    hum     "Steady tone"  Battenberg wheel: fine twisted spokes from a woven
                           knot, ~30% bolder full spokes, woven rings, outline
                           echoes; stitched tape edge
    voice   "Vocal"        flower doily: large embroidered flower, double band,
                           rings of small flowers, scalloped fans; tape edge
    whisper "Breath/Mumble"       Irish-crochet loop fan: crocheted rings on corded
                           stalks; each ring tethered to the nearest lace by a
                           thin thread; wandering threads keep clear of it
    clap    "Sharp hit"    beehive: hexagonal cells with chain walls, knots
                           where walls meet; solid chain-cord edge
    mix     "Ambient"      concentric crochet rings with spokes, wrapped knots,
                           bridges and a picot edge; crochet-band edge

  MUSIC is split into its layers (musicLayers / MUSIC_RULES), one motif each:
    bass & pads -> Steady tone, drums -> Sharp hit, vocals / lead -> Vocal,
    sustained high texture -> Ambient; talking over the music -> Vocal
    (speechClues / SPEECH_RULES).

  STITCHING: each new motif grows from its centre outwards, its threads
  running out to the edge behind a soft, uneven front (STITCH_RULES).

  RANDOMNESS (how far the rules bend) comes from the sound:
    busyness  how many sounds arrived in the last ~15 s
    layers    re-attacks, extra voices / notes, pitched + noisy at once
    One calm sound stays ordered; a burst of overlapping sounds tangles:
    more wandering threads, looser nets, lumpier outlines.
    Scaled by LACE_RULES.randomScale.

  OTHER MAPPINGS
    loudness   thread thickness, brightness, motif size
    duration   motif size, number of rings / stalks, loops along threads
    pitch      spacing, number of spokes, loop size
    rhythm     short gap -> next to the last motif; medium -> enclosed gap;
               long -> outer edge; very long -> may start an island

  PAGE (index.html + style.css)
    Header: listening controls, the title, the TEST buttons. The lace fills
    the width of #stage (set when the page loads). Under it: the sound records
    (one row each; hover to outline the motif, click for details) and the live
    sound monitor. The download button redraws the lace SAVE_SCALE times larger.

  Tunable numbers: AUDIO_RULES, LACE_RULES, WANDER_RULES, CHAOS_RULES,
  CHARACTERS. "// noprotect" on line 1 turns off the editor's loop protection
  where it is honoured; heavy work is also split into small steps (drawQueue),
  so the sketch runs with loop protection on too.
*/

// ---------------------------------------------------------------------------
// 0. SETTINGS
// ---------------------------------------------------------------------------

let CANVAS_W = 1100;      // set to the browser width when the page loads (see fitCanvasToWindow)
let CANVAS_H = 700;     // lace area
let FOOTER_INSET = 18;     // left / right margin of the counters
let FOOTER_H = 34;        // strip under the lace for the counters (two rows on narrow screens)
const PAPER = [6, 6, 6];   // background (black)

const AUDIO_RULES = {
  fftSize: 2048,
  minThreshold: 0.0028,  // never trigger below this RMS
  floorMultiplier: 1.95, // trigger at this many times the measured room noise
  floorCreep: 1.4,       // the room-noise estimate may rise to at most this many times its measured value
  calibrateMs: 700,      // room noise is measured for this long when the mic starts
  silenceMs: 300,        // this much quiet ends a sound
  maxEventSeconds: 4,
  pitchEveryMs: 50,
  pitchMinHz: 70,
  pitchMaxHz: 1000,
  yinThreshold: 0.15,    // lower = stricter about calling a sound pitched
  quietDb: -45,          // peak level that counts as loudness 0
  loudDb: -14            // peak level that counts as loudness 1
};

const LACE_RULES = {
  margin: 26,            // keep the lace this far from the canvas edge
  grid: 8,               // px per cell of the free-space field
  clearCap: 220,         // furthest distance the free-space field measures
  gap: 10,               // space left between neighbouring motifs, crossed by brides
  boundarySamples: 120,  // points around each motif outline
  minPatchRadius: 16,
  nearInterval: 0.9,     // seconds: shorter gaps place the motif next to the previous one
  nearRadius: 170,
  frontierInterval: 3.5, // seconds: longer gaps grow the outer edge
  islandSilence: 9,      // seconds: longer gaps may start a separate island
  islandChance: 0.5,
  enclosureBias: 1.3,    // >1 prefers gaps that are walled in on many sides
  brideMaxGap: 34,       // longest short bar between two motifs
  legReach: 170,         // a motif touching nothing gets longer legs up to this length
  threadReach: 140,      // how far a wandering thread's claimed space is measured
  threadSlack: 8,        // motifs may come this much closer to threads than to other motifs
  randomScale: 0.75,      // fixed multiplier on busyness + layers (0 = always calm)
  threadsPerBatch: 10,
  batchesPerFrame: 5     // drawing speed of a new motif
};

// One recipe per character. Numbers are blended by the sound's character mix;
// fill and outline come from the strongest character.
const CHARACTERS = {
  hum:     { fill: "wheel",   outline: "tape",     cell: 12,   rMin: 40,  rMax: 80,   rCap: 92,   jitter: 0.04,  cord: 1.0,   mesh: 0.9,   picots: 0.35,  torn: 0.0 },
  clap:    { fill: "hive",    outline: "chain",    cell: 18,   rMin: 42,  rMax: 90,               jitter: 0.20,  cord: 1.4,   mesh: 1.2,   picots: 0.0,   torn: 0.0 },
  whisper: { fill: "loops",   outline: "none",     cell: 7.5,  rMin: 30,  rMax: 75,               jitter: 0.08,  cord: 0.55,  mesh: 0.5,   picots: 0.9,   torn: 0.0 },
  voice:   { fill: "flower",  outline: "tape",     cell: 10,   rMin: 45,  rMax: 125,              jitter: 0.08,  cord: 0.9,   mesh: 0.75,  picots: 0.3,   torn: 0.02 },
  mix:     { fill: "rings",   outline: "crochet",  cell: 12,   rMin: 38,  rMax: 112,              jitter: 0.04,  cord: 1.0,   mesh: 0.9,   picots: 0.35,  torn: 0.0 }
};

// How busy / layered sound turns into randomness.
const CHAOS_RULES = {
  memorySeconds: 15,     // sounds older than this no longer count
  decaySeconds: 5,       // a sound's weight halves roughly every 3.5 s
  busyFull: 3,           // this much recent activity = full busyness
  busyWeight: 0.75,
  layerWeight: 0.6,
  reattackRatio: 1.8,    // a rise this many times above the dip counts as a new layer
  foreignCents: 50       // a spectral peak this far from any harmonic is a different sound
};

// What each kind of sound is called on screen (the code keeps the short keys).
const KIND_NAMES = {
  hum: "Steady tone",      // a held, pitched line: humming, singing held notes, a drone
  voice: "Vocal",          // pitched and moving, in syllables: talking, singing words
  whisper: "Breath/Mumble", // quiet, airy, little pitch: whispering, breathing, mumbling, a soft hiss
  clap: "Sharp hit",       // very short and sudden: a clap, a knock, a tap
  mix: "Ambient"           // long and textured: wind, rain, rustle, birds, musical texture
};
function kindName(k) { return KIND_NAMES[k] || k; }

const KINDS = ["hum", "clap", "whisper", "voice", "mix"];

const RUNG_RULES = {
  spacing: 7,            // px between sampled points along each thread
  minLen: 5,             // shortest bar (px)
  maxLen: 26,            // longest bar (px); longer gaps stay open
  sameThreadGap: 60,     // a thread may bar to itself only between parts this far apart along it
  thin: 0.45,            // bar width in the middle (px)
  thick: 1.95            // extra width at the ends (px)
};

// Wandering threads.
const WANDER_RULES = {
  countBase: 1.2,        // threads per sound at full randomness...
  countNoise: 2.0,       // ...plus this many for noisy sounds
  countDuration: 1.5,    // ...plus this many for long sounds
  maxPerSound: 5,
  stepLong: 24,          // low pitch  -> long spans
  stepShort: 12,         // high pitch -> tight spans
  wobbleMin: 0.10,       // heading wobble (radians)
  wobbleMax: 0.60,
  avoidCalm: 1.2,        // how hard threads steer around motifs (low randomness)...
  avoidWild: 0.8,        // ...and at high randomness (still mostly around)
  tieChance: 0.4,        // chance a thread ties on to a motif after crossing the blank area
  gapMin: 14,            // threads aim for gaps this far from motifs...
  gapBest: 38,           // ...ideally this far...
  gapMax: 80,            // ...but no further (the open canvas is left for motifs)
  style: "wander",       // "wander" (steered free paths) or "lissajous" (3D Lissajous threads)
  lissRatios: [          // frequency ratios x:y:z, simplest first; the sound picks one
    [1, 2, 3], [2, 3, 4], [1, 3, 5], [3, 2, 5], [3, 4, 5], [4, 5, 7], [5, 4, 7], [5, 6, 9]
  ],
  lissSide: 18,          // sideways swing (px) at full loudness
  lissForwardMax: 34,    // largest forward swing (px)
  minWavelength: 42,     // shortest swing along a thread (px)
  lissLoopiness: 1.15,   // >1 makes the forward swing fold back into loops
  knotMin: 14,           // radius range of the closed knot at a free end
  knotMax: 46,
  depthDeadband: 0.12,   // depth near 0 keeps the previous over/under, so it doesn't flicker
  loopDrift: 0.45,       // how far a loop travels forward (lower = tighter loop)
  maxSteps: 90,
  weightMin: 0.6,        // quiet thread width (px)
  weightMax: 2.4,        // loud thread width (px)
  gap: 1.3,              // black gap each side of a thread that passes over
  sampleSpacing: 3
};

// ---------------------------------------------------------------------------
// 1. STATE
// ---------------------------------------------------------------------------

let audioContext = null;
let analyser = null;
let micStream = null;
let audioSource = null;
let waveform = null;
let spectrum = null;
let prevSpectrum = null;   // last frame's spectrum, for onsets (spectral flux)
let yinBuffer = null;
let decimBuffer = null;
let micEnabled = false;
let measuredFloor = 0.002;   // room noise measured when listening started

let currentEvent = null;
let lastSoundStart = 0;
let lastPitchCheck = 0;
let cachedPitch = 0;
let noiseFloor = 0.003;
let calibrateUntil = 0;
let calibrationSamples = null;

let soundHistory = [];
// Live sound monitor (under the buttons): a scrolling sound-wave history of
// level, pitch, brightness, noisiness and layers, plus the raw waveform.
let monitorCanvas = null;
let monitorCtx = null;
let monitorHist = [];      // one entry per frame, newest last
let monitorPlay = [];      // frames of TEST sounds waiting to be shown
let liveNow = null;        // this frame's live values from the microphone
let liveWave = null;
let hoverPid = null;       // motif to outline while its record is hovered       // this frame's waveform (microphone or test)
let statusText = "Press Start listening, or try a TEST sound";
let demoTimer = null;

// lace
let GRID_W = Math.ceil(CANVAS_W / LACE_RULES.grid);
let GRID_H = Math.ceil(CANVAS_H / LACE_RULES.grid);

// The lace fills the width of #stage, with a height in proportion. Decided
// once, when the page loads; reload the page after resizing the window to refit.
const CANVAS_MIN_W = 320;
const CANVAS_MAX_W = 4000;
// On a computer, a tablet held sideways or any wide window, the whole page
// fits on one screen: the lace gets the height left over once the header and
// the two panels underneath (PANEL_MIN_H at least) have their room.
const PANEL_MIN_H = 160;
function isWideScreen() { return window.innerWidth >= 1000 && window.innerWidth > window.innerHeight; }
// On phones the lace is drawn on a larger canvas and shown scaled down
// (LACE_ZOOM), so every motif looks smaller and about two and a half times as
// many fit. UI_SCALE keeps the counters and overlays the same size on screen.
const PHONE_ZOOM = 0.62;
let LACE_ZOOM = 1;
let UI_SCALE = 1;
function fitCanvasToWindow() {
  const stage = document.getElementById("stage");
  const shown = stage ? stage.clientWidth : (window.innerWidth || 1100) - 32;   // width on screen
  const phone = window.innerWidth < 700;
  LACE_ZOOM = phone ? PHONE_ZOOM : 1;
  UI_SCALE = 1 / LACE_ZOOM;
  CANVAS_W = Math.round(clampv(shown, CANVAS_MIN_W, CANVAS_MAX_W) * UI_SCALE);
  // when the lace runs edge to edge, the counters under it line up with the page margins
  const page = document.querySelector(".page");
  const pad = page ? parseFloat(getComputedStyle(page).paddingLeft) || 0 : 0;
  FOOTER_INSET = (stage && stage.getBoundingClientRect().left < 2 ? Math.max(18, pad) : 18) * UI_SCALE;
  FOOTER_H = Math.round((shown < 600 ? 64 : shown < 1100 ? 40 : 24) * UI_SCALE);
  let shownH;
  if (isWideScreen() && stage) {
    // computers and tablets held sideways: fit the whole page on one screen
    const topY = stage.getBoundingClientRect().top + window.scrollY;
    const heads = [...document.querySelectorAll(".records .section-head, .monitor .section-head")]
      .reduce((m, el) => Math.max(m, el.offsetHeight), 0);
    const panel = Math.max(PANEL_MIN_H, Math.round(window.innerHeight * 0.2));
    const below = PANEL_GAP_TOP + heads + 8 + panel + PAGE_BOTTOM_GAP;
    shownH = clampv(window.innerHeight - topY - below - FOOTER_H, 240, shown * 0.45);
  } else if (phone) {
    // phones: 1.4 x the earlier height
    shownH = clampv(shown * 0.33, 300, 760) * 1.4;
  } else {
    // tablets held upright: close to square
    shownH = shown * 0.9;
  }
  CANVAS_H = Math.round(shownH * UI_SCALE);
  GRID_W = Math.ceil(CANVAS_W / LACE_RULES.grid);
  GRID_H = Math.ceil(CANVAS_H / LACE_RULES.grid);
}
const CORD_HASH = 20;

let underCanvas, underCtx;   // wandering threads that pass under motifs
let threadCanvas, threadCtx; // motifs
let overCanvas, overCtx;     // wandering threads that pass over
let soundClock = 0;          // seconds, advanced by each sound's interval
let recentTimes = [];
let currentRandomness = 0;

let clearField;          // distance (px) from each grid cell to the nearest motif
let threadField;         // distance (px) from each grid cell to the nearest wandering thread
let patches = [];
let patchParent = [];
let cordHash = new Map();
let drawQueue = [];
let drawLog = [];          // every drawing step since the last reset
let saveJob = null;        // a large PNG being redrawn, a few steps per frame
const SAVE_SCALE = 1.5;      // Save PNG redraws the lace this many times larger
let queueHead = 0;
let lastPatch = null;
let lastInterval = 0;
let laceStats = { threads: 0, brides: 0, wanderers: 0, rungs: 0, tethers: 0 };
let filledCache = { frame: -999, value: 0 };
let threadPts = [];
let threadHash = new Map();
let strandCounter = 0;
let keepOut = [];        // whisper fans: circles that wandering threads stay out of
let whisperRings = [];   // rings of earlier whisper fans, for tether threads
let pendingTethers = []; // whisper rings still waiting for something to tie to
let placingFill = "";    // fill of the motif being placed

// ---------------------------------------------------------------------------
// 2. SETUP AND DRAW
// ---------------------------------------------------------------------------

function setup() {
  fitCanvasToWindow();
  const cnv = createCanvas(CANVAS_W, CANVAS_H + FOOTER_H);
  if (document.getElementById("stage")) cnv.parent("stage");
  pixelDensity(1);
  textFont(UI_FONT);

  makeLayers();
  resetLaceState();
  createInterface();
  lastFitKey = screenKey();
  sizeLaceOnScreen();
  window.addEventListener("resize", onWindowResized);
  window.addEventListener("orientationchange", onWindowResized);
}

function makeLayers() {
  underCanvas = makeLayer();
  threadCanvas = makeLayer();
  overCanvas = makeLayer();
  underCtx = underCanvas.getContext("2d");
  threadCtx = threadCanvas.getContext("2d");
  overCtx = overCanvas.getContext("2d");
}

// Rebuild the lace area for the current window size (clears the lace).
function refitLace() {
  refitPending = false;
  lastFitKey = screenKey();
  fitCanvasToWindow();
  resizeCanvas(CANVAS_W, CANVAS_H + FOOTER_H);
  makeLayers();
  resetLaceState();
  sizeLaceOnScreen();
  fitHistoryBox();
}

// When the window changes size (or a tablet / phone is turned):
//  - if the lace is still empty, it is simply rebuilt for the new size;
//  - otherwise the lace already drawn is kept and scaled to fit the new
//    layout, and Reset rebuilds it at the new size.
let resizeTimer = null;
let refitPending = false;   // the window changed shape while lace was on it
let lastFitKey = "";
function screenKey() {
  return [isWideScreen(), window.innerWidth < 700, window.innerWidth >= 1000].join(",");
}
function onWindowResized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (patches.length === 0 && !saveJob) {
      refitLace();
    } else {
      sizeLaceOnScreen();
      fitHistoryBox();
      refitPending = screenKey() !== lastFitKey;
      setStatus(statusText);
    }
  }, 250);
}

// Show the lace canvas at the size the current layout wants, keeping its
// proportions (black bars fill any spare room).
function sizeLaceOnScreen() {
  const cnv = document.querySelector("#stage canvas");
  const stage = document.getElementById("stage");
  if (!cnv || !stage) return;
  lastFitKey = lastFitKey || screenKey();
  const w = stage.clientWidth;
  let h = w * (height / width);
  if (isWideScreen()) {
    const topY = stage.getBoundingClientRect().top + window.scrollY;
    const heads = [...document.querySelectorAll(".records .section-head, .monitor .section-head")]
      .reduce((m, el) => Math.max(m, el.offsetHeight), 0);
    const panel = Math.max(PANEL_MIN_H, Math.round(window.innerHeight * 0.2));
    const room = window.innerHeight - topY - (PANEL_GAP_TOP + heads + 8 + panel + PAGE_BOTTOM_GAP);
    h = Math.max(200, Math.min(h, room));
  }
  cnv.style.setProperty("width", w + "px", "important");
  cnv.style.setProperty("height", Math.round(h) + "px", "important");
}

function draw() {
  background(PAPER[0], PAPER[1], PAPER[2]);

  liveNow = null;
  liveWave = null;
  if (micEnabled && analyser) analyseAudio();
  updateMonitor();

  processDrawQueue();
  if (saveJob) stepSaveJob();

  drawingContext.drawImage(underCanvas, 0, 0);
  drawStitching(0);
  drawingContext.drawImage(threadCanvas, 0, 0);
  drawStitching(1);
  drawingContext.drawImage(overCanvas, 0, 0);
  drawStitching(2);

  drawHoverOutline();
  drawLiveIndicator();
  drawCanvasInformation();
}

// While the pointer is on a record, outline its motif on the lace.
function drawHoverOutline() {
  if (hoverPid === null) return;
  const pt = patches.find(q => q.id === hoverPid);
  if (!pt) return;
  const ctx = drawingContext;
  const pulse = 0.55 + 0.45 * Math.sin(frameCount * 0.15);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.setLineDash([7 * UI_SCALE, 5 * UI_SCALE]);
  ctx.lineDashOffset = -frameCount * 0.6;
  ctx.lineWidth = 2.5 * UI_SCALE;
  ctx.strokeStyle = "rgba(255,90,60," + (0.6 + 0.4 * pulse).toFixed(2) + ")";
  ctx.beginPath();
  const grow = 6 * UI_SCALE;
  pt.pts.forEach((q, i) => {
    const x = q.x + pt.nrm[i].x * grow;
    const y = q.y + pt.nrm[i].y * grow;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function makeLayer() {
  const c = document.createElement("canvas");
  c.width = CANVAS_W;
  c.height = CANVAS_H;
  return c;
}

// ---------------------------------------------------------------------------
// 3. INTERFACE
// ---------------------------------------------------------------------------

// The page (index.html) already holds the buttons, the records list and the
// monitor canvas; here they are wired up.
const UI_FONT = "Schibsted Grotesk, Helvetica, Arial, sans-serif";
const LEGEND_ORDER = ["hum", "clap", "whisper", "voice", "mix"];

function createInterface() {
  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  };
  on("btn-start", startMicrophone);
  on("btn-stop", () => {
    stopMicrophone();
    const b = document.getElementById("btn-stop");
    b.classList.add("is-pressed");
    setTimeout(() => b.classList.remove("is-pressed"), 350);
  });
  on("btn-reset", resetLace);
  on("btn-save", savePiece);
  on("btn-burst", runBurst);
  on("btn-demo", runDemo);
  document.querySelectorAll("[data-test]").forEach(b => {
    b.addEventListener("click", () => testSound(b.dataset.test));
    b.querySelector(".label").textContent = kindName(b.dataset.test).replace(/\b\w/g, ch => ch.toUpperCase());
    // filled with the kind's colour; dark text on the light colours, white on the dark ones
    const col = KIND_COLOURS[b.dataset.test];
    const rgb = [1, 3, 5].map(i => parseInt(col.substr(i, 2), 16));
    const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    b.style.background = col;
    b.style.borderColor = col;
    b.style.color = lum > 0.6 ? "#1d1d1b" : "#ffffff";
  });

  const legend = document.getElementById("legend");
  if (legend) {
    legend.innerHTML = LEGEND_ORDER.map(k =>
      "<span class='key'><i style='background:" + KIND_COLOURS[k] + "'></i>" + kindName(k) + "</span>").join("");
  }

  monitorCanvas = document.getElementById("monitor");
  if (monitorCanvas) monitorCtx = monitorCanvas.getContext("2d");
  setStatus(statusText);
  window.addEventListener("resize", () => fitHistoryBox());
  window.addEventListener("load", () => fitHistoryBox());
  // coming back to the page: wake the audio up again and measure the room afresh
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && micEnabled && audioContext) {
      audioContext.resume();
      calibrateUntil = millis() + AUDIO_RULES.calibrateMs;
      calibrationSamples = [];
    }
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitHistoryBox());
  fitHistoryBox();
  drawMonitor();
  updateMicButtons();
}

// START is light until the microphone is on, then black; STOP turns black
// while it is pressed and START goes light again.
function updateMicButtons() {
  const b = document.getElementById("btn-start");
  if (b) b.classList.toggle("is-on", micEnabled);
}

// Everything fits in one screen: the record list and the live sound monitor
// both stretch down to the bottom of the window (the list scrolls inside).
const PAGE_BOTTOM_GAP = 16;   // space under the panels
const PANEL_GAP_TOP = 18;     // space between the lace and the panels (see style.css)
// Size the monitor canvas in CSS pixels, drawn at the screen's pixel density.
function sizeMonitor(w, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (monitorCanvas.dpr === dpr && monitorCanvas.width === Math.round(w * dpr) && monitorCanvas.height === Math.round(h * dpr)) return;
  monitorCanvas.dpr = dpr;
  monitorCanvas.width = Math.round(w * dpr);
  monitorCanvas.height = Math.round(h * dpr);
  monitorCanvas.style.width = w + "px";
  monitorCanvas.style.height = h + "px";
  drawMonitor();
}

function fitHistoryBox(extraCut) {
  const cut = PAGE_BOTTOM_GAP + (extraCut || 0);
  const hbox = document.getElementById("history");
  const wide = isWideScreen();   // on phones and tall screens the page just scrolls
  if (!wide) {
    if (hbox) {
      hbox.style.height = "360px";
      hbox.style.maxHeight = "360px";
    }
    if (monitorCanvas) {
      sizeMonitor(Math.floor(monitorCanvas.parentElement.getBoundingClientRect().width), 260);
    }
    return;
  }
  // both panels end on the same line at the bottom of the window
  const bottomY = window.innerHeight - cut;
  if (hbox) {
    const topY = hbox.getBoundingClientRect().top + window.scrollY;
    const hh = Math.max(120, Math.round(bottomY - topY));
    hbox.style.maxHeight = hh + "px";
    hbox.style.height = hh + "px";
  }
  if (monitorCanvas) {
    const topY = monitorCanvas.getBoundingClientRect().top + window.scrollY;
    const h = Math.round(clampv(bottomY - topY, 140, 900));
    // as wide as its column
    const w = Math.max(320, Math.floor(monitorCanvas.parentElement.getBoundingClientRect().width));
    sizeMonitor(w, h);
  }
  // whatever still spills past the bottom (margins, padding) is taken off once
  if (!extraCut) {
    const spill = document.documentElement.scrollHeight - window.innerHeight;
    if (spill > 0 && spill < 200) fitHistoryBox(spill);
  }
}

// Colours for the mix bars in the records (interface only, not the lace).
const KIND_COLOURS = { hum: "#2a2f7d", clap: "#f0462a", whisper: "#f5a9bd", voice: "#f4e21c", mix: "#8f80cf" };

function setStatus(msg) {
  statusText = msg;
  const s = select("#status");
  if (s) s.html(statusText + (refitPending ? " &middot; <b>screen changed: press reset to refit the lace</b>" : ""));
}

// (kept for older calls; the monitor now shows the level)
function updateLevelBar(rms) {}

// ---------------------------------------------------------------------------
// 4. LIVE SOUND MONITOR
// ---------------------------------------------------------------------------

const MONITOR = {
  ink: "#1d1d1b", soft: "#8f8e89", faint: "#d6d5cf", bg: "rgba(246,245,241,0.95)", box: "rgba(232,231,226,0.82)", accent: "#000000",
  history: 420          // frames kept (~7 s at 60 fps)
};

function noteName(hz) {
  if (!(hz > 0)) return "";
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const m = Math.round(69 + 12 * Math.log2(hz / 440));
  return names[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

// One entry per frame: the microphone if it is on, otherwise a TEST sound
// being played back, otherwise nothing (the picture holds still).
function updateMonitor() {
  let e = null;
  if (liveNow) {
    e = liveNow;
  } else if (monitorPlay.length) {
    const f = monitorPlay.shift();
    e = { rms: f.rms, pitch: f.pitch || 0, centroid: f.centroid || 0, flatness: f.flatness || 0,
      foreign: f.foreign || 0, active: true, thr: currentThreshold(), test: true, tag: f.tag || null };
    // a stand-in waveform: a tone at the pitch, noise for the unpitched part
    const n = 512;
    if (!liveWave || liveWave.length !== n) liveWave = new Float32Array(n);
    const amp = Math.min(0.9, e.rms * 1.41);
    const noiseMix = clamp01(e.flatness * 2.5);
    const ph = frameCount * 0.37;
    for (let i = 0; i < n; i++) {
      const tone = e.pitch > 0 ? Math.sin(ph + 2 * Math.PI * e.pitch * i / 22050) +
        0.35 * Math.sin(2 * (ph + 2 * Math.PI * e.pitch * i / 22050)) : 0;
      liveWave[i] = amp * ((1 - noiseMix) * tone * 0.8 + noiseMix * (Math.random() * 2 - 1));
    }
  } else if (monitorHist.length && monitorHist[monitorHist.length - 1].test) {
    // a TEST sound just ended: one quiet frame so the status updates
    e = { rms: 0, pitch: 0, centroid: 0, flatness: 0, foreign: 0, active: false, thr: currentThreshold() };
    liveWave = null;
  } else if (!micEnabled) {
    return;
  }
  if (e) {
    monitorHist.push(e);
    if (monitorHist.length > MONITOR.history) monitorHist.shift();
  }
  drawMonitor();
}

function drawMonitor() {
  const ctx = monitorCtx;
  if (!ctx) return;
  const dpr = monitorCanvas.dpr || 1;
  const W = monitorCanvas.width / dpr;
  const H = monitorCanvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);   // see-through, so the page background shows
  ctx.font = "8px " + UI_FONT;
  ctx.textBaseline = "top";

  // --- waveform (oscilloscope) on the left ---
  const ox = 8, oy = 8, ow = W < 600 ? 0 : Math.min(170, Math.round(W * 0.22));   // a small inset inside the panel
  const oh = Math.max(110, H - 40);   // the monitor stretches with the window
  ctx.fillStyle = MONITOR.box;
  ctx.fillRect(ox, oy, ow, oh);
  ctx.strokeStyle = MONITOR.faint;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox, oy + oh / 2);
  ctx.lineTo(ox + ow, oy + oh / 2);
  ctx.stroke();
  if (liveWave) {
    const n = liveWave.length;
    let peak = 0.02;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(liveWave[i]));
    const g = Math.min(1 / peak, 40) * 0.45 * oh;   // auto-gain, so quiet sounds still show
    ctx.strokeStyle = MONITOR.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const stepN = Math.max(1, Math.floor(n / ow));
    for (let x = 0; x < ow; x++) {
      const v = liveWave[Math.min(n - 1, x * stepN)];
      const y = oy + oh / 2 - v * g;
      if (x) ctx.lineTo(ox + x, y);
      else ctx.moveTo(ox + x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = MONITOR.soft;
  if (ow) ctx.fillText("WAVEFORM", ox + 4, oy + 3);

  // --- scrolling traces on the right ---
  const labelW = W < 600 ? 50 : 54;
  const valueW = W < 600 ? 44 : 56;
  const hx = ox + (ow ? ow + 12 : 0) + labelW;
  const hw = W - hx - 8 - valueW;
  const hist = monitorHist;
  const N = MONITOR.history;
  const xAt = i => hx + hw - (hist.length - 1 - i) * (hw / (N - 1));
  const dbOf = r => clamp01((20 * Math.log10(r + 1e-9) + 70) / 70);

  // row heights share the waveform's height: LEVEL gets the most
  const share = [2.6, 1, 1, 1, 0.8];
  const unit = (oh - 4 * 3) / share.reduce((m, v) => m + v, 0);
  const rows = ["LEVEL", "PITCH", "BRIGHTNESS", "NOISINESS", "LAYERS"]
    .map((n, i) => ({ name: n, h: Math.round(share[i] * unit) }));
  let y = oy;
  for (const r of rows) {
    r.y = y;
    ctx.fillStyle = MONITOR.box;
    ctx.fillRect(hx, y, hw, r.h);
    y += r.h + 3;
  }

  // shading where a sound is being captured
  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let i = 0; i < hist.length; i++) {
    if (!hist[i].active) continue;
    ctx.fillRect(xAt(i) - 0.6, oy, hw / (N - 1) + 1.2, y - oy - 3);
  }

  // LEVEL: a mirrored sound-wave envelope, with the trigger level dashed
  const L = rows[0];
  const mid = L.y + L.h / 2;
  if (hist.length > 1) {
    ctx.fillStyle = "#3a3a3a";
    ctx.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const a = dbOf(hist[i].rms) * (L.h / 2 - 1);
      if (i) ctx.lineTo(xAt(i), mid - a);
      else ctx.moveTo(xAt(i), mid - a);
    }
    for (let i = hist.length - 1; i >= 0; i--) ctx.lineTo(xAt(i), mid + dbOf(hist[i].rms) * (L.h / 2 - 1));
    ctx.closePath();
    ctx.fill();
    const thr = hist[hist.length - 1].thr;
    if (thr) {
      const ta = dbOf(thr) * (L.h / 2 - 1);
      ctx.strokeStyle = "#c04030";
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, mid - ta);
      ctx.lineTo(hx + hw, mid - ta);
      ctx.moveTo(hx, mid + ta);
      ctx.lineTo(hx + hw, mid + ta);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // a line trace; gaps where the value is missing (e.g. no pitch)
  const trace = (row, val) => {
    ctx.strokeStyle = MONITOR.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < hist.length; i++) {
      const v = val(hist[i]);
      if (v === null) {
        pen = false;
        continue;
      }
      const yy = row.y + row.h - 2 - clamp01(v) * (row.h - 4);
      if (pen) ctx.lineTo(xAt(i), yy);
      else ctx.moveTo(xAt(i), yy);
      pen = true;
    }
    ctx.stroke();
  };
  const logN = (v, a, b) => clamp01(Math.log(v / a) / Math.log(b / a));
  trace(rows[1], e => (e.pitch > 0 ? logN(e.pitch, 60, 1000) : null));
  trace(rows[2], e => (e.rms > 0.0005 && e.centroid > 0 ? logN(e.centroid, 150, 8000) : null));
  trace(rows[3], e => (e.rms > 0.0005 ? clamp01(e.flatness * 2.5) : null));
  ctx.fillStyle = MONITOR.ink;
  for (let i = 0; i < hist.length; i++) {
    const f = hist[i].foreign;
    if (f > 0) {
      const hh = Math.min(1, f / 4) * (rows[4].h - 2);
      ctx.fillRect(xAt(i), rows[4].y + rows[4].h - 1 - hh, Math.max(1, hw / (N - 1)), hh);
    }
  }

  // the name of each sound at the start of its stretch
  ctx.textBaseline = "top";
  const tagIdx = [];
  for (let i = 0; i < hist.length; i++) if (hist[i].tag) tagIdx.push(i);
  tagIdx.forEach((i, n) => {
    const tg = hist[i].tag;
    const x = Math.max(hx, xAt(i));
    const room = (n + 1 < tagIdx.length ? xAt(tagIdx[n + 1]) : hx + hw) - x;
    const tw = Math.min(ctx.measureText(tg).width + 6, room - 1);
    if (tw < 4) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, L.y, tw, y - L.y);
    ctx.clip();
    ctx.fillStyle = MONITOR.bg;
    ctx.fillRect(x, L.y + 1, tw, 10);
    ctx.strokeStyle = MONITOR.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, L.y);
    ctx.lineTo(x + 0.5, y - 3);
    ctx.stroke();
    ctx.fillStyle = MONITOR.ink;
    ctx.fillText(tg, x + 3, L.y + 1.5);
    ctx.restore();
  });

  // labels and current values
  const last = hist.length ? hist[hist.length - 1] : null;
  const fmtHz = v => (v >= 1000 ? (v / 1000).toFixed(1) + " kHz" : Math.round(v) + " Hz");
  const vals = last ? [
    last.rms > 1e-5 ? Math.round(20 * Math.log10(last.rms)) + " dB" : "-",
    last.pitch > 0 ? fmtHz(last.pitch) + " " + noteName(last.pitch) : "-",
    last.centroid > 0 && last.rms > 0.0005 ? fmtHz(last.centroid) : "-",
    last.rms > 0.0005 ? Math.round(clamp01(last.flatness * 2.5) * 100) + "%" : "-",
    String(last.foreign || 0)
  ] : ["-", "-", "-", "-", "-"];
  ctx.textBaseline = "middle";
  rows.forEach((r, i) => {
    ctx.fillStyle = MONITOR.soft;
    ctx.fillText(r.name, hx - labelW, r.y + r.h / 2);
    ctx.fillStyle = MONITOR.ink;
    ctx.fillText(vals[i], hx + hw + 8, r.y + r.h / 2);
  });
  ctx.textBaseline = "top";

  // status line
  let state;
  if (!micEnabled && !monitorPlay.length && !(last && last.test)) state = "microphone off - press Start listening (TEST sounds also show here)";
  else if (last && last.test) state = "playing a TEST sound (an imitation, not real audio)";
  else if (calibrationSamples) state = "measuring room noise";
  else if (currentEvent) state = "capturing a sound: " + ((millis() - currentEvent.start) / 1000).toFixed(1) + " s";
  else state = "listening (dashed line = trigger level)";
  ctx.fillStyle = MONITOR.ink;
  ctx.fillText(state, ox, oy + oh + 6);
  ctx.fillStyle = MONITOR.soft;
  const keyText = "brightness = spectral centre · noisiness = spectral flatness · layers = extra voices / notes";
  ctx.fillText(keyText, ox, oy + oh + 18);
}

// ---------------------------------------------------------------------------
// 5. MICROPHONE
// ---------------------------------------------------------------------------

async function startMicrophone() {
  if (micEnabled) return;
  stopMicrophone(true);   // clear anything left from a previous session

  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();

    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    audioSource = audioContext.createMediaStreamSource(micStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = AUDIO_RULES.fftSize;
    analyser.smoothingTimeConstant = 0.2;
    audioSource.connect(analyser);

    waveform = new Float32Array(analyser.fftSize);
    spectrum = new Float32Array(analyser.frequencyBinCount);
    yinBuffer = new Float32Array(analyser.fftSize);

    calibrateUntil = millis() + AUDIO_RULES.calibrateMs;
    calibrationSamples = [];
    micEnabled = true;
    updateMicButtons();
    setStatus("Measuring room noise, stay quiet for a moment");
  } catch (err) {
    setStatus("Microphone error: " + err.message);
    console.error(err);
  }
}

function stopMicrophone(quiet) {
  if (currentEvent && !quiet) finishSoundEvent();
  micEnabled = false;
  updateMicButtons();

  if (micStream) {
    micStream.getTracks().forEach(track => track.stop());
    micStream = null;
  }
  if (audioSource) {
    try { audioSource.disconnect(); } catch (e) {}
    audioSource = null;
  }
  if (audioContext) {
    const old = audioContext;
    audioContext = null;
    old.close();
  }

  analyser = null;
  currentEvent = null;
  if (quiet === true) return;
  setStatus("Microphone stopped");
  updateLevelBar(0);
}

function currentThreshold() {
  return Math.max(AUDIO_RULES.minThreshold, noiseFloor * AUDIO_RULES.floorMultiplier);
}

// ---------------------------------------------------------------------------
// 6. AUDIO ANALYSIS (per frame)
// ---------------------------------------------------------------------------

function analyseAudio() {
  if (audioContext && audioContext.state === "suspended") audioContext.resume();
  analyser.getFloatTimeDomainData(waveform);
  const now = millis();

  let sumSq = 0;
  for (let i = 0; i < waveform.length; i++) sumSq += waveform[i] * waveform[i];
  const rms = Math.sqrt(sumSq / waveform.length);
  updateLevelBar(rms);
  liveWave = waveform;
  liveNow = { rms: rms, pitch: 0, centroid: 0, flatness: 0, foreign: 0, active: false, thr: currentThreshold() };

  // Measure the room first, so the trigger level suits the space.
  if (now < calibrateUntil) {
    calibrationSamples.push(rms);
    return;
  }
  if (calibrationSamples) {
    // the quieter quarter of the samples, so a voice during the measuring
    // doesn't set the trigger level too high
    const sorted = calibrationSamples.slice().sort((a, b) => a - b);
    noiseFloor = Math.max(0.0012, sorted[Math.floor(sorted.length * 0.25)] || 0.002);
    measuredFloor = noiseFloor;
    calibrationSamples = null;
    setStatus("Listening (trigger level " + currentThreshold().toFixed(4) + ")");
  }

  const threshold = currentThreshold();
  const isLoud = rms > threshold;

  // Follow the room noise while nothing is happening: quickly when the room
  // gets quieter, very slowly when it gets louder, and only from sounds well
  // under the trigger, so soft talking can't keep raising the trigger level
  // (which used to make the mic seem deaf until the page was reloaded).
  if (!currentEvent && !isLoud) {
    if (rms < noiseFloor) noiseFloor = noiseFloor * 0.98 + rms * 0.02;
    else if (rms < threshold * 0.6) noiseFloor = noiseFloor * 0.999 + rms * 0.001;
    noiseFloor = Math.min(noiseFloor, measuredFloor * AUDIO_RULES.floorCreep);
  }
  liveNow.thr = threshold;

  // Spectrum: brightness, noisiness, how many bins are active (100 Hz - 8 kHz).
  analyser.getFloatFrequencyData(spectrum);
  const sr = audioContext.sampleRate;
  const binHz = sr / analyser.fftSize;
  const lo = Math.max(1, Math.floor(100 / binHz));
  const hi = Math.min(spectrum.length - 1, Math.ceil(8000 / binHz));

  let total = 0;
  let weighted = 0;
  let logSum = 0;
  let count = 0;
  let bins = 0;

  for (let i = lo; i <= hi; i++) {
    const db = spectrum[i];
    if (!isFinite(db)) continue;
    const e = Math.pow(10, db / 10);
    total += e;
    weighted += i * binHz * e;
    logSum += Math.log(e + 1e-20);
    count++;
    if (db > -70) bins++;
  }

  // Energy in three bands (for telling the layers of music apart) and the
  // onset strength: how much the spectrum jumped up since the last frame.
  const bandAt = (f1, f2) => {
    let sum = 0;
    const a = Math.max(1, Math.floor(f1 / binHz));
    const b = Math.min(spectrum.length - 1, Math.ceil(f2 / binHz));
    for (let i = a; i <= b; i++) if (isFinite(spectrum[i])) sum += Math.pow(10, spectrum[i] / 10);
    return sum;
  };
  const bandLow = bandAt(40, 250);
  const bandMid = bandAt(250, 2500);
  const bandHigh = bandAt(4000, Math.min(12000, sr / 2 - binHz));
  const bandVoice = bandAt(300, 3400);
  let flux = 0;
  if (prevSpectrum) {
    for (let i = lo; i <= hi; i++) {
      const d = spectrum[i] - prevSpectrum[i];
      if (isFinite(d) && d > 0) flux += d;
    }
    flux /= Math.max(1, hi - lo + 1);
  }
  if (!prevSpectrum) prevSpectrum = new Float32Array(spectrum.length);
  prevSpectrum.set(spectrum);

  const centroid = total > 0 ? weighted / total : 0;
  const flatness = (count > 0 && total > 0)
    ? Math.exp(logSum / count) / (total / count)
    : 0;

  if (isLoud && now - lastPitchCheck > AUDIO_RULES.pitchEveryMs) {
    cachedPitch = estimatePitch(waveform, sr);
    lastPitchCheck = now;
  }

  const foreign = isLoud ? countForeignPeaks(binHz, lo, Math.min(hi, Math.floor(5000 / binHz))) : 0;
  liveNow.centroid = centroid;
  liveNow.flatness = flatness;
  liveNow.pitch = isLoud ? cachedPitch : 0;
  liveNow.foreign = foreign;
  liveNow.active = !!currentEvent || isLoud;
  if (!isLoud && !currentEvent) return;

  if (isLoud) {
    if (!currentEvent) {
      currentEvent = { start: now, lastLoud: now, threshold: threshold, frameList: [] };
      cachedPitch = estimatePitch(waveform, sr);
      lastPitchCheck = now;
    }
    currentEvent.lastLoud = now;
    currentEvent.frameList.push({
      t: now, rms: rms, pitch: cachedPitch,
      centroid: centroid, flatness: flatness, bins: bins, foreign: foreign,
      bandLow: bandLow, bandMid: bandMid, bandHigh: bandHigh, bandVoice: bandVoice, flux: flux
    });
    if ((now - currentEvent.start) / 1000 >= AUDIO_RULES.maxEventSeconds) {
      finishSoundEvent();
    }
  } else if (now - currentEvent.lastLoud > AUDIO_RULES.silenceMs) {
    finishSoundEvent();
  }
}

// Spectral peaks that are not harmonics of the current pitch: a second voice,
// a chord, an instrument under the voice. Unpitched frames count none.
function countForeignPeaks(binHz, lo, hi) {
  if (cachedPitch <= 0) return 0;
  let foreign = 0;
  for (let i = lo + 3; i < hi - 3; i++) {
    const db = spectrum[i];
    if (db < -62 || !(db >= spectrum[i - 1] && db > spectrum[i + 1])) continue;
    if (db - Math.min(spectrum[i - 3], spectrum[i + 3]) < 12) continue;
    const h = (i * binHz) / cachedPitch;
    const n = Math.max(1, Math.round(h));
    if (Math.abs(1200 * Math.log2(h / n)) > CHAOS_RULES.foreignCents) foreign++;
  }
  return Math.min(foreign, 8);
}

// ---------------------------------------------------------------------------
// 7. PITCH (YIN). Finds the fundamental, not a harmonic, so a hum at 140 Hz
//    reads as 140 Hz rather than 800-1000 Hz.
// ---------------------------------------------------------------------------

function estimatePitch(buf, srIn) {
  // Average pairs of samples: half the rate, a quarter of the work.
  const half = buf.length >> 1;
  if (!decimBuffer || decimBuffer.length !== half) decimBuffer = new Float32Array(half);
  if (!yinBuffer || yinBuffer.length < half) yinBuffer = new Float32Array(half);
  for (let i = 0; i < half; i++) decimBuffer[i] = 0.5 * (buf[2 * i] + buf[2 * i + 1]);
  buf = decimBuffer;
  const sr = srIn / 2;

  const W = Math.floor(buf.length / 2);
  const tauMin = Math.max(2, Math.floor(sr / AUDIO_RULES.pitchMaxHz));
  const tauMax = Math.min(W - 1, Math.floor(sr / AUDIO_RULES.pitchMinHz));
  const d = yinBuffer;

  d[0] = 1;
  let running = 0;

  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const delta = buf[i] - buf[i + tau];
      sum += delta * delta;
    }
    running += sum;
    d[tau] = running > 0 ? sum * tau / running : 1;
  }

  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (d[t] < AUDIO_RULES.yinThreshold) {
      while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return 0;

  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const s0 = d[tau - 1];
    const s1 = d[tau];
    const s2 = d[tau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) better = tau + (s2 - s0) / denom;
  }

  return sr / better;
}

// ---------------------------------------------------------------------------
// 8. ONE SOUND -> A DESCRIPTION
// ---------------------------------------------------------------------------

function finishSoundEvent() {
  const e = currentEvent;
  currentEvent = null;
  if (!e || e.frameList.length < 2) return;

  let peak = 0;
  for (const f of e.frameList) peak = Math.max(peak, f.rms);
  if (peak < e.threshold * 1.3) return;

  const rhythm = lastSoundStart > 0 ? (e.start - lastSoundStart) / 1000 : 2;
  lastSoundStart = e.start;

  const c = describeSound(e.frameList, rhythm);
  // Music is heard in its layers: each layer adds its own motif.
  // (talking over a backing track blurs the music verdict, so a clear speech
  // score with some music under it also counts)
  if ((c.musicness > 0.55 || (c.speechScore > 0.45 && c.speechEvidence && c.musicness > 0.2)) && c.heldLine < 0.5) {
    const layers = musicLayers(e.frameList, c);
    layers.forEach((L, i) => addContribution(layerContribution(c, L, i === 0 ? rhythm : 0.3)));
    tagMonitorStretch("Music: " + layers.map(L => L.name).join(" + "));
    return;
  }
  addContribution(c);
  tagMonitorStretch(kindName(c.dominant));
}

// The layers of a piece of music, from the bands and onsets of its frames:
//   bass and pads (sustained low end)   -> Steady tone
//   drums (sharp, noisy onsets)         -> Sharp hit
//   vocals / lead (pitched middle)      -> Vocal
//   texture (sustained highs: cymbals,
//   air, reverb, synth shimmer)         -> Ambient
// Always at least one layer (the music as a whole -> Ambient).
const MUSIC_RULES = {
  bassShare: 0.12,      // low band share of the energy for a bass / pad layer
  drumRate: 0.9,        // sharp onsets per second for a drum layer
  leadPitched: 0.3,     // share of frames with a clear pitch for a vocal / lead layer
  leadMidShare: 0.25,   // middle band share for a vocal / lead layer
  textureShare: 0.03,   // high band share for a texture layer
  speechOver: 0.42,     // speech score (speechClues) for a talking-over-music layer
  maxLayers: 4
};

function musicLayers(frames, c) {
  const n = frames.length;
  let low = 0, mid = 0, high = 0;
  for (const f of frames) {
    low += f.bandLow || 0;
    mid += f.bandMid || 0;
    high += f.bandHigh || 0;
  }
  const tot = low + mid + high || 1;
  const lowShare = low / tot;
  const midShare = mid / tot;
  const highShare = high / tot;
  const steadyBand = bandKey => {
    // share of the frames where this band stays above a third of its average
    const avg = frames.reduce((m, f) => m + (f[bandKey] || 0), 0) / n;
    return frames.filter(f => (f[bandKey] || 0) > avg * 0.33).length / n;
  };

  // drum onsets: a big jump in the spectrum that is noisy or reaches the highs
  const highShareOf = f => (f.bandHigh || 0) / (((f.bandLow || 0) + (f.bandMid || 0) + (f.bandHigh || 0)) || 1);
  const hs = frames.map(highShareOf).sort((a, b) => a - b);
  const highShareMed = hs[Math.floor(n / 2)] || 0;
  const fluxes = frames.map(f => f.flux || 0).slice().sort((a, b) => a - b);
  const fluxMed = fluxes[Math.floor(n / 2)] || 0;
  let onsets = 0;
  let lastT = -1e9;
  frames.forEach((f, i) => {
    const prevHigh = i > 0 ? (frames[i - 1].bandHigh || 0) : 0;
    const sharp = (f.flux || 0) > Math.max(1.2, fluxMed * 2.5);
    // noisy hits (snare, hats, cymbals): the highs spike well above their
    // usual share of the sound; a piano or guitar note onset stays tonal
    const drumlike = f.flatness > 0.1 || (highShareOf(f) > Math.max(0.012, highShareMed * 3) && (f.bandHigh || 0) > prevHigh * 1.5);
    if (sharp && drumlike && f.t - lastT > 120) {
      onsets++;
      lastT = f.t;
    }
  });
  const onsetRate = onsets / Math.max(0.3, c.duration);

  const layers = [];
  if (lowShare > MUSIC_RULES.bassShare && steadyBand("bandLow") > 0.5) {
    layers.push({ kind: "hum", name: "bass & pads", share: lowShare });
  }
  // consonants of someone talking look like small hits, so with talking on
  // top the drums need to be clearly busier
  const talking = c.speechScore > MUSIC_RULES.speechOver && c.speechEvidence;
  if (onsetRate > MUSIC_RULES.drumRate * (talking ? 2 : 1)) {
    layers.push({ kind: "clap", name: "drums", share: Math.min(0.6, 0.15 + onsetRate * 0.08) });
  }
  if (c.speechScore > MUSIC_RULES.speechOver && c.speechEvidence) {
    // someone talking over the music
    layers.push({ kind: "voice", name: "speech", share: Math.max(midShare, 0.4) });
  } else if (c.pitchedFrac > MUSIC_RULES.leadPitched && midShare > MUSIC_RULES.leadMidShare) {
    layers.push({ kind: "voice", name: "vocals / lead", share: midShare });
  }
  if (highShare > MUSIC_RULES.textureShare && steadyBand("bandHigh") > 0.5) {
    layers.push({ kind: "mix", name: "texture", share: highShare });
  }
  if (!layers.length) layers.push({ kind: "mix", name: "music", share: 1 });
  layers.sort((a, b) => b.share - a.share);
  return layers.slice(0, MUSIC_RULES.maxLayers);
}

// One layer of a piece of music as its own contribution.
function layerContribution(c, L, rhythm) {
  const d = Object.assign({}, c);
  d.id = soundHistory.length + 1;
  d.rhythm = rhythm;
  d.weights = {};
  for (const k of KINDS) d.weights[k] = k === L.kind ? 0.75 : 0.25 * (c.weights[k] || 0);
  let sum = 0;
  for (const k of KINDS) sum += d.weights[k];
  for (const k of KINDS) d.weights[k] /= sum;
  d.dominant = L.kind;
  // a louder layer makes a bigger motif
  d.loud = clamp01(c.loud * (0.65 + 0.6 * Math.sqrt(L.share)));
  if (L.kind === "hum") d.pitchN = Math.min(c.pitchN, 0.25);       // low end
  if (L.kind === "clap") {
    d.percussive = true;
    d.durN = Math.min(c.durN, 0.3);
  }
  if (L.kind === "mix") d.noisy = Math.max(c.noisy, 0.6);
  d.layerOf = "music";
  d.layerName = L.name;
  return d;
}

// Put a name on the start of the most recent captured stretch in the monitor.
function tagMonitorStretch(name) {
  let i = monitorHist.length - 1;
  while (i >= 0 && !monitorHist[i].active) i--;
  if (i < 0) return;
  while (i > 0 && monitorHist[i - 1].active) i--;
  monitorHist[i].tag = name;
}

// Is someone talking in this sound, even over music? Three clues:
//  1. syllable rhythm in the voice band (300-3400 Hz), measured against the
//     steady background, so a voice over a backing track still shows: talking
//     rises and falls 3-6 times a second;
//  2. pitch that glides instead of landing on notes: music and singing sit on
//     the semitone grid, talking smears across it;
//  3. consonant bursts: short hissy moments (s, t, f) between voiced ones.
// Returns 0..1, plus the three parts for the records.
const SPEECH_RULES = {
  peakDb: 3,          // a syllable rises at least this far above the background
  minGapMs: 110,      // syllables are at least this far apart
  bgWindow: 15,       // frames either side used for the background level
  hissFlatness: 0.15, // noisiness of a consonant frame
  hissHighShare: 0.08 // share of energy above 4 kHz in a consonant frame
};

function speechClues(frames, duration) {
  const n = frames.length;
  // 1. syllables in the voice band, above a moving background (local minimum)
  const env = frames.map(f => 10 * Math.log10((f.bandVoice || 0) + 1e-12));
  let peaks = 0;
  let lastT = -1e9;
  const peakTimes = [];
  for (let i = 2; i < n - 2; i++) {
    let bg = Infinity;
    for (let q = Math.max(0, i - SPEECH_RULES.bgWindow); q <= Math.min(n - 1, i + SPEECH_RULES.bgWindow); q++) bg = Math.min(bg, env[q]);
    const isPeak = env[i] >= env[i - 1] && env[i] >= env[i + 1] && env[i] >= env[i - 2] && env[i] >= env[i + 2];
    if (isPeak && env[i] - bg > SPEECH_RULES.peakDb && frames[i].t - lastT > SPEECH_RULES.minGapMs) {
      peaks++;
      lastT = frames[i].t;
      peakTimes.push(frames[i].t);
    }
  }
  const syllRate = duration > 0.4 ? peaks / duration : 0;
  const rhythm = smoothstepv(2.0, 3.2, syllRate) * (1 - smoothstepv(8, 11, syllRate));
  // syllables come at uneven intervals; a beat comes at even ones
  let irregular = 0.5;
  if (peakTimes.length >= 4) {
    const gaps = [];
    for (let i = 1; i < peakTimes.length; i++) gaps.push(peakTimes[i] - peakTimes[i - 1]);
    const m = meanOf(gaps);
    const sd = Math.sqrt(meanOf(gaps.map(g => (g - m) * (g - m))));
    irregular = smoothstepv(0.15, 0.35, sd / Math.max(1, m));
  }

  // 2. how tightly the pitches cluster on a semitone grid (tuned to the sound)
  const cents = frames.filter(f => f.pitch > 0).map(f => {
    const m = 12 * Math.log2(f.pitch / 440);
    return (m - Math.round(m)) * 2 * Math.PI;   // position within a semitone, as an angle
  });
  let gliding = 0.3;   // unknown when there is too little pitch: lean towards "not talking"
  if (cents.length >= 12) {
    const cx = meanOf(cents.map(Math.cos));
    const cy = meanOf(cents.map(Math.sin));
    const onGrid = Math.hypot(cx, cy);           // 1 = every pitch on a note, 0 = spread evenly
    gliding = 1 - smoothstepv(0.3, 0.6, onGrid);
  }

  // 3. short hissy bursts next to voiced frames
  let bursts = 0;
  let run = 0;
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    const tot = (f.bandLow || 0) + (f.bandMid || 0) + (f.bandHigh || 0) || 1;
    const hiss = f.pitch <= 0 && f.flatness > SPEECH_RULES.hissFlatness && (f.bandHigh || 0) / tot > SPEECH_RULES.hissHighShare;
    if (hiss) run++;
    else {
      if (run >= 1 && run <= 8) {
        const before = frames.slice(Math.max(0, i - run - 6), i - run).some(g => g.pitch > 0);
        const after = frames.slice(i, Math.min(n, i + 6)).some(g => g.pitch > 0);
        if (before || after) bursts++;
      }
      run = 0;
    }
  }
  const burstRate = duration > 0.4 ? bursts / duration : 0;
  const consonants = smoothstepv(0.4, 1.4, burstRate);

  const score = rhythm * (0.4 + 0.35 * gliding + 0.25 * consonants) * 1.15;
  // over music, a beat or a melody can mimic the syllable rhythm, so talking
  // also needs some speech-only evidence: gliding pitch, consonants, or a
  // syllable rate faster than most beats and tunes
  const evidence = gliding > 0.5 || consonants > 0.3 || syllRate >= 3.4;
  return { score: clamp01(score), syllRate, gliding, burstRate, irregular, evidence };
}

// Count re-attacks (a real dip, then a rise) in a sound; used for the
// syllable rate (talking has several a second).
function reattacksQuick(frameList) {
  const n = frameList.length;
  const sm = frameList.map((f, i) => {
    let sum = 0;
    let cnt = 0;
    for (let q = Math.max(0, i - 2); q <= i; q++) {
      sum += frameList[q].rms;
      cnt++;
    }
    return sum / cnt;
  });
  let count = 0;
  let localPeak = sm[0];
  let dip = sm[0];
  let lastOnset = frameList[0].t;
  for (let i = 1; i < n; i++) {
    const v = sm[i];
    if (v > dip * CHAOS_RULES.reattackRatio && dip < localPeak * 0.55 && frameList[i].t - lastOnset > 120) {
      count++;
      lastOnset = frameList[i].t;
      localPeak = v;
      dip = v;
    } else {
      localPeak = Math.max(localPeak, v);
      dip = Math.min(dip, v);
      if (v > localPeak * 0.9) dip = v;
    }
  }
  return count;
}

function describeSound(frameList, rhythm) {
  const n = frameList.length;
  const t0 = frameList[0].t;
  const duration = (frameList[n - 1].t - t0) / 1000 + 1 / 60;

  let peak = 0;
  let peakIdx = 0;
  for (let i = 0; i < n; i++) {
    if (frameList[i].rms > peak) {
      peak = frameList[i].rms;
      peakIdx = i;
    }
  }

  const attack = (frameList[peakIdx].t - t0) / 1000;
  const tailStart = Math.floor(n * 0.7);
  let tail = 0;
  for (let i = tailStart; i < n; i++) tail += frameList[i].rms;
  tail /= Math.max(1, n - tailStart);
  const decay = tail / peak;

  const peakDb = 20 * Math.log10(peak);
  const loud = clamp01((peakDb - AUDIO_RULES.quietDb) / (AUDIO_RULES.loudDb - AUDIO_RULES.quietDb));

  // Pitch: median, and how steady it is (in semitones).
  const pitched = frameList.filter(f => f.pitch > 0).map(f => f.pitch);
  const pitchedFrac = pitched.length / n;
  let pitch = 0;
  let stability = 0;
  if (pitched.length > 0) {
    const sorted = pitched.slice().sort((a, b) => a - b);
    pitch = sorted[Math.floor(sorted.length / 2)];
    if (pitched.length >= 3) {
      const semis = pitched.map(p => 12 * Math.log2(p / pitch));
      const m = meanOf(semis);
      const sd = Math.sqrt(meanOf(semis.map(v => (v - m) * (v - m))));
      stability = clamp01(1 - sd / 2.5);
    } else {
      stability = 0.3;
    }
  }

  // Loudness-weighted brightness, average noisiness and density.
  let wSum = 0;
  let cSum = 0;
  let logFlat = 0;
  let binSum = 0;
  for (const f of frameList) {
    wSum += f.rms;
    cSum += f.centroid * f.rms;
    logFlat += Math.log10(Math.max(f.flatness, 1e-6));
    binSum += f.bins;
  }
  const centroid = wSum > 0 ? cSum / wSum : 0;
  const flatness = Math.pow(10, logFlat / n);
  const bins = binSum / n;

  const brightN = logNorm(centroid, 200, 5000);
  const noisy = clamp01((Math.log10(Math.max(flatness, 1e-6)) + 3.5) / 3);
  const pitchN = pitch > 0
    ? logNorm(pitch, AUDIO_RULES.pitchMinHz, AUDIO_RULES.pitchMaxHz)
    : brightN;
  const durN = Math.sqrt(clamp01((duration - 0.05) / (AUDIO_RULES.maxEventSeconds - 0.05)));
  const percussive = attack < 0.07 && (duration < 0.35 || decay < 0.35);

  // How much the loudness flickers (wind, rustle, rain) and how much of it is crackle.
  const rmsList = frameList.map(f => f.rms);
  const rmsMean = meanOf(rmsList);
  const ampMod = rmsMean > 0
    ? Math.sqrt(meanOf(rmsList.map(r => (r - rmsMean) * (r - rmsMean)))) / rmsMean
    : 0;
  const percussiveShare = percussive ? 1 : 0;

  // Note steadiness: between neighbouring pitched frames, how often the pitch
  // holds (a held note: humming, singing, an instrument) rather than glides
  // (talking). Measured locally, so a tune of held notes still counts as steady.
  let steadySteps = 0;
  let pitchSteps = 0;
  for (let i = 1; i < n; i++) {
    const a = frameList[i - 1].pitch;
    const b = frameList[i].pitch;
    if (a > 0 && b > 0) {
      pitchSteps++;
      if (Math.abs(12 * Math.log2(b / a)) < 0.3) steadySteps++;
    }
  }
  const steadyFrac = pitchSteps > 3 ? steadySteps / pitchSteps : 0;
  // Gaps: share of the sound that drops well below its peak (speech is full of
  // short gaps between syllables and words; music mostly keeps going).
  const gapFrac = frameList.filter(f => f.rms < peak * 0.2).length / n;
  const syllableRate = duration > 0.3 ? reattacksQuick(frameList) / duration : 0;
  const polyMean = meanOf(frameList.map(f => f.foreign || 0));
  // share of the sound with a clear pitch in the speech / music range
  const voicedFrac = frameList.filter(f => f.pitch > 0 && f.pitch < 700).length / n;

  // Music vs talking. Talking comes in syllables (several re-attacks a second)
  // with short gaps; music, singing and humming keep going and stay tonal.
  const speech = speechClues(frameList, duration);
  const syllabic = Math.max(smoothstepv(2.2, 3.2, syllableRate), speech.score > 0.6 && smoothstepv(0.04, 0.14, gapFrac) > 0.5 ? speech.score : 0);
  const musicness = smoothstepv(0.6, 2.0, duration) *
    (1 - smoothstepv(0.04, 0.14, gapFrac)) *
    (1 - smoothstepv(0.35, 0.6, noisy)) *
    (1 - syllabic);
  // ...and within music: one held, voice-like line (humming, a sung note,
  // a drone) is a Steady tone; anything with note attacks, chords or several
  // instruments is Ambient.
  const heldLine = smoothstepv(0.5, 0.85, pitchedFrac) * smoothstepv(0.6, 0.85, steadyFrac) *
    (1 - smoothstepv(0.55, 1.2, polyMean)) * (1 - smoothstepv(0.6, 1.3, syllableRate)) *
    (1 - smoothstepv(0.5, 0.75, brightN));

  // Character mix.
  const sustained = smoothstepv(0.3, 1.1, duration);
  const raw = {
    // hum: a truly steady pitch with a dark, muffled tone (mouth closed)
    hum: pitchedFrac * smoothstepv(0.45, 0.85, stability) * sustained * (1 - 0.7 * noisy) *
      (1 - smoothstepv(0.35, 0.65, brightN)),
    clap: percussive
      ? (0.55 + 0.45 * loud) * (0.5 + 0.5 * noisy)
      : (duration < 0.25 && loud > 0.55 ? 0.35 : 0),
    whisper: Math.pow(1 - loud, 1.5) * noisy * (1 - 0.8 * pitchedFrac) * (1 - smoothstepv(0.15, 0.4, ampMod)),
    // voice: the default, plus credit for a brighter tone and a moving pitch (speech, singing)
    voice: (0.22 + 0.35 * pitchedFrac * smoothstepv(0.35, 0.65, brightN) * (1 - 0.5 * smoothstepv(0.6, 0.95, stability))) *
      (1 - 0.85 * musicness) + 0.4 * syllabic * smoothstepv(0.3, 0.6, pitchedFrac),
    // mix: sustained and fluctuating, NOT mostly voiced (speech / music have a
    // clear pitch under ~700 Hz), and either noise-like (wind, rain, rustle) or
    // bright with its pitch above the speech range (birdsong)
    mix: sustained * smoothstepv(0.15, 0.4, ampMod) * (1 - smoothstepv(0.12, 0.35, voicedFrac)) *
      Math.max(smoothstepv(0.82, 0.95, noisy), smoothstepv(0.62, 0.82, brightN)) *
      (1 - 0.6 * percussiveShare) +
      1.2 * musicness * (1 - heldLine)
  };
  raw.hum += 1.2 * musicness * heldLine;
  let rawSum = 0;
  for (const k of KINDS) rawSum += raw[k];
  const weights = {};
  for (const k of KINDS) weights[k] = raw[k] / rawSum;
  let dominant = "voice";
  for (const k of KINDS) {
    if (weights[k] > weights[dominant]) dominant = k;
  }

  // Layers: re-attacks inside the sound, foreign spectral peaks, pitched + noisy at once.
  // Loudness is smoothed over ~50 ms so normal flicker is not a new layer; a
  // re-attack needs a real dip (below 55% of the last peak) and then a rise.
  const sm = frameList.map((f, i) => {
    let sum = 0;
    let cnt = 0;
    for (let q = Math.max(0, i - 2); q <= i; q++) {
      sum += frameList[q].rms;
      cnt++;
    }
    return sum / cnt;
  });
  let reattacks = 0;
  let localPeak = sm[0];
  let dip = sm[0];
  let lastOnset = frameList[0].t;
  for (let i = 1; i < n; i++) {
    const v = sm[i];
    if (v > dip * CHAOS_RULES.reattackRatio && dip < localPeak * 0.55 && frameList[i].t - lastOnset > 150) {
      reattacks++;
      lastOnset = frameList[i].t;
      localPeak = v;
      dip = v;
    } else {
      localPeak = Math.max(localPeak, v);
      dip = Math.min(dip, v);
      if (v > localPeak * 0.9) dip = v;
    }
  }
  const foreignMean = meanOf(frameList.map(f => f.foreign || 0));
  const mixed = meanOf(frameList.map(f => (f.pitch > 0 && f.flatness > 0.05) ? 1 : 0));
  const layers = clamp01(0.35 * Math.min(reattacks, 3) + foreignMean / 3 + 0.6 * mixed);

  // Contours, resampled to a fixed length.
  const ampC = frameList.map(f => f.rms / peak);
  const pitchC = frameList.map(f =>
    f.pitch > 0 && pitch > 0
      ? clamp01(0.5 + 12 * Math.log2(f.pitch / pitch) / 6)
      : logNorm(f.centroid, 200, 5000)
  );

  return {
    id: soundHistory.length + 1,
    duration, rhythm, peak, peakDb, loud, attack, decay, percussive,
    pitch, pitchedFrac, stability, centroid, flatness, bins,
    brightN, noisy, pitchN, durN,
    weights, dominant,
    musicness, heldLine, speechScore: speech.score, speechEvidence: speech.evidence,
    musicInfo: { irr: +speech.irregular.toFixed(2), speech: +speech.score.toFixed(2), vSyll: +speech.syllRate.toFixed(1), glide: +speech.gliding.toFixed(2), bursts: +speech.burstRate.toFixed(1), music: +musicness.toFixed(2), held: +heldLine.toFixed(2), steadyFrac: +steadyFrac.toFixed(2), gapFrac: +gapFrac.toFixed(2), syll: +syllableRate.toFixed(2), poly: +polyMean.toFixed(2), voiced: +voicedFrac.toFixed(2), ampMod: +ampMod.toFixed(2) },
    reattacks, layers,
    ampContour: smoothSeries(resampleSeries(ampC, 24)),
    pitchContour: smoothSeries(resampleSeries(pitchC, 24)),
    build: null
  };
}

// ---------------------------------------------------------------------------
// 9. TEST SOUNDS (no microphone needed)
// ---------------------------------------------------------------------------

function syntheticFrames(kind) {
  // Made-up frame features for the TEST buttons. Each call varies loudness,
  // length and character, so the test motifs vary as real sounds would.
  const frameList = [];
  const t0 = millis();
  const dt = 1000 / 60;
  let dur;

  if (kind === "whisper") dur = rnd(0.6, 2.2);
  else if (kind === "clap") dur = rnd(0.05, 0.12);
  else if (kind === "hum") dur = rnd(0.8, 3.5);
  else if (kind === "layered") dur = rnd(1.2, 2.4);
  else if (kind === "mix") dur = rnd(1.5, 3.2);
  else dur = rnd(0.4, 2.5);

  const n = Math.max(3, Math.round(dur * 60));
  const level = {                       // overall loudness (rms) of this take
    whisper: rnd(0.006, 0.02), clap: rnd(0.08, 0.35), hum: rnd(0.025, 0.09),
    voice: rnd(0.02, 0.09), mix: rnd(0.012, 0.04), layered: 0.04
  }[kind] || 0.05;
  const humPitch = rnd(90, 260);
  const humVibrato = rnd(0.05, 0.5);    // semitones
  const humTone = rnd(250, 700);        // centroid: "mmm" darker, "ooo" brighter
  const voicePitch = rnd(110, 330);
  const voiceGlide = rnd(1, 5);         // semitones of pitch movement
  const syllableRate = rnd(3.5, 6);     // syllables per second

  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const sec = i / 60;
    const t = t0 + i * dt;
    let f;

    if (kind === "mix") {
      // gusts and rustle, with the odd crackle and a short bird-like chirp
      const gust = 0.5 + 0.5 * Math.sin(u * Math.PI * rnd(2, 3) + 1) * Math.sin(u * 17);
      const crackle = rnd() < 0.08 ? rnd(1.5, 3) : 1;
      const chirp = rnd() < 0.06;
      f = { rms: level * (0.3 + gust) * crackle * rnd(0.7, 1.3), pitch: chirp ? rnd(700, 990) : 0,
        centroid: rnd(1800, 6000), flatness: rnd(0.15, 0.45), bins: rnd(120, 260) };
    } else if (kind === "whisper") {
      f = { rms: level * rnd(0.85, 1.15), pitch: 0, centroid: rnd(3000, 5500), flatness: rnd(0.15, 0.4), bins: rnd(60, 120) };
    } else if (kind === "clap") {
      f = { rms: level * Math.exp(-i * dt / 30), pitch: 0, centroid: rnd(2000, 3500), flatness: rnd(0.25, 0.45), bins: rnd(250, 350) };
    } else if (kind === "hum") {
      const swell = Math.sin(Math.PI * Math.min(1, u * 1.2)) * 0.3 + 0.7;
      f = { rms: level * swell, pitch: humPitch * Math.pow(2, humVibrato * Math.sin(sec * 2 * Math.PI * 5.5) / 12),
        centroid: humTone * rnd(0.9, 1.1), flatness: rnd(0.001, 0.004), bins: rnd(15, 30) };
    } else if (kind === "layered") {
      const spike = (i % 18) < 3 ? rnd(0.12, 0.2) : 0;
      f = { rms: rnd(0.03, 0.05) + spike, pitch: voicePitch, centroid: rnd(1200, 2600), flatness: rnd(0.06, 0.12), bins: rnd(80, 160), foreign: rnd(1, 4) };
    } else {
      // speech: syllables, a pitch that moves, brief unvoiced consonants
      const syl = Math.abs(Math.sin(Math.PI * syllableRate * sec));
      const glide = Math.pow(2, (voiceGlide * Math.sin(u * Math.PI * 2)) / 12);
      f = { rms: level * (0.3 + 0.7 * syl) * rnd(0.9, 1.1), pitch: (rnd() < 0.15 || syl < 0.15) ? 0 : voicePitch * glide,
        centroid: rnd(900, 2200), flatness: rnd(0.005, 0.03), bins: rnd(40, 90) };
    }

    f.t = t;
    frameList.push(f);
  }

  return frameList;
}

function testSound(kind, forcedRhythm) {
  const now = millis();
  const rhythm = forcedRhythm !== undefined
    ? forcedRhythm
    : (lastSoundStart > 0 ? (now - lastSoundStart) / 1000 : 2);
  lastSoundStart = now;
  const synthFrames = syntheticFrames(kind);
  // show the test sound on the live monitor straight away, so it is on screen
  // when its motif appears (any sound still playing there is cut short)
  monitorPlay = synthFrames.slice();
  const c = describeSound(synthFrames, rhythm);
  // A test button always previews its own motif: its character leads the mix.
  if (CHARACTERS[kind] && c.dominant !== kind) {
    c.weights[kind] = Math.max(c.weights[kind], 0.5);
    let sum = 0;
    for (const k of KINDS) sum += c.weights[k];
    for (const k of KINDS) c.weights[k] /= sum;
    c.dominant = kind;
  }
  addContribution(c);
  if (monitorPlay.length) monitorPlay[0] = Object.assign({}, monitorPlay[0], { tag: kindName(c.dominant) });
}

function runBurst() {
  let i = 0;
  const kinds = ["voice", "clap", "whisper", "voice", "hum"];
  const timer = setInterval(() => {
    if (i >= 5) {
      clearInterval(timer);
      return;
    }
    testSound(kinds[i], i === 0 ? undefined : rnd(0.3, 0.6));
    i++;
  }, 300);
}

function runDemo() {
  if (demoTimer) return;
  let i = 0;
  const kinds = ["hum", "hum", "voice", "voice", "whisper", "clap", "mix"];
  const gaps = [0.4, 0.5, 1.5, 2.2, 2.5, 5, 7, 9];

  demoTimer = setInterval(() => {
    if (i >= 12) {
      clearInterval(demoTimer);
      demoTimer = null;
      return;
    }
    testSound(kinds[Math.floor(rnd(kinds.length))], i === 0 ? 2 : gaps[Math.floor(rnd(gaps.length))]);
    i++;
  }, 450);
}

// ---------------------------------------------------------------------------
// 10. SMALL HELPERS
// ---------------------------------------------------------------------------

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function clampv(v, a, b) { return v < a ? a : v > b ? b : v; }
function blendNum(a, b, t) { return a + (b - a) * t; }
function hyp(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

function rnd(a, b) {
  if (a === undefined) return Math.random();
  if (b === undefined) return Math.random() * a;
  return a + Math.random() * (b - a);
}

function smoothstepv(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function logNorm(v, lo, hi) {
  return clamp01(
    (Math.log(Math.max(v, 1e-9)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))
  );
}

function meanOf(values) {
  let s = 0;
  for (const v of values) s += v;
  return values.length ? s / values.length : 0;
}

function resampleSeries(values, n) {
  const out = [];
  const last = values.length - 1;
  for (let i = 0; i < n; i++) {
    const pos = last * i / (n - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(last, i0 + 1);
    out.push(blendNum(values[i0], values[i1], pos - i0));
  }
  return out;
}

function smoothSeries(values) {
  return values.map((v, i) => {
    const a = values[Math.max(0, i - 1)];
    const c = values[Math.min(values.length - 1, i + 1)];
    return (a + 2 * v + c) / 4;
  });
}

function seriesAt(series, u) {
  const pos = clamp01(u) * (series.length - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(series.length - 1, i0 + 1);
  return blendNum(series[i0], series[i1], pos - i0);
}

// ---------------------------------------------------------------------------
// 11. FREE-SPACE FIELD (how far each point is from the existing lace)
// ---------------------------------------------------------------------------

function fieldCell(arr, ix, iy) {
  const cx = Math.min(GRID_W - 1, Math.max(0, ix));
  const cy = Math.min(GRID_H - 1, Math.max(0, iy));
  return arr[cy * GRID_W + cx];
}

function sampleField(arr, x, y) {
  const G = LACE_RULES.grid;
  const gx = x / G - 0.5;
  const gy = y / G - 0.5;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  return (fieldCell(arr, x0, y0) * (1 - fx) + fieldCell(arr, x0 + 1, y0) * fx) * (1 - fy) +
         (fieldCell(arr, x0, y0 + 1) * (1 - fx) + fieldCell(arr, x0 + 1, y0 + 1) * fx) * fy;
}

// Distance to the nearest motif only.
function motifClearAt(x, y) {
  return sampleField(clearField, x, y);
}

// Distance to the nearest wandering thread only.
function threadClearAt(x, y) {
  return sampleField(threadField, x, y);
}

// What new motifs see: motifs, plus threads as a slightly softer obstacle.
function clearanceAt(x, y) {
  return Math.min(motifClearAt(x, y), threadClearAt(x, y) + LACE_RULES.threadSlack);
}

// 0..1: how walled-in a point is by lace (or the canvas edge, counted half).
function enclosureAt(cx, cy) {
  let hits = 0;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6 + 0.13;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (let d = 8; d <= 240; d += 8) {
      const x = cx + ux * d;
      const y = cy + uy * d;
      if (x < 0 || x > CANVAS_W || y < 0 || y > CANVAS_H) {
        hits += 0.5;
        break;
      }
      if (clearanceAt(x, y) < 3) {
        hits += 1;
        break;
      }
    }
  }
  return hits / 12;
}

function occupyPatch(patch) {
  const G = LACE_RULES.grid;
  const x0 = Math.max(0, Math.floor((patch.cx - patch.rMax) / G));
  const x1 = Math.min(GRID_W - 1, Math.ceil((patch.cx + patch.rMax) / G));
  const y0 = Math.max(0, Math.floor((patch.cy - patch.rMax) / G));
  const y1 = Math.min(GRID_H - 1, Math.ceil((patch.cy + patch.rMax) / G));

  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      if (insidePatch(patch, (ix + 0.5) * G, (iy + 0.5) * G, 0)) {
        clearField[iy * GRID_W + ix] = 0;
      }
    }
  }

  const reach = Math.ceil(LACE_RULES.clearCap / G);
  for (let k = 0; k < patch.K; k += 3) {
    const p = patch.pts[k];
    const gx = Math.floor(p.x / G);
    const gy = Math.floor(p.y / G);

    for (let iy = gy - reach; iy <= gy + reach; iy++) {
      if (iy < 0 || iy >= GRID_H) continue;
      for (let ix = gx - reach; ix <= gx + reach; ix++) {
        if (ix < 0 || ix >= GRID_W) continue;
        const idx = iy * GRID_W + ix;
        const d = hyp((ix + 0.5) * G, (iy + 0.5) * G, p.x, p.y);
        if (d < clearField[idx]) clearField[idx] = d;
      }
    }
  }
}

// A wandering thread claims the space along its path. New motifs mostly keep
// clear of it, and later threads prefer space that is still unthreaded.
function occupyPath(pts) {
  const G = LACE_RULES.grid;
  const reach = Math.ceil(LACE_RULES.threadReach / G);

  for (let q = 0; q < pts.length; q += 3) {
    const p = pts[q];
    const gx = Math.floor(p.x / G);
    const gy = Math.floor(p.y / G);

    for (let iy = gy - reach; iy <= gy + reach; iy++) {
      if (iy < 0 || iy >= GRID_H) continue;
      for (let ix = gx - reach; ix <= gx + reach; ix++) {
        if (ix < 0 || ix >= GRID_W) continue;
        const idx = iy * GRID_W + ix;
        const d = hyp((ix + 0.5) * G, (iy + 0.5) * G, p.x, p.y);
        if (d < threadField[idx]) threadField[idx] = d;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 12. WHERE THE MOTIF GOES
// ---------------------------------------------------------------------------

function choosePlacement(c, P) {
  const R = LACE_RULES;

  if (patches.length === 0) {
    return { x: CANVAS_W / 2 + rnd(-60, 60), y: CANVAS_H / 2 + rnd(-40, 40), mode: "seed" };
  }

  let mode = "fill";
  if (c.rhythm > R.islandSilence && rnd() < R.islandChance) mode = "island";
  else if (c.rhythm < R.nearInterval && lastPatch) mode = "near";
  else if (c.rhythm > R.frontierInterval) mode = "frontier";

  placingFill = P.fill;
  let site = pickSite(mode, P.radius);
  if (!site && mode !== "fill") site = pickSite("fill", P.radius);
  if (!site) site = pickSite("squeeze", P.radius);
  return site;
}

function pickSite(mode, radius) {
  const R = LACE_RULES;
  const G = R.grid;
  const edge = R.margin + 10;
  const cands = [];

  for (let iy = 0; iy < GRID_H; iy += 2) {
    for (let ix = 0; ix < GRID_W; ix += 2) {
      const x = (ix + 0.5) * G;
      const y = (iy + 0.5) * G;
      if (x < edge || x > CANVAS_W - edge || y < edge || y > CANVAS_H - edge) continue;

      const idxC = iy * GRID_W + ix;
      // whispers keep well clear of existing threads; other motifs may overlap them a little
      const slack = placingFill === "loops" ? 0 : LACE_RULES.threadSlack;
      const cl = Math.min(clearField[idxC], threadField[idxC] + slack);
      let score;

      if (mode === "island") {
        if (cl < radius + 40 || cl > radius + 160) continue;
        score = rnd();
      } else if (mode === "squeeze") {
        if (cl < R.minPatchRadius) continue;
        score = cl * rnd(0.9, 1.1);
      } else {
        if (cl < R.minPatchRadius || cl >= R.clearCap - 1) continue;
        // Best when the free space is a little smaller than the motif,
        // so the new motif nestles against its neighbours.
        score = Math.exp(-Math.pow((cl - 0.75 * radius) / (0.55 * radius), 2));
        if (mode === "near") {
          score *= Math.exp(-hyp(x, y, lastPatch.cx, lastPatch.cy) / R.nearRadius);
        }
        const spread = 0.2 + 0.6 * currentRandomness;
        score *= rnd(1 - spread, 1 + spread);
      }

      cands.push({ x: x, y: y, score: score });
    }
  }

  if (cands.length === 0) return null;
  cands.sort((a, b) => b.score - a.score);

  if (mode === "island" || mode === "squeeze") {
    return { x: cands[0].x, y: cands[0].y, mode: mode };
  }

  let best = null;
  let bestScore = -1;
  for (const t of cands.slice(0, 40)) {
    const enc = enclosureAt(t.x, t.y);
    const s = mode === "frontier"
      ? t.score * (1.25 - enc)
      : t.score * Math.pow(0.3 + enc, R.enclosureBias);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }

  return { x: best.x, y: best.y, mode: mode };
}

// ---------------------------------------------------------------------------
// 13. SOUND -> MOTIF RECIPE
// ---------------------------------------------------------------------------

function randomScale() {
  return LACE_RULES.randomScale;
}

// Busyness + layers -> randomness for this sound (also stored on it).
function soundRandomness(c) {
  const C = CHAOS_RULES;
  soundClock += c.rhythm;
  recentTimes = recentTimes.filter(t => soundClock - t < C.memorySeconds);
  let busy = 0;
  for (const t of recentTimes) busy += Math.exp(-(soundClock - t) / C.decaySeconds);
  recentTimes.push(soundClock);

  c.busyness = clamp01(busy / C.busyFull);
  c.chaos = clamp01(C.busyWeight * c.busyness + C.layerWeight * c.layers);
  c.randomness = clamp01(c.chaos * randomScale());
  return c.randomness;
}

function laceParams(c) {
  const w = c.weights;
  const amount = c.randomness;
  const ch = CHARACTERS[c.dominant];
  const blendKey = prop => KINDS.reduce((s, k) => s + w[k] * CHARACTERS[k][prop], 0);
  const rBase = KINDS.reduce(
    (s, k) => s + w[k] * blendNum(CHARACTERS[k].rMin, CHARACTERS[k].rMax, c.durN), 0
  );

  const cordBase = (1.3 + 3.6 * c.loud) * blendKey("cord");
  const tape = ch.outline === "tape";
  const cordW = tape ? clampv(cordBase * 1.1 + 2, 3, 8.5)
    : ch.outline === "chain" ? clampv(cordBase * 1.1 + 2, 3, 8.5) * 0.5 : clampv(cordBase, 0.9, 5);

  return {
    dominant: c.dominant,
    fill: ch.fill,
    outline: ch.outline,
    fans: ch.fill === "flower",
    // size: duration (via rBase), loudness, pitch (low = bigger), plus natural spread
    radius: Math.min(ch.rCap || Infinity,
      rBase * (0.72 + 0.5 * c.loud) * blendNum(1.12, 0.8, c.pitchN) * rnd(0.85, 1.15)),
    cell: clampv(blendKey("cell") * blendNum(1.15, 0.8, c.pitchN), 5, 30),
    jitter: blendKey("jitter") + 0.06 * c.noisy + 0.2 * amount,
    cordW: cordW,
    rimW: tape ? Math.max(2.2, cordW * 0.6) : Math.max(0.9, cordW * 0.7),
    meshW: clampv((0.45 + 0.9 * c.loud) * blendKey("mesh"), 0.35, 1.8),
    picots: clamp01(blendKey("picots") + 0.3 * c.brightN - 0.2 * c.loud),
    torn: blendKey("torn") + 0.06 * amount,
    irregular: clampv(0.05 + 0.22 * c.noisy + 0.12 * w.clap - 0.06 * w.hum + 0.2 * amount, 0.02, 0.55),
    spokes: 2 * Math.round(blendNum(5, 9, c.pitchN)),
    lobes: w.hum,
    pitchN: c.pitchN,
    durN: c.durN,
    brightN: c.brightN,
    noisy: c.noisy,
    stability: c.stability,
    weights: w,
    ampContour: c.ampContour,
    pitchContour: c.pitchContour,
    rotation: rnd(Math.PI * 2),
    amount: amount,
    tone: soundTone(c)
  };
}

// White only: louder sounds are brighter white, whispers a softer grey-white.
function soundTone(c) {
  const l = clampv(0.8 + 0.18 * c.loud - 0.1 * c.weights.whisper + rnd(-0.03, 0.03), 0.68, 1);
  return { l: l, v: Math.round(255 * l) };
}

function grey(v, a) {
  const g = Math.round(clampv(v, 0, 255));
  return "rgba(" + g + "," + g + "," + g + "," + a + ")";
}

// ---------------------------------------------------------------------------
// 14. MOTIF OUTLINE (fits itself into the space it is given)
// ---------------------------------------------------------------------------

function radiusAt(patch, th) {
  const K = patch.K;
  let u = (th / (2 * Math.PI)) * K;
  u = ((u % K) + K) % K;
  const i0 = Math.floor(u);
  const i1 = (i0 + 1) % K;
  const f = u - i0;
  return patch.r[i0] * (1 - f) + patch.r[i1] * f;
}

function insidePatch(patch, x, y, inset) {
  const dx = x - patch.cx;
  const dy = y - patch.cy;
  return Math.hypot(dx, dy) < radiusAt(patch, Math.atan2(dy, dx)) - inset;
}

function buildPatch(c, P, site) {
  const R = LACE_RULES;
  const K = R.boundarySamples;
  const cx = site.x;
  const cy = site.y;
  const gap = R.gap + P.cordW * 0.5;

  const harmonics = [];
  for (let k = 2; k <= 5; k++) {
    harmonics.push({ k: k, a: rnd(-1, 1) * P.irregular / Math.pow(k, 0.6), p: rnd(Math.PI * 2) });
  }

  const target = new Float32Array(K);
  const lim = new Float32Array(K);
  const r = new Float32Array(K);
  const blocked = new Uint8Array(K);

  for (let k = 0; k < K; k++) {
    const th = 2 * Math.PI * k / K;

    let shape = 1;
    for (const h of harmonics) shape += h.a * Math.sin(h.k * th + h.p);
    shape += 0.2 * (seriesAt(P.pitchContour, k / K) - 0.5) * (1 - 0.7 * P.weights.hum);
    shape += 0.07 * P.lobes * Math.cos((P.spokes / 2) * (th - P.rotation));

    const rt = Math.max(8, P.radius * shape);
    const ux = Math.cos(th);
    const uy = Math.sin(th);

    // March outward until the canvas edge or a neighbour's gap.
    let L = rt;
    for (let d = 2; d <= rt; d += 2) {
      const x = cx + ux * d;
      const y = cy + uy * d;
      if (x < R.margin || x > CANVAS_W - R.margin || y < R.margin || y > CANVAS_H - R.margin ||
          clearanceAt(x, y) < gap) {
        L = d - 2;
        blocked[k] = 1;
        break;
      }
    }

    target[k] = rt;
    lim[k] = Math.max(0, L);
    r[k] = Math.min(rt, lim[k]);
  }

  // Smooth the outline without crossing into neighbours.
  for (let pass = 0; pass < 5; pass++) {
    const tmp = Float32Array.from(r);
    for (let k = 0; k < K; k++) {
      const avg = (tmp[(k - 1 + K) % K] + 2 * tmp[k] + tmp[(k + 1) % K]) / 4;
      r[k] = Math.min(lim[k], avg);
    }
  }

  let rMean = 0;
  let rMax = 0;
  for (let k = 0; k < K; k++) {
    rMean += r[k];
    rMax = Math.max(rMax, r[k]);
  }
  rMean /= K;
  if (rMean < R.minPatchRadius * 0.7) return null;

  const pts = [];
  for (let k = 0; k < K; k++) {
    const th = 2 * Math.PI * k / K;
    pts.push({ x: cx + Math.cos(th) * r[k], y: cy + Math.sin(th) * r[k] });
  }

  const nrm = [];
  const free = [];
  const widths = [];
  for (let k = 0; k < K; k++) {
    const a = pts[(k - 1 + K) % K];
    const b = pts[(k + 1) % K];
    let nx = b.y - a.y;
    let ny = -(b.x - a.x);
    const m = Math.hypot(nx, ny) || 1;
    nx /= m;
    ny /= m;
    if (nx * (pts[k].x - cx) + ny * (pts[k].y - cy) < 0) {
      nx = -nx;
      ny = -ny;
    }
    nrm.push({ x: nx, y: ny });
    free.push(!blocked[k] || target[k] <= lim[k] - 2);
    const amp = seriesAt(P.ampContour, k / K);
    widths.push(P.cordW * (P.outline === "tape" ? 0.9 + 0.2 * amp : 0.7 + 0.6 * amp));
  }

  return {
    id: patches.length,
    cx: cx, cy: cy, K: K, r: r,
    pts: pts, nrm: nrm, free: free, widths: widths,
    rMean: rMean, rMax: rMax,
    cordW: P.cordW,
    rimW: P.rimW,
    outline: P.outline,
    fanCover: new Uint8Array(K),
    tone: P.tone,
    mode: site.mode
  };
}

// ---------------------------------------------------------------------------
// 15. LACE FILLS
// ---------------------------------------------------------------------------

function newElements() {
  return { singles: [], lines: [], pairs: [], knots: [], dots: [], shapes: [] };
}

// Two fine threads twisted round each other, as in real lace bars.
function twistedPair(x1, y1, x2, y2, sep, period) {
  const len = hyp(x1, y1, x2, y2);
  if (len < 1.5) return [];
  const n = Math.max(2, Math.ceil(len / 1.5));
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const ph = rnd(Math.PI * 2);
  const A = [];
  const B = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const taper = Math.min(1, (t * len) / 4, ((1 - t) * len) / 4);
    const o = sep * 0.5 * Math.cos(ph + 2 * Math.PI * t * len / period) * taper;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    A.push({ x: px - uy * o, y: py + ux * o });
    B.push({ x: px + uy * o, y: py - ux * o });
  }
  return [A, B];
}

// Distance from a point to the motif edge along a direction.
function marchToEdge(patch, x, y, ux, uy, inset, maxLen) {
  const stepL = 1.5;
  let d = 0;
  while (d < maxLen) {
    const nx = x + ux * (d + stepL);
    const ny = y + uy * (d + stepL);
    if (!insidePatch(patch, nx, ny, inset)) break;
    d += stepL;
  }
  return d;
}

// Single thread around a circle, broken where it leaves the motif.
function ringRuns(patch, cx, cy, r, inset) {
  const runs = [];
  const n = Math.max(24, Math.round(2 * Math.PI * r / 3));
  let cur = [];
  for (let i = 0; i <= n; i++) {
    const ang = 2 * Math.PI * i / n;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (insidePatch(patch, x, y, inset)) {
      cur.push({ x: x, y: y });
    } else {
      if (cur.length > 1) runs.push(cur);
      cur = [];
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

// HUM ("Steady tone"): Battenberg wheel.
function fillWheel(patch, P) {
  const el = newElements();
  const inset = patch.cordW * 0.5 + 0.3;
  const sep = 0.9 + P.meshW * 0.7;
  const cx = patch.cx;
  const cy = patch.cy;
  const knotR = 2.4 + P.cordW * 0.45;
  const N = P.spokes;
  const jitA = (0.04 + 0.25 * P.amount) * (Math.PI / N);

  el.knots.push({ x: cx, y: cy, r: knotR });

  // about 30% of the full spokes (core to edge) are bolder, spread round the wheel
  const nBold = Math.max(1, Math.round(N * 0.3));
  const boldSet = new Set();
  const off = rnd(N);
  for (let b = 0; b < nBold; b++) boldSet.add(Math.floor(off + b * N / nBold + rnd(-0.4, 0.4) * N / nBold) % N);
  for (let j = 0; j < N; j++) {
    const ang = P.rotation + 2 * Math.PI * j / N + rnd(-1, 1) * jitA;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const d = marchToEdge(patch, cx + ux * knotR, cy + uy * knotR, ux, uy, inset, patch.rMax * 1.5);
    for (const pl of twistedPair(cx + ux * knotR, cy + uy * knotR,
      cx + ux * (knotR + d), cy + uy * (knotR + d), sep, 7)) {
      if (boldSet.has(j)) pl.bold = true;
      el.pairs.push(pl);
    }
  }

  // Woven rings close to the knot.
  const r1 = Math.max(knotR + P.cell * 0.8, patch.rMean * 0.16);
  const rings = [r1];
  if (P.durN > 0.4) rings.push(r1 + P.cell * 0.55);
  for (const r of rings) {
    for (const run of ringRuns(patch, cx, cy, r, inset)) el.lines.push(run);
  }

  // Extra spokes from the outer ring where the gaps between spokes get wide.
  const rOut = rings[rings.length - 1];
  for (let j = 0; j < N; j++) {
    const ang = P.rotation + 2 * Math.PI * (j + 0.5) / N + rnd(-1, 1) * jitA;
    if (2 * Math.PI * radiusAt(patch, ang) / N < 2.6 * P.cell) continue;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const sx = cx + ux * rOut;
    const sy = cy + uy * rOut;
    if (!insidePatch(patch, sx, sy, inset)) continue;
    const d = marchToEdge(patch, sx, sy, ux, uy, inset, patch.rMax * 1.5);
    if (d < P.cell) continue;
    for (const pl of twistedPair(sx, sy, sx + ux * d, sy + uy * d, sep, 7)) el.pairs.push(pl);
  }

  // Thin lines echoing the outline just inside the tape.
  const echoes = 2 + Math.round(P.durN * 2);
  const gapE = 2.5 + P.meshW * 1.6;
  for (let e = 1; e <= echoes; e++) {
    const d = patch.cordW * 0.5 + e * gapE;
    let cur = [];
    for (let k = 0; k <= patch.K; k++) {
      const th = 2 * Math.PI * k / patch.K;
      const rr = patch.r[k % patch.K] - d;
      const x = cx + Math.cos(th) * rr;
      const y = cy + Math.sin(th) * rr;
      if (rr < knotR * 3) {
        if (cur.length > 1) el.lines.push(cur);
        cur = [];
      } else {
        cur.push({ x: x, y: y });
      }
    }
    if (cur.length > 1) el.lines.push(cur);
  }


  // everything else stays fine and quiet
  el.fineWheel = true;
  return el;
}

// A petal outline: from base radius r0 to tip r1 along angle ang, with a
// rounded body and an optional ruffle on its outer half.
function petalOutline(cx, cy, ang, r0, r1, halfW, ruffle, n) {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const left = [];
  const right = [];
  for (let q = 0; q <= n; q++) {
    const s = q / n;
    const along = r0 + (r1 - r0) * s;
    let w = halfW * Math.pow(Math.sin(Math.PI * s), 0.65);
    w *= 1 + ruffle * Math.sin(6 * Math.PI * s) * s;
    left.push({ x: cx + ux * along - uy * w, y: cy + uy * along + ux * w });
    right.push({ x: cx + ux * along + uy * w, y: cy + uy * along - ux * w });
  }
  return { pts: left.concat(right.reverse()), halfAt: s => halfW * Math.pow(Math.sin(Math.PI * s), 0.65) };
}

// VOICE ("Vocal"): flower doily.
function fillFlower(patch, P) {
  const el = newElements();
  const inset = patch.cordW * 0.5 + 1;
  const cx = patch.cx;
  const cy = patch.cy;
  const rm = patch.rMean;
  const jit = P.amount;
  const sep = 0.8 + P.meshW * 0.6;
  const edgeW = Math.max(1, patch.rimW * 0.55);

  // --- big embroidered flower ---
  const m = clampv(Math.round(P.spokes / 2), 5, 8);
  const r0 = 2.6 + P.cordW * 0.4;
  let Lp = rm * 0.58;
  for (let i = 0; i < 36; i++) Lp = Math.min(Lp, radiusAt(patch, i * Math.PI / 18) * 0.62);
  const halfW = Lp * Math.sin(Math.PI / m) * 0.62;
  const veins = 4 + Math.round(P.durN * 4);

  for (let i = 0; i < m; i++) {
    const ang = P.rotation + 2 * Math.PI * i / m + rnd(-0.12, 0.12) * jit;
    const len = Lp * (1 + rnd(-0.12, 0.12) * jit);
    const pet = petalOutline(cx, cy, ang, r0 * 1.4, len, halfW, 0.07 + 0.08 * P.brightN, 28);
    el.shapes.push({ pts: pet.pts, solid: false, w: edgeW });

    // veins fanning from the base towards the petal edge, different lengths
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    for (let j = 0; j < veins; j++) {
      const side = j % 2 === 0 ? 1 : -1;
      const sEnd = 0.5 + 0.45 * rnd();
      const sStart = rnd(0, 0.35);
      const along0 = r0 * 1.4 + (len - r0 * 1.4) * sStart;
      const along1 = r0 * 1.4 + (len - r0 * 1.4) * sEnd;
      const spread = (j === 0 ? 0 : side * (0.25 + 0.6 * ((j + 1) >> 1) / (veins / 2))) * pet.halfAt(sEnd) * 0.8;
      const x1 = cx + ux * along0;
      const y1 = cy + uy * along0;
      const x2 = cx + ux * along1 - uy * spread;
      const y2 = cy + uy * along1 + ux * spread;
      el.singles.push({ x1: x1, y1: y1, x2: x2, y2: y2,
        qx: (x1 + x2) / 2 - uy * spread * 0.15, qy: (y1 + y2) / 2 + ux * spread * 0.15 });
    }
  }
  el.knots.push({ x: cx, y: cy, r: r0 });
  const stamens = 6 + Math.round(P.pitchN * 6);
  for (let i = 0; i < stamens; i++) {
    const a = 2 * Math.PI * i / stamens;
    el.dots.push({ x: cx + Math.cos(a) * r0 * 2, y: cy + Math.sin(a) * r0 * 2, r: 0.9 + P.meshW * 0.4 });
  }

  // --- double band around the flower ---
  const rb = Lp + 6 + P.cell * 0.45;
  for (const r of [rb, rb + 2.6]) {
    for (const run of ringRuns(patch, cx, cy, r, inset)) el.lines.push(run);
  }

  // rays from each petal tip, and from between the petals, out to the band
  for (let i = 0; i < m; i++) {
    for (const half of [0, 0.5]) {
      const a = P.rotation + 2 * Math.PI * (i + half) / m;
      const from = half ? Lp * 0.62 : Lp + 1;
      const x1 = cx + Math.cos(a) * from;
      const y1 = cy + Math.sin(a) * from;
      const x2 = cx + Math.cos(a) * rb;
      const y2 = cy + Math.sin(a) * rb;
      if (insidePatch(patch, x2, y2, inset)) {
        for (const pl of twistedPair(x1, y1, x2, y2, sep, 6)) el.pairs.push(pl);
      }
    }
  }

  // --- rings of small doily flowers, linked into a triangle grid ---
  const outerRoom = rm - rb;
  const sf = clampv(outerRoom * 0.2, 5, 12) * (0.85 + 0.3 * P.durN);
  const petalsSmall = P.stability > 0.6 ? 6 : 5;
  const rowRadii = [rb + 2.6 + sf * 1.8];
  if (outerRoom > sf * 6) rowRadii.push(rowRadii[0] + sf * 2.6);

  const rows = [];
  rowRadii.forEach((rr, ri) => {
    const count = Math.max(6, Math.round(2 * Math.PI * rr / (sf * 3)));
    const row = [];
    for (let i = 0; i < count; i++) {
      const a = P.rotation + 2 * Math.PI * (i + (ri % 2) * 0.5) / count + rnd(-0.05, 0.05) * jit;
      const fx = cx + Math.cos(a) * rr;
      const fy = cy + Math.sin(a) * rr;
      // the whole flower must sit inside the motif
      let fits = insidePatch(patch, fx, fy, inset + sf * 1.4);
      if (!fits) {
        row.push(null);
        continue;
      }
      const spin = rnd(Math.PI) * (0.3 + jit);
      for (let k = 0; k < petalsSmall; k++) {
        const pa = a + spin + 2 * Math.PI * k / petalsSmall;
        const pet = petalOutline(fx, fy, pa, 1, sf, sf * 0.24, 0, 10);
        el.shapes.push({ pts: pet.pts, solid: true, w: 0.6 });
      }
      el.knots.push({ x: fx, y: fy, r: 0.9 + P.meshW * 0.5 });
      row.push({ x: fx, y: fy, a: a });
    }
    rows.push(row);
  });

  const tipToward = (f, tx, ty) => {
    const d = hyp(f.x, f.y, tx, ty) || 1;
    return { x: f.x + (tx - f.x) / d * sf, y: f.y + (ty - f.y) / d * sf };
  };
  const bar = (a, b) => {
    if (hyp(a.x, a.y, b.x, b.y) < 2) return;
    for (const pl of twistedPair(a.x, a.y, b.x, b.y, sep, 6)) el.pairs.push(pl);
  };

  rows.forEach((row, ri) => {
    const n = row.length;
    for (let i = 0; i < n; i++) {
      const f = row[i];
      if (!f) continue;
      const g = row[(i + 1) % n];
      // around the ring, tip to tip
      if (g) bar(tipToward(f, g.x, g.y), tipToward(g, f.x, f.y));
      // inward: to the band (first row) or to the row inside (diagonals make triangles)
      if (ri === 0) {
        const ia = Math.atan2(f.y - cy, f.x - cx);
        const inner = tipToward(f, cx, cy);
        for (const da of [-0.5, 0.5]) {
          const ba = ia + da * Math.PI * 2 / n;
          const bp = { x: cx + Math.cos(ba) * (rb + 2.6), y: cy + Math.sin(ba) * (rb + 2.6) };
          if (insidePatch(patch, bp.x, bp.y, inset)) bar(inner, bp);
        }
      } else {
        for (const h of rows[ri - 1]) {
          if (h && hyp(f.x, f.y, h.x, h.y) < sf * 4) bar(tipToward(f, h.x, h.y), tipToward(h, f.x, f.y));
        }
      }
      // outward: last row ties to the outline
      if (ri === rows.length - 1) {
        const oa = Math.atan2(f.y - cy, f.x - cx);
        const start = tipToward(f, f.x + Math.cos(oa) * 50, f.y + Math.sin(oa) * 50);
        const d = marchToEdge(patch, start.x, start.y, Math.cos(oa), Math.sin(oa), patch.cordW * 0.5, rm);
        if (d > 2) bar(start, { x: start.x + Math.cos(oa) * d, y: start.y + Math.sin(oa) * d });
      }
    }
  });

  // --- thin lines echoing the outline ---
  const echoes = 1 + Math.round(P.durN * 2);
  const gapE = 2.5 + P.meshW * 1.6;
  for (let e = 1; e <= echoes; e++) {
    const d = patch.cordW * 0.5 + e * gapE;
    let cur = [];
    for (let k = 0; k <= patch.K; k++) {
      const th = 2 * Math.PI * k / patch.K;
      const rr = patch.r[k % patch.K] - d;
      if (rr < rb + 4) {
        if (cur.length > 1) el.lines.push(cur);
        cur = [];
        continue;
      }
      cur.push({ x: cx + Math.cos(th) * rr, y: cy + Math.sin(th) * rr });
    }
    if (cur.length > 1) el.lines.push(cur);
  }

  return el;
}

// Honeycomb: hexagons whose flat-to-flat width is the cell size.
function genHoneycombNet(patch, P) {
  const s = Math.min(P.cell, patch.rMean / 2.2);
  const a = s / Math.sqrt(3);
  const rowH = 1.5 * a;
  const reach = patch.rMax + s * 2;
  const rows = Math.ceil(reach / rowH) + 1;
  const cols = Math.ceil(reach / s) + 1;

  const vx = [];
  const vy = [];
  const edges = [];
  const vertexIds = new Map();
  const edgeSeen = new Set();

  const vertexId = (lx, ly) => {
    const k = Math.round(lx * 20) + "," + Math.round(ly * 20);
    let id = vertexIds.get(k);
    if (id === undefined) {
      id = vx.length;
      vertexIds.set(k, id);
      vx.push(lx);
      vy.push(ly);
    }
    return id;
  };

  for (let j = -rows; j <= rows; j++) {
    for (let i = -cols; i <= cols; i++) {
      const ccx = i * s + ((j & 1) ? s / 2 : 0);
      const ccy = j * rowH;
      if (Math.hypot(ccx, ccy) > reach) continue;

      const ids = [];
      for (let c6 = 0; c6 < 6; c6++) {
        const ang = Math.PI / 6 + c6 * Math.PI / 3;
        ids.push(vertexId(ccx + a * Math.cos(ang), ccy + a * Math.sin(ang)));
      }
      for (let c6 = 0; c6 < 6; c6++) {
        const A = ids[c6];
        const B = ids[(c6 + 1) % 6];
        const ek = A < B ? A * 1e6 + B : B * 1e6 + A;
        if (!edgeSeen.has(ek)) {
          edgeSeen.add(ek);
          edges.push([A, B]);
        }
      }
    }
  }

  const cr = Math.cos(P.rotation);
  const sr = Math.sin(P.rotation);
  const jit = P.jitter * s;

  for (let v = 0; v < vx.length; v++) {
    const lx = vx[v];
    const ly = vy[v];
    const ang = rnd(Math.PI * 2);
    const m = Math.sqrt(rnd()) * jit;
    vx[v] = patch.cx + lx * cr - ly * sr + Math.cos(ang) * m;
    vy[v] = patch.cy + lx * sr + ly * cr + Math.sin(ang) * m;
  }

  return { vx: vx, vy: vy, edges: edges, kinds: null, s: s };
}

// CLAP ("Sharp hit"): beehive. A honeycomb of hexagonal cells cut to the motif, every wall
// worked as a twisted-pair chain, knotted where three meet.
function fillHive(patch, P) {
  const el = newElements();
  // fairly regular cells, a little larger than the clap's cell size; busier claps wobble more
  const hp = Object.assign({}, P, { cell: P.cell * 1.25, jitter: 0.04 + P.jitter * 0.3 });
  const net = genHoneycombNet(patch, hp);
  const walls = cutNetToPatch(net, patch, P);
  const sep = 1.1 + P.meshW * 0.8;
  const meet = new Map();
  for (const w of walls) {
    for (const pl of twistedPair(w.x1, w.y1, w.x2, w.y2, sep, 7)) el.pairs.push(pl);
    for (const q of [[w.x1, w.y1], [w.x2, w.y2]]) {
      const k = Math.round(q[0]) + "," + Math.round(q[1]);
      const m = meet.get(k);
      if (m) m.n++;
      else meet.set(k, { x: q[0], y: q[1], n: 1 });
    }
  }
  const kr = 1.2 + P.meshW * 0.7;
  for (const m of meet.values()) if (m.n >= 3) el.knots.push({ x: m.x, y: m.y, r: kr });
  el.style = "beehive";
  return el;
}

// MIX ("Ambient"): concentric crochet rings with spokes and knots.
function fillRings(patch, P) {
  const el = newElements();
  const rm = patch.rMean;
  const inset = patch.cordW * 0.5 + 3;
  let cx = patch.cx + rnd(-0.08, 0.08) * rm;
  let cy = patch.cy + rnd(-0.08, 0.08) * rm;
  if (!insidePatch(patch, cx, cy, rm * 0.3)) {
    cx = patch.cx;
    cy = patch.cy;
  }
  const thin = clampv(1.4 + patch.cordW * 0.35, 1.7, 2.6);
  const thick = thin * rnd(2.4, 3.0);
  const wob = 0.025 + 0.05 * P.amount + 0.03 * (1 - P.stability);

  // ring radii: a small centre, then irregular spacing out to the outline
  let maxR = 0;
  for (const p of patch.pts) maxR = Math.max(maxR, hyp(cx, cy, p.x, p.y));
  const count = clampv(Math.round(blendNum(4, 8, P.durN) * blendNum(0.85, 1.2, P.pitchN)), 4, 10);
  const centreR = Math.max(4, rm * 0.07);
  const radii = [];
  const start = centreR * 3.2;
  const ringStep = (maxR - start) / count;
  let r = start;
  for (let k = 0; k < count + 1; k++) {
    radii.push(r);
    r += ringStep * rnd(0.65, 1.35);
  }

  // one or two thick bands, never the innermost
  const thickSet = new Set();
  const nThick = rnd() < 0.5 + 0.4 * P.weights.mix ? 1 + (rnd() < 0.3 ? 1 : 0) : 1;
  for (let t = 0; t < nThick; t++) thickSet.add(1 + Math.floor(rnd(Math.max(1, Math.min(radii.length - 1, 4)))));

  const ringPaths = [];
  radii.forEach((rad, k) => {
    const ph1 = rnd(Math.PI * 2);
    const ph2 = rnd(Math.PI * 2);
    const n = Math.max(48, Math.round(2 * Math.PI * rad / 1.8));
    const w = thickSet.has(k) ? thick : thin * rnd(0.85, 1.25);
    let cur = [];
    const runs = [];
    for (let i = 0; i <= n; i++) {
      const a = 2 * Math.PI * i / n;
      const rr = rad * (1 + wob * Math.sin(2 * a + ph1) + wob * 0.6 * Math.sin(5 * a + ph2));
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (insidePatch(patch, x, y, inset + w * 0.5)) {
        cur.push({ x: x, y: y, w: w * (0.9 + 0.2 * (0.5 + 0.5 * Math.sin(3 * a + ph2))) });
      } else {
        if (cur.length > 2) runs.push(cur);
        cur = [];
      }
    }
    if (cur.length > 2) runs.push(cur);
    // join a run that wraps past angle 0
    if (runs.length > 1) {
      const first = runs[0];
      const last = runs[runs.length - 1];
      if (hyp(first[0].x, first[0].y, last[last.length - 1].x, last[last.length - 1].y) < 5) {
        runs[0] = last.concat(first);
        runs.pop();
      }
    }
    for (const run of runs) ringPaths.push({ pts: run, ring: k, rad: rad, ph1: ph1, ph2: ph2 });
  });

  const ringRadiusAt = (k, a) => {
    const rp = ringPaths.find(q => q.ring === k);
    if (!rp) return radii[k];
    return radii[k] * (1 + wob * Math.sin(2 * a + rp.ph1) + wob * 0.6 * Math.sin(5 * a + rp.ph2));
  };

  // spokes: from the centre out to the outline, gently wobbling
  const m = clampv(Math.round(blendNum(4, 8, P.pitchN)), 4, 8);
  const rot = P.rotation;
  const spokes = [];
  const knots = [];
  for (let i = 0; i < m; i++) {
    const a0 = rot + 2 * Math.PI * i / m + rnd(-0.06, 0.06) * (1 + P.amount);
    const ux = Math.cos(a0);
    const uy = Math.sin(a0);
    const len = marchToEdge(patch, cx, cy, ux, uy, inset, maxR * 1.2);
    const pts = [];
    const ph = rnd(Math.PI * 2);
    for (let d = centreR; d <= len; d += 3) {
      const side = Math.sin(d * 0.05 + ph) * 1.5 * (1 + P.amount);
      pts.push({ x: cx + ux * d - uy * side, y: cy + uy * d + ux * side });
    }
    if (pts.length > 1) spokes.push({ pts: pts, w: thin * rnd(0.9, 1.3) });
    // a knot where the spoke crosses each ring
    radii.forEach((rad, k) => {
      const rr = ringRadiusAt(k, a0);
      if (rr > len) return;
      const x = cx + ux * rr;
      const y = cy + uy * rr;
      knots.push({ x: x, y: y, a: thin * rnd(0.75, 1.05), b: thin * rnd(0.6, 0.85), rot: a0 });
    });
  }

  // a few short bridges between neighbouring rings, with knots at both ends
  const bridges = [];
  const nBridge = Math.round(3 + 4 * P.amount + 2 * P.durN);
  for (let t = 0; t < nBridge; t++) {
    const k = Math.floor(rnd(radii.length - 1));
    const a = rnd(Math.PI * 2);
    const r1 = ringRadiusAt(k, a);
    const r2 = ringRadiusAt(k + 1, a);
    const x1 = cx + Math.cos(a) * r1;
    const y1 = cy + Math.sin(a) * r1;
    const x2 = cx + Math.cos(a) * r2;
    const y2 = cy + Math.sin(a) * r2;
    if (!insidePatch(patch, x2, y2, inset)) continue;
    bridges.push({ pts: [{ x: x1, y: y1 }, { x: x2, y: y2 }], w: thin * 0.9 });
    knots.push({ x: x1, y: y1, a: thin * 0.8, b: thin * 0.65, rot: a });
    knots.push({ x: x2, y: y2, a: thin * 0.8, b: thin * 0.65, rot: a });
  }

  // the small centre: two or three tiny rings round a knot
  const centre = [];
  const nC = 2 + (rnd() < 0.5 ? 1 : 0);
  for (let i = 1; i <= nC; i++) centre.push({ x: cx, y: cy, r: centreR * (0.6 + i * 0.9), w: thin * 0.9 });
  knots.push({ x: cx, y: cy, a: thin * 1.1, b: thin, rot: 0 });

  el.rings = { rings: ringPaths, spokes: spokes, bridges: bridges, knots: knots, centre: centre, outerRing: radii.length - 1, cx: cx, cy: cy };
  return el;
}

function drawRings(rg, v) {
  // spokes and bridges sit under the rings, like the cords the rings are worked over
  for (const s2 of rg.spokes) drawCrochetCord(s2.pts, s2.w * 0.75, v * 0.95);
  for (const s2 of rg.bridges) drawCrochetCord(s2.pts, s2.w, v * 0.95);
  for (const rp of rg.rings) {
    const pts = rp.pts;
    const w = pts.reduce((m, q) => m + q.w, 0) / pts.length;
    const isClosed = hyp(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y) < 3;
    if (w >= 3.8) {
      const ed = offsetEdges(pts, w, isClosed);
      drawCrochetBand(ed.outer, ed.inner, isClosed, v, w >= 6.5 ? 2 : 1);
    } else {
      drawCrochetCord(pts, w, v);
    }
    // the outermost ring carries a picot edge
    if (rp.ring === rg.outerRing) {
      const ctx = threadCtx;
      const sp = resamplePath(pts, 7);
      ctx.strokeStyle = grey(v * 0.9, 1);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (const q of sp) {
        const dx = q.x - rg.cx;
        const dy = q.y - rg.cy;
        const l = Math.hypot(dx, dy) || 1;
        const pr = 1.6;
        const px = q.x + dx / l * (w * 0.5 + pr);
        const py = q.y + dy / l * (w * 0.5 + pr);
        ctx.moveTo(px + pr, py);
        ctx.arc(px, py, pr, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
  }
  for (const c of rg.centre) {
    const n = Math.max(14, Math.round(2 * Math.PI * c.r / 1.8));
    const outer = [];
    const inner = [];
    for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * k / n;
      outer.push({ x: c.x + Math.cos(a) * (c.r + c.w * 0.5), y: c.y + Math.sin(a) * (c.r + c.w * 0.5) });
      inner.push({ x: c.x + Math.cos(a) * Math.max(0.5, c.r - c.w * 0.5), y: c.y + Math.sin(a) * Math.max(0.5, c.r - c.w * 0.5) });
    }
    drawCrochetBand(outer, inner, true, v, 1);
  }
  for (const k of rg.knots) drawWrappedKnot(k.x, k.y, k.a, k.rot, v);
}

// WHISPER ("Breath/Mumble"): Irish-crochet loop fan, crocheted rings on stalks.
function fillLoops(patch, P) {
  const el = newElements();
  el.stems = [];
  const rm = patch.rMean;
  const inset = 4;
  const cordW = clampv(1.4 + P.meshW * 1.6, 1.6, 3.2);

  // stem enters where the motif faces the lace
  let bk = Math.floor(rnd(patch.K));
  let bestD = Infinity;
  for (let q = 0; q < patch.K; q += 4) {
    const hit = nearestCord(patch.pts[q].x, patch.pts[q].y, 80);
    if (hit && hit.d < bestD) {
      bestD = hit.d;
      bk = q;
    }
  }
  const base = patch.pts[bk];
  const nb = patch.nrm[bk];
  const out = LACE_RULES.gap * 0.8;
  const stemBase = { x: base.x + nb.x * out, y: base.y + nb.y * out };

  // the fan's centre sits a third of the way in, the fan opens away from the stem
  let node = { x: base.x - nb.x * rm * 0.55, y: base.y - nb.y * rm * 0.55 };
  if (!insidePatch(patch, node.x, node.y, 6)) node = { x: patch.cx, y: patch.cy };
  const nodeR = 3 + cordW;
  const away = Math.atan2(node.y - base.y, node.x - base.x);
  const bend = rnd(-0.12, 0.12);
  const stemPts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const mx = (stemBase.x + node.x) / 2 - Math.sin(away) * bend * rm;
    const my = (stemBase.y + node.y) / 2 + Math.cos(away) * bend * rm;
    stemPts.push({
      x: (1 - t) * (1 - t) * stemBase.x + 2 * (1 - t) * t * mx + t * t * node.x,
      y: (1 - t) * (1 - t) * stemBase.y + 2 * (1 - t) * t * my + t * t * node.y
    });
  }
  el.stems.push({ pts: stemPts, w: cordW * 1.1 });

  // a second short tail below the node, as in the crochet fan
  {
    const ta = away + Math.PI + rnd(0.35, 0.6) * (rnd() < 0.5 ? -1 : 1);
    const tl = marchToEdge(patch, node.x, node.y, Math.cos(ta), Math.sin(ta), inset, rm * 0.5) * 0.8;
    if (tl > 10) {
      const tail = [];
      const tb = rnd(-0.25, 0.25);
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const aa = ta + tb * t;
        tail.push({ x: node.x + Math.cos(aa) * tl * t, y: node.y + Math.sin(aa) * tl * t });
      }
      el.stems.push({ pts: tail, w: cordW });
    }
  }

  // longer or busier whispers give egg-shaped rings, short steady ones round rings
  const egg = blendNum(0.08, 0.55, Math.max(P.durN, P.amount));
  const n = clampv(Math.round(blendNum(5, 9, P.durN) + rnd(-0.5, 0.5)), 5, 9);
  const spread = blendNum(2.4, 3.3, P.amount);   // radians of fan

  const rings = [];
  const stalks = [];
  for (let i = 0; i < n; i++) {
    const a = away + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread) + rnd(-0.06, 0.06) * (1 + P.amount);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const room = marchToEdge(patch, node.x + ux * nodeR, node.y + uy * nodeR, ux, uy, inset, rm * 2);
    if (room < 16) continue;
    // stalks alternate long and short so the rings stagger, like the crochet fan
    const L = room * (i % 2 ? rnd(0.62, 0.8) : rnd(0.84, 0.95));
    const maxR = Math.max(5, (nodeR + L) * Math.sin(spread / (2 * Math.max(1, n - 1))) * 0.92);
    const rr = Math.min(maxR, L * 0.36, rm * 0.24) * rnd(0.75, 1);
    if (rr < 4.5) continue;
    const ccx = node.x + ux * (nodeR + L - rr);
    const ccy = node.y + uy * (nodeR + L - rr);
    const band = clampv(rr * rnd(0.36, 0.48), 2.6, 9);
    const e = egg * rnd(0.6, 1.2);
    const holeShift = (band * 0.35) * rnd(0.3, 1);
    // stalk: a gently bent cord from the node to the ring
    const bendS = rnd(-0.12, 0.12) * L;
    const sx = node.x + ux * nodeR;
    const sy = node.y + uy * nodeR;
    const exR = rr * (1 + e);
    const ex = ccx - ux * exR * 0.95;
    const ey = ccy - uy * exR * 0.95;
    const sp = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const bb = Math.sin(Math.PI * t) * bendS;
      sp.push({ x: sx + (ex - sx) * t - uy * bb, y: sy + (ey - sy) * t + ux * bb });
    }
    stalks.push({ pts: sp, w: cordW * 0.85 });
    rings.push({ x: ccx, y: ccy, r: rr, band: band, e: e, back: a + Math.PI, shift: holeShift, w: cordW });
  }
  // the stem and stalks are drawn as crochet cords with the fan
  const cords = el.stems.concat(stalks);
  el.stems = [];

  el.loopFan = { node: { x: node.x, y: node.y, r: nodeR }, rings: rings, cordW: cordW, cords: cords };

  // the whole fan is a keep-out circle for wandering threads and rungs
  let zx = node.x;
  let zy = node.y;
  for (const r of rings) {
    zx += r.x;
    zy += r.y;
  }
  zx /= rings.length + 1;
  zy /= rings.length + 1;
  let zr = hyp(zx, zy, node.x, node.y) + nodeR;
  for (const r of rings) zr = Math.max(zr, hyp(zx, zy, r.x, r.y) + r.r * (1 + r.e));
  const pad = 3;
  const parts = [{ x: node.x, y: node.y, r: nodeR + pad }];
  for (const r of rings) parts.push({ x: r.x, y: r.y, r: r.r * (1 + r.e) + pad });
  for (const cd of cords) {
    for (const q of resamplePath(cd.pts, 8)) parts.push({ x: q.x, y: q.y, r: cd.w + pad });
  }
  el.keepOut = { x: zx, y: zy, r: zr + pad, parts: parts };
  el.stemBase = stemBase;
  el.style = egg > 0.3 ? "egg rings" : "round rings";
  return el;
}

// Deterministic shade jitter so drawing never consumes the random stream.
function stitchShade(i) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Resample a polyline at a fixed spacing.
function resamplePath(pts, gap) {
  const out = [{ x: pts[0].x, y: pts[0].y }];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = hyp(a.x, a.y, b.x, b.y);
    if (len < 1e-6) continue;
    let d = gap - carry;
    for (; d <= len; d += gap) out.push({ x: a.x + (b.x - a.x) * d / len, y: a.y + (b.y - a.y) * d / len });
    carry = len - (d - gap);
  }
  return out;
}

// A crochet-covered cord: a dark core with slanted stitch knobs packed along it.
function drawCrochetCord(pts, w, v) {
  if (pts.length < 2) return;
  const ctx = threadCtx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = grey(v * 0.62, 1);
  ctx.lineWidth = w;
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.stroke();
  const gap = Math.max(1.4, w * 0.62);
  const sp = resamplePath(pts, gap);
  // knobs are gathered into a few shade groups and drawn in one go per group
  // (far fewer canvas calls, which keeps the 3x Save PNG redraw quick)
  const groups = [new Path2D(), new Path2D(), new Path2D()];
  const outline = new Path2D();
  for (let i = 0; i < sp.length; i++) {
    const a = sp[Math.max(0, i - 1)];
    const b = sp[Math.min(sp.length - 1, i + 1)];
    const ang = Math.atan2(b.y - a.y, b.x - a.x) + 0.75;
    const g = groups[Math.min(2, Math.floor(stitchShade(i + sp.length) * 3))];
    const ex = sp[i].x + Math.cos(ang) * w * 0.56;
    const ey = sp[i].y + Math.sin(ang) * w * 0.56;
    g.moveTo(ex, ey);
    g.ellipse(sp[i].x, sp[i].y, w * 0.56, w * 0.3, ang, 0, Math.PI * 2);
    outline.moveTo(ex, ey);
    outline.ellipse(sp[i].x, sp[i].y, w * 0.56, w * 0.3, ang, 0, Math.PI * 2);
  }
  groups.forEach((g, k) => {
    ctx.fillStyle = grey(v * (0.9 + 0.1 * (k + 0.5) / 3), 1);
    ctx.fill(g);
  });
  ctx.strokeStyle = "rgba(0,0,0,0.42)";
  ctx.lineWidth = 0.42;
  ctx.stroke(outline);
}

// A band of crochet stitches between two matched edges (isClosed or open):
// each stitch is a column from the inner to the outer edge, topped by a knob,
// so the band reads as worked single crochet.
function drawCrochetBand(outer, inner, isClosed, v, rows) {
  const ctx = threadCtx;
  const N = Math.min(outer.length, inner.length);
  if (N < 2) return;
  ctx.lineJoin = "round";
  // base
  ctx.fillStyle = grey(v * 0.62, 1);
  ctx.beginPath();
  for (let i = 0; i < N; i++) (i ? ctx.lineTo(outer[i].x, outer[i].y) : ctx.moveTo(outer[i].x, outer[i].y));
  if (isClosed) {
    ctx.closePath();
    for (let i = N - 1; i >= 0; i--) (i === N - 1 ? ctx.moveTo(inner[i].x, inner[i].y) : ctx.lineTo(inner[i].x, inner[i].y));
    ctx.closePath();
    ctx.fill("evenodd");
  } else {
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(inner[i].x, inner[i].y);
    ctx.closePath();
    ctx.fill();
  }
  const last = isClosed ? N : N - 1;
  const mixPt = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  // stitches are gathered into a few shade groups and drawn in one go per group
  const cols = [new Path2D(), new Path2D(), new Path2D()];
  const knobs = [new Path2D(), new Path2D()];
  const colLines = new Path2D();
  const knobLines = new Path2D();
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % N;
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows;
      const t1 = (r + 1) / rows;
      const a0 = mixPt(inner[i], outer[i], t0);
      const b0 = mixPt(inner[j], outer[j], t0);
      const a1 = mixPt(inner[i], outer[i], t1);
      const b1 = mixPt(inner[j], outer[j], t1);
      // a stitch column, slightly narrower than its slot so dark gaps show
      const ia = mixPt(a0, b0, 0.1), ib = mixPt(a0, b0, 0.9);
      const oa = mixPt(a1, b1, 0.08), ob = mixPt(a1, b1, 0.92);
      for (const pth of [cols[Math.min(2, Math.floor(stitchShade(i * 3 + r) * 3))], colLines]) {
        pth.moveTo(ia.x, ia.y);
        pth.lineTo(ib.x, ib.y);
        pth.lineTo(ob.x, ob.y);
        pth.lineTo(oa.x, oa.y);
        pth.closePath();
      }
      // the stitch's knob (its top loop)
      const m = mixPt(a1, b1, 0.5);
      // a knob is never wider than its stitch row, however far apart the edge points are
      const rowW = hyp(a0.x, a0.y, a1.x, a1.y);
      const kr = clampv(Math.min(hyp(a1.x, a1.y, b1.x, b1.y) * 0.5, rowW * 0.45), 0.6, 2.4);
      for (const pth of [knobs[stitchShade(i + 7 * r) < 0.5 ? 0 : 1], knobLines]) {
        pth.moveTo(m.x + kr, m.y);
        pth.arc(m.x, m.y, kr, 0, Math.PI * 2);
      }
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.42)";
  ctx.lineWidth = 0.45;
  cols.forEach((pth, k) => {
    ctx.fillStyle = grey(v * (0.86 + 0.14 * (k + 0.5) / 3), 1);
    ctx.fill(pth);
  });
  ctx.stroke(colLines);
  knobs.forEach((pth, k) => {
    ctx.fillStyle = grey(v * (0.95 + 0.05 * (k + 0.5) / 2), 1);
    ctx.fill(pth);
  });
  ctx.stroke(knobLines);
}

// Offset an open or isClosed path to both sides by half a width.
function offsetEdges(pts, w, isClosed) {
  const outer = [];
  const inner = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[isClosed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = pts[isClosed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const hw = (pts[i].w !== undefined ? pts[i].w : w) * 0.5;
    outer.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
    inner.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
  }
  return { outer: outer, inner: inner };
}

// A small wrapped knot: a bright bead with two dark wraps.
function drawWrappedKnot(x, y, r, rot, v) {
  const ctx = threadCtx;
  ctx.fillStyle = grey(v, 1);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.2, r, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (const f of [-0.35, 0.35]) {
    const cx = x + Math.cos(rot) * r * f * 1.2;
    const cy = y + Math.sin(rot) * r * f * 1.2;
    ctx.moveTo(cx - Math.sin(rot) * r * 0.85, cy + Math.cos(rot) * r * 0.85);
    ctx.lineTo(cx + Math.sin(rot) * r * 0.85, cy - Math.cos(rot) * r * 0.85);
  }
  ctx.stroke();
}

function drawLoopFan(lf, v) {
  // stem, tail and stalks: crochet-covered cords
  for (const c of lf.cords) drawCrochetCord(c.pts, Math.max(2.4, c.w * 1.3), v);

  // rings: thick bands of single crochet, round or egg-shaped, hole off-centre
  for (const r of lf.rings) {
    const n = Math.max(16, Math.round(2 * Math.PI * r.r * (1 + r.e * 0.5) / 2.3));
    const outer = [];
    const inner = [];
    const hx = r.x - Math.cos(r.back) * r.shift;
    const hy = r.y - Math.sin(r.back) * r.shift;
    for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * k / n;
      const c = Math.max(0, Math.cos(a - r.back));
      const ro = r.r * (1 + r.e * c * c);
      const ri = Math.max(1.5, (r.r - r.band) * (1 + r.e * 0.8 * c * c));
      outer.push({ x: r.x + Math.cos(a) * ro, y: r.y + Math.sin(a) * ro });
      inner.push({ x: hx + Math.cos(a) * ri, y: hy + Math.sin(a) * ri });
    }
    drawCrochetBand(outer, inner, true, v, r.band >= 6 ? 2 : 1);
  }

  // the small centre ring where the cords meet
  const nr = lf.node.r;
  const n = Math.max(14, Math.round(2 * Math.PI * (nr + 1) / 2.2));
  const outer = [];
  const inner = [];
  for (let k = 0; k < n; k++) {
    const a = 2 * Math.PI * k / n;
    outer.push({ x: lf.node.x + Math.cos(a) * (nr + 1.2), y: lf.node.y + Math.sin(a) * (nr + 1.2) });
    inner.push({ x: lf.node.x + Math.cos(a) * Math.max(1, nr - 2.2), y: lf.node.y + Math.sin(a) * Math.max(1, nr - 2.2) });
  }
  drawCrochetBand(outer, inner, true, v, 1);
}

// Keeps the part of the net inside the motif. Threads that leave it end on the cord.
function cutNetToPatch(net, patch, P) {
  const inset = patch.cordW * 0.5 + 0.6;
  const V = net.vx.length;
  const inside = new Uint8Array(V);

  for (let v = 0; v < V; v++) {
    inside[v] = insidePatch(patch, net.vx[v], net.vy[v], inset) ? 1 : 0;
  }

  const threads = [];

  // Torn nets merge neighbouring cells; only cut where no loose end is left.
  const degree = new Uint8Array(V);
  for (const ed of net.edges) {
    if (inside[ed[0]] || inside[ed[1]]) {
      degree[ed[0]]++;
      degree[ed[1]]++;
    }
  }

  for (let e = 0; e < net.edges.length; e++) {
    const A = net.edges[e][0];
    const B = net.edges[e][1];
    const ia = inside[A];
    const ib = inside[B];
    if (!ia && !ib) continue;

    let x1 = net.vx[A];
    let y1 = net.vy[A];
    let x2 = net.vx[B];
    let y2 = net.vy[B];
    let anchored = false;

    if (!ia || !ib) {
      const inX = ia ? x1 : x2;
      const inY = ia ? y1 : y2;
      const outX = ia ? x2 : x1;
      const outY = ia ? y2 : y1;
      let lo = 0;
      let hi = 1;
      for (let it = 0; it < 12; it++) {
        const mid = (lo + hi) / 2;
        if (insidePatch(patch, inX + (outX - inX) * mid, inY + (outY - inY) * mid, inset)) lo = mid;
        else hi = mid;
      }
      const px = inX + (outX - inX) * hi;
      const py = inY + (outY - inY) * hi;
      if (ia) {
        x2 = px;
        y2 = py;
      } else {
        x1 = px;
        y1 = py;
      }
      anchored = true;
    }

    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1.2) continue;

    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    if (!anchored && P.torn > 0 && degree[A] >= 3 && degree[B] >= 3 && rnd() < P.torn * 1.6) {
      degree[A]--;
      degree[B]--;
      continue;
    }

    const kind = net.kinds ? net.kinds[e] : "mesh";
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    let bow;

    if (kind === "ring") {
      const towardCentre = ((patch.cx - mx) * nx + (patch.cy - my) * ny) > 0 ? 1 : -1;
      bow = towardCentre * len * 0.12;
    } else if (kind === "spoke") {
      bow = rnd(-0.03, 0.03) * len;
    } else if (kind === "arm") {
      bow = 0;
    } else if (kind === "cring" && patch.spiral) {
      const away = ((mx - patch.spiral.cx) * nx + (my - patch.spiral.cy) * ny) > 0 ? 1 : -1;
      bow = away * len * (0.1 + rnd(-0.04, 0.04));
    } else {
      bow = rnd(-1, 1) * len * (0.03 + 0.12 * P.amount);
    }

    threads.push({
      x1: x1, y1: y1, x2: x2, y2: y2,
      qx: mx + nx * bow, qy: my + ny * bow,
      d: hyp(mx, my, patch.cx, patch.cy),
      e: e, a: A, b: B,
      edgeEnd: anchored ? (ia ? B : A) : -1
    });
  }

  // Drawn from the centre outward.
  threads.sort((p, q) => p.d - q.d);
  return threads;
}

// ---------------------------------------------------------------------------
// 16. SCALLOPED FANS on the free edge (speech)
// ---------------------------------------------------------------------------

function placeFans(patch, P) {
  const fans = [];
  const K = patch.K;
  const L = clampv(patch.rMean * 0.42, 22, 44);

  let start = -1;
  for (let k = 0; k < K; k++) if (!patch.free[k]) { start = k; break; }
  if (start < 0) start = 0;

  const runs = [];
  let run = [];
  for (let st = 0; st <= K; st++) {
    const idx = (start + st) % K;
    if (st < K && patch.free[idx]) {
      run.push(idx);
    } else {
      if (run.length > 2) runs.push(run);
      run = [];
    }
  }

  for (const r of runs) {
    const cum = [0];
    for (let q = 1; q < r.length; q++) {
      const a = patch.pts[r[q - 1]];
      const b = patch.pts[r[q]];
      cum.push(cum[q - 1] + hyp(a.x, a.y, b.x, b.y));
    }
    const total = cum[cum.length - 1];
    const m = Math.floor(total / L);
    if (m < 1) continue;
    const s0 = (total - m * L) / 2;
    const at = arcPos => {
      let q = 0;
      while (q < cum.length - 1 && cum[q + 1] < arcPos) q++;
      return q;
    };

    for (let j = 0; j < m; j++) {
      const qa = at(s0 + j * L);
      const qb = at(s0 + (j + 1) * L);
      const qm = at(s0 + (j + 0.5) * L);
      const A = patch.pts[r[qa]];
      const B = patch.pts[r[qb]];
      const O = patch.pts[r[qm]];
      const hw = hyp(A.x, A.y, B.x, B.y) / 2;
      if (hw < 8) continue;

      const ux = (B.x - A.x) / (2 * hw);
      const uy = (B.y - A.y) / (2 * hw);
      let nx = -uy;
      let ny = ux;
      const n0 = patch.nrm[r[qm]];
      if (nx * n0.x + ny * n0.y < 0) {
        nx = -nx;
        ny = -ny;
      }
      const bcx = (A.x + B.x) / 2;
      const bcy = (A.y + B.y) / 2;
      const depth = hw * (0.85 + rnd(-0.1, 0.1) * P.amount);

      const edge = [];
      let ok = true;
      for (let q = 0; q <= 16; q++) {
        const th = Math.PI * (1 - q / 16);
        const x = bcx + ux * hw * Math.cos(th) + nx * depth * Math.sin(th);
        const y = bcy + uy * hw * Math.cos(th) + ny * depth * Math.sin(th);
        const M = LACE_RULES.margin;
        if (x < M || x > CANVAS_W - M || y < M || y > CANVAS_H - M || clearanceAt(x, y) < LACE_RULES.gap * 0.6) {
          ok = false;
          break;
        }
        edge.push({ x: x, y: y });
      }
      if (!ok) continue;
      const tip = edge[8];
      if (hyp(tip.x, tip.y, O.x, O.y) < 7) continue;

      fans.push({ edge: edge, ox: O.x, oy: O.y, bcx: bcx, bcy: bcy });
      for (let q = qa; q <= qb; q++) patch.fanCover[r[q]] = 1;
    }
  }

  return fans;
}

function fanElements(fan, P) {
  const el = newElements();
  const nSp = Math.round(blendNum(7, 11, P.pitchN));
  const sep = 0.7 + P.meshW * 0.4;
  const pts = fan.edge;

  const edgeAt = t => {
    const pos = t * (pts.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const f = pos - i0;
    return { x: pts[i0].x * (1 - f) + pts[i1].x * f, y: pts[i0].y * (1 - f) + pts[i1].y * f };
  };

  for (let i = 0; i < nSp; i++) {
    const e = edgeAt((i + 0.5) / nSp);
    for (const pl of twistedPair(fan.ox, fan.oy, e.x, e.y, sep, 6)) el.pairs.push(pl);
  }
  for (const f of [0.45, 0.72]) {
    el.lines.push(pts.map(p => ({ x: fan.ox + (p.x - fan.ox) * f, y: fan.oy + (p.y - fan.oy) * f })));
  }

  // picots along the scallop
  const pr = 1.0 + P.meshW * 0.5;
  for (let q = 1; q < pts.length - 1; q += 2) {
    const dx = pts[q].x - fan.bcx;
    const dy = pts[q].y - fan.bcy;
    const d = Math.hypot(dx, dy) || 1;
    el.dots.push({ x: pts[q].x + dx / d * (pr + 1.2), y: pts[q].y + dy / d * (pr + 1.2), r: pr });
  }
  return el;
}

// Fans claim their space so later motifs and brides respect them.
function occupyFan(fan, patch) {
  const G = LACE_RULES.grid;
  const poly = fan.edge;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of poly) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  for (let iy = Math.max(0, Math.floor(y0 / G)); iy <= Math.min(GRID_H - 1, Math.ceil(y1 / G)); iy++) {
    for (let ix = Math.max(0, Math.floor(x0 / G)); ix <= Math.min(GRID_W - 1, Math.ceil(x1 / G)); ix++) {
      if (pointInPolygon((ix + 0.5) * G, (iy + 0.5) * G, poly)) clearField[iy * GRID_W + ix] = 0;
    }
  }

  const reach = Math.ceil(LACE_RULES.clearCap / G);
  for (let q = 0; q < poly.length; q += 2) {
    const p = poly[q];
    const gx = Math.floor(p.x / G);
    const gy = Math.floor(p.y / G);
    for (let iy = gy - reach; iy <= gy + reach; iy++) {
      if (iy < 0 || iy >= GRID_H) continue;
      for (let ix = gx - reach; ix <= gx + reach; ix++) {
        if (ix < 0 || ix >= GRID_W) continue;
        const idx = iy * GRID_W + ix;
        const d = hyp((ix + 0.5) * G, (iy + 0.5) * G, p.x, p.y);
        if (d < clearField[idx]) clearField[idx] = d;
      }
    }
  }

  for (const p of poly) {
    const dx = p.x - fan.bcx;
    const dy = p.y - fan.bcy;
    const d = Math.hypot(dx, dy) || 1;
    const key0 = cordKey(Math.floor(p.x / CORD_HASH), Math.floor(p.y / CORD_HASH));
    let cell = cordHash.get(key0);
    if (!cell) {
      cell = [];
      cordHash.set(key0, cell);
    }
    cell.push({ x: p.x, y: p.y, nx: dx / d, ny: dy / d, pid: patch.id });
  }
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------
// 17. BRIDES, LEGS AND PICOTS
// ---------------------------------------------------------------------------

function cordKey(ix, iy) { return ix * 10007 + iy; }

function insertCord(patch) {
  for (let k = 0; k < patch.K; k++) {
    const p = patch.pts[k];
    const key0 = cordKey(Math.floor(p.x / CORD_HASH), Math.floor(p.y / CORD_HASH));
    let cell = cordHash.get(key0);
    if (!cell) {
      cell = [];
      cordHash.set(key0, cell);
    }
    cell.push({ x: p.x, y: p.y, nx: patch.nrm[k].x, ny: patch.nrm[k].y, pid: patch.id });
  }
}

function nearestCord(x, y, maxD, excludePid) {
  const reach = Math.ceil(maxD / CORD_HASH);
  const gx = Math.floor(x / CORD_HASH);
  const gy = Math.floor(y / CORD_HASH);
  let best = null;
  let bestD = maxD;

  for (let iy = gy - reach; iy <= gy + reach; iy++) {
    for (let ix = gx - reach; ix <= gx + reach; ix++) {
      const cell = cordHash.get(cordKey(ix, iy));
      if (!cell) continue;
      for (const q of cell) {
        if (q.pid === excludePid) continue;
        const d = hyp(x, y, q.x, q.y);
        if (d < bestD) {
          bestD = d;
          best = q;
        }
      }
    }
  }

  return best ? { q: best, d: bestD } : null;
}

// Short bars across the gap to neighbouring motifs.
function findBrides(patch, P) {
  const bars = [];
  if (patches.length === 0) return bars;

  const maxD = LACE_RULES.brideMaxGap + P.cordW;
  const spacing = Math.max(5, P.cell * 0.7 + 3);
  let arcLen = 0;
  let lastArc = -1e9;

  for (let k = 0; k < patch.K; k++) {
    const p = patch.pts[k];
    if (k > 0) arcLen += hyp(patch.pts[k - 1].x, patch.pts[k - 1].y, p.x, p.y);
    if (arcLen - lastArc < spacing) continue;

    const hit = nearestCord(p.x, p.y, maxD);
    if (!hit) continue;

    const q = hit.q;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = hit.d;
    if (d < 2) continue;
    if ((dx * patch.nrm[k].x + dy * patch.nrm[k].y) / d < 0.5) continue;
    if ((-dx * q.nx - dy * q.ny) / d < 0.2) continue;

    bars.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, pid: q.pid, picot: rnd() < P.picots * 0.5 });
    lastArc = arcLen;
  }

  return bars;
}

// A motif that touches nothing is tied to the lace with a few long threads.
function findLegs(patch) {
  const cand = [];
  for (let k = 0; k < patch.K; k += 3) {
    const p = patch.pts[k];
    const hit = nearestCord(p.x, p.y, LACE_RULES.legReach);
    if (hit) cand.push({ k: k, q: hit.q, d: hit.d });
  }
  cand.sort((a, b) => a.d - b.d);

  const chosen = [];
  for (const c of cand) {
    if (chosen.length >= 3) break;
    const apart = chosen.every(o => {
      const dk = Math.abs(o.k - c.k);
      return Math.min(dk, patch.K - dk) >= patch.K / 8;
    });
    if (apart) chosen.push(c);
  }

  return chosen.map(c => ({
    x1: patch.pts[c.k].x, y1: patch.pts[c.k].y,
    x2: c.q.x, y2: c.q.y, pid: c.q.pid, picot: false, leg: true
  }));
}

// Tiny loops (picots) on the free edge.
function placePicots(patch, P) {
  if (P.outline === "none") return [];
  const out = [];
  if (P.picots < 0.05) return out;

  const spacing = blendNum(18, 8, P.picots);
  const pr = 1.1 + P.cordW * 0.35;
  let arcLen = 0;
  let last = -1e9;

  for (let k = 0; k < patch.K; k++) {
    const p = patch.pts[k];
    if (k > 0) arcLen += hyp(patch.pts[k - 1].x, patch.pts[k - 1].y, p.x, p.y);
    if (!patch.free[k] || patch.fanCover[k] || arcLen - last < spacing) continue;
    last = arcLen;
    if (rnd() > 0.35 + 0.65 * P.picots) continue;

    const off = patch.widths[k] / 2 + pr * 0.9;
    out.push({ x: p.x + patch.nrm[k].x * off, y: p.y + patch.nrm[k].y * off, r: pr });
  }

  return out;
}

// ---------------------------------------------------------------------------
// 18. WANDERING THREADS
// ---------------------------------------------------------------------------

function lerpAngle(a, b, t) {
  const d = (((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * t;
}

function buildWanderers(patch, P, c) {
  const W = WANDER_RULES;
  const amount = P.amount;
  const out = [];
  if (amount <= 0.01) return out;

  const count = Math.min(
    W.maxPerSound,
    Math.round(amount * (W.countBase + W.countNoise * c.noisy + W.countDuration * c.durN) * rnd(0.6, 1.3))
  );

  for (let i = 0; i < count; i++) {
    const targets = chooseWanderTargets(patch, { x: patch.cx, y: patch.cy }, amount);

    // Leave from the part of the outline that faces the target.
    const tx = targets[0].x - patch.cx;
    const ty = targets[0].y - patch.cy;
    const tm = Math.hypot(tx, ty) || 1;
    const ranked = [];
    for (let k = 0; k < patch.K; k++) {
      ranked.push({ k: k, s: (patch.nrm[k].x * tx + patch.nrm[k].y * ty) / tm });
    }
    ranked.sort((a, b) => b.s - a.s);
    const k = ranked[Math.floor(rnd(Math.min(6, ranked.length)))].k;
    let p = patch.pts[k];
    const n = patch.nrm[k];
    let heading = Math.atan2(n.y, n.x) + rnd(-0.4, 0.4);
    if (patch.stemBase) {
      // a whisper's threads leave from the end of its stem
      p = patch.stemBase;
      heading = Math.atan2(p.y - patch.cy, p.x - patch.cx) + rnd(-0.6, 0.6);
    }

    const strand = makeStrand({ x: p.x, y: p.y }, heading, targets, c, amount);
    if (strand.pts.length < 4) continue;
    out.push(strand);
    occupyPath(strand.pts);

    // Noisy sounds branch.
    if (rnd() < amount * (0.25 + 0.5 * c.noisy) && strand.ctrl.length > 8) {
      const j = Math.floor(rnd(3, strand.ctrl.length - 3));
      const bp = strand.ctrl[j];
      if (keepOutAt(bp.x, bp.y, 6)) continue;
      const bh = strand.heads[j] + (rnd() < 0.5 ? 1 : -1) * rnd(0.8, 1.6);
      const branch = makeStrand({ x: bp.x, y: bp.y }, bh, chooseWanderTargets(patch, bp, amount), c, amount);
      if (branch.pts.length >= 4) {
        branch.junction = { x: bp.x, y: bp.y };
        out.push(branch);
        occupyPath(branch.pts);
      }
    }
  }

  return out;
}

// Aim for blank space inside the lace: gaps between motifs (not the open
// canvas beyond them), preferably not yet threaded, so threads fill the empty
// gaps first. Sometimes the thread then ties on to the nearest motif across it.
function chooseWanderTargets(patch, from, amount) {
  const M = LACE_RULES.margin + 6;
  const reach = blendNum(120, 240, amount);
  const G = WANDER_RULES;
  let best = null;
  let bestScore = -1;

  for (let t = 0; t < 48; t++) {
    const ang = rnd(Math.PI * 2);
    const d = rnd(30, reach);
    const x = from.x + Math.cos(ang) * d;
    const y = from.y + Math.sin(ang) * d;
    if (x < M || x > CANVAS_W - M || y < M || y > CANVAS_H - M) continue;

    const mc = motifClearAt(x, y);
    if (mc < G.gapMin || mc > G.gapMax) continue;
    if (keepOutAt(x, y, 3)) continue;
    const tc = threadClearAt(x, y);
    const fit = Math.exp(-Math.pow((mc - G.gapBest) / (G.gapMax * 0.5), 2));
    const score = fit * (0.3 + Math.min(tc, 60) / 60) / (1 + d / reach) * rnd(0.85, 1.15);
    if (score > bestScore) {
      bestScore = score;
      best = { x: x, y: y };
    }
  }

  if (!best) {
    const a = rnd(Math.PI * 2);
    const d = rnd(40, 100);
    best = {
      x: clampv(from.x + Math.cos(a) * d, M, CANVAS_W - M),
      y: clampv(from.y + Math.sin(a) * d, M, CANVAS_H - M)
    };
  }

  const targets = [{ x: best.x, y: best.y, tied: false }];
  if (patches.length > 1 && rnd() < WANDER_RULES.tieChance) {
    const hit = nearestCord(best.x, best.y, 220, patch.id);
    if (hit && !keepOutAt(hit.q.x, hit.q.y, 2)) targets.push({ x: hit.q.x, y: hit.q.y, tied: true });
  }
  return targets;
}


// Whisper fans are kept clear of wandering threads.
function keepOutAt(x, y, pad) {
  for (const z of keepOut) {
    if (hyp(x, y, z.x, z.y) >= z.r + pad) continue;
    for (const c of z.parts) {
      if (hyp(x, y, c.x, c.y) < c.r + pad) return c;
    }
  }
  return null;
}

// Tether threads: from the top of each whisper ring (the point facing away
// from its stalk), a thin straight thread to the closest piece of lace: a
// motif edge, a wandering thread, or a ring of another whisper. A ring with
// nothing in reach waits, and is tried again whenever new lace arrives.
function tetherRing(job) {
  const r = job.ring;
  const zone = job.zone;
  const ux = -Math.cos(r.back);
  const uy = -Math.sin(r.back);
  const tx = r.x + ux * r.r;
  const ty = r.y + uy * r.r;
  const segmentClear = (x2, y2) => {
    const len = hyp(tx, ty, x2, y2);
    const n = Math.max(2, Math.ceil(len / 4));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = tx + (x2 - tx) * t;
      const y = ty + (y2 - ty) * t;
      for (const c of zone.parts) {
        if (c === job.skip) continue;
        if (hyp(x, y, c.x, c.y) < c.r - 3) return false;
      }
      if (t > 0.06 && t < 0.94) {
        for (const pt of patches) {
          if (pt.id === job.pid || pt.stemBase) continue;
          if (hyp(x, y, pt.cx, pt.cy) > pt.rMax) continue;
          if (insidePatch(pt, x, y, 1)) return false;
        }
      }
      for (const z of keepOut) {
        if (z === zone || hyp(x, y, z.x, z.y) > z.r) continue;
        for (const c of z.parts) if (hyp(x, y, c.x, c.y) < c.r - 4 - LACE_RULES.gap) return false;
      }
    }
    return true;
  };
  // try near targets first; an outward-facing target wins over one behind
  for (const reach of [110, 200]) {
    const cands = [];
    const add = (x, y) => {
      const d = hyp(tx, ty, x, y);
      if (d < 3 || d > reach) return;
      const facing = ((x - tx) * ux + (y - ty) * uy) / d;
      if (facing < -0.35) return;
      cands.push({ x: x, y: y, d: d * (facing < 0 ? 1.6 : 1) });
    };
    const hit = nearestCord(tx, ty, reach);
    if (hit) add(hit.q.x, hit.q.y);
    for (const q of threadPts) {
      if (Math.abs(q.x - tx) < reach && Math.abs(q.y - ty) < reach) add(q.x, q.y);
    }
    for (const w of whisperRings) {
      if (w.pid === job.pid) continue;
      const d = hyp(tx, ty, w.x, w.y);
      if (d < 1e-3) continue;
      add(w.x + (tx - w.x) / d * w.r, w.y + (ty - w.y) / d * w.r);
    }
    // motif edges in other directions (nearestCord gives only the single closest)
    for (let k = 0; k < 12; k++) {
      const a = Math.atan2(uy, ux) + (k - 5.5) * 0.22;
      const h2 = nearestCord(tx + Math.cos(a) * reach * 0.5, ty + Math.sin(a) * reach * 0.5, reach * 0.5);
      if (h2) add(h2.q.x, h2.q.y);
    }
    cands.sort((p, q) => p.d - q.d);
    for (const c of cands.slice(0, 16)) {
      if (segmentClear(c.x, c.y)) return [{ x: tx, y: ty }, { x: c.x, y: c.y }];
    }
  }
  return null;
}

function queueTethers(lines, job) {
  if (!lines.length) return;
  laceStats.tethers += lines.length;
  enqueue(() => drawPolys(lines, job.w, job.col));
}

// Retry every waiting ring (after a new motif or new threads appear).
// A small time budget per call keeps the editor's loop protection happy;
// whatever is left over is tried after the next sound.
function retryTethers() {
  const still = [];
  const t0 = performance.now();
  for (let i = 0; i < pendingTethers.length; i++) {
    const job = pendingTethers[i];
    if (performance.now() - t0 > 20) {
      still.push(job);
      continue;
    }
    const tline = tetherRing(job);
    if (tline) queueTethers([tline], job);
    else still.push(job);
  }
  pendingTethers = still;
}

// Does a planned fan land on any existing wandering thread?
function fanHitsThreads(z) {
  for (const q of threadPts) {
    if (hyp(q.x, q.y, z.x, z.y) >= z.r) continue;
    for (const c of z.parts) {
      if (hyp(q.x, q.y, c.x, c.y) < c.r - 2) return true;
    }
  }
  return false;
}

// Cut a strand at the first point that enters a fan.
function clipStrand(st) {
  for (let i = 1; i < st.pts.length; i++) {
    if (keepOutAt(st.pts[i].x, st.pts[i].y, 0)) {
      const keep = Math.max(1, i - 1);
      st.pts = st.pts.slice(0, keep);
      st.widths = st.widths.slice(0, keep);
      if (st.z) st.z = st.z.slice(0, keep);
      st.tied = false;
      st.knot = false;
      break;
    }
  }
  return st;
}

function makeStrand(start, heading, targets, c, amount) {
  if (keepOutAt(start.x, start.y, 0)) return { pts: [], widths: [], ctrl: [], heads: [], loops: 0 };
  const st = WANDER_RULES.style === "lissajous"
    ? lissajousStrand(start, heading, targets, c, amount)
    : walkStrand(start, heading, targets, c, amount, false);
  return clipStrand(st);
}

// The sound picks a frequency ratio: steady, low, tonal sounds get simple
// ratios; bright, noisy or unsteady ones get busier ratios.
function lissajousRatio(c) {
  const R = WANDER_RULES.lissRatios;
  const busy = clamp01(0.45 * c.pitchN + 0.35 * c.noisy + 0.2 * (1 - c.stability) + rnd(-0.08, 0.08));
  return R[Math.round(busy * (R.length - 1))];
}

// A travelling 3D Lissajous curve laid along the route to the target. The
// sideways swing (y) and forward swing (x) trace the figure as the thread
// moves on; when the forward swing outruns the travel it folds back into a
// loop. z is the depth, used for over / under. A free end closes in a small
// Lissajous knot sitting in the gap.
function lissajousStrand(start, heading, targets, c, amount) {
  const W = WANDER_RULES;
  const M = LACE_RULES.margin;
  const base = walkStrand(start, heading, targets, c, amount, true);
  const pts = [];
  for (let i = 0; i < base.pts.length - 1; i++) {
    pts.push(base.pts[i]);
    pts.push({ x: (base.pts[i].x + base.pts[i + 1].x) / 2, y: (base.pts[i].y + base.pts[i + 1].y) / 2 });
  }
  if (base.pts.length) pts.push(base.pts[base.pts.length - 1]);
  if (pts.length < 4) return base;

  const ratio = lissajousRatio(c);
  const fx = ratio[0];
  const fy = ratio[1];
  const fz = ratio[2];
  const ph = blendNum(0, Math.PI / 2, c.brightN);

  // arcPos length along the base route
  const arcPos = [0];
  for (let i = 1; i < pts.length; i++) arcPos.push(arcPos[i - 1] + hyp(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  const L = Math.max(1, arcPos[arcPos.length - 1]);
  // About one figure per thread (more for long sounds), but no swing shorter
  // than minWavelength, so the curve stays smooth instead of zig-zagging.
  const figures = blendNum(0.5, 1.5, c.durN) * (0.6 + 0.6 * amount);
  const fmax = Math.max(fx, fy, fz);
  const omega = Math.min(2 * Math.PI * figures / L, 2 * Math.PI / (W.minWavelength * fmax));
  const side = Math.min(W.lissSide * (0.5 + 0.7 * c.loud) * (0.6 + 0.8 * amount),
    0.3 * 2 * Math.PI / (fy * omega));
  const fwd = Math.min(W.lissForwardMax, W.lissLoopiness * (0.7 + 0.6 * amount) / (fx * omega));

  const out = [];
  const z = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const tm = Math.hypot(tx, ty) || 1;
    tx /= tm;
    ty /= tm;
    const th = arcPos[i] * omega;
    // swings fade in at the start and out at a tied end, so the thread lands cleanly
    const edgeD = Math.min(pts[i].x - M, CANVAS_W - M - pts[i].x, pts[i].y - M, CANVAS_H - M - pts[i].y);
    const env = Math.min(1, arcPos[i] / 25, base.tied ? (L - arcPos[i]) / 25 : 1,
      clamp01((edgeD - 2) / (side + fwd + 1)));
    const u = fwd * Math.sin(fx * th + ph) * env;
    const v = side * Math.sin(fy * th) * env;
    out.push({
      x: clampv(pts[i].x + tx * u - ty * v, M, CANVAS_W - M),
      y: clampv(pts[i].y + ty * u + tx * v, M, CANVAS_H - M)
    });
    z.push(Math.sin(fz * th));
  }

  // Free end: a closed knot of the same ratio, starting where the thread stops.
  let knot = false;
  if (!base.tied) {
    const end = out[out.length - 1];
    const room = motifClearAt(end.x, end.y);
    const r = clampv(room * 0.75, W.knotMin, W.knotMax) * (0.7 + 0.5 * c.loud);
    const ay = rnd(Math.PI * 2);
    const ax = rnd(0.2, 0.9);
    const kp = t => {
      const x = Math.sin(fx * t + ph);
      const y = Math.sin(fy * t);
      const zz = Math.sin(fz * t);
      const x1 = x * Math.cos(ay) + zz * Math.sin(ay);
      const z1 = -x * Math.sin(ay) + zz * Math.cos(ay);
      return { x: x1, y: y * Math.cos(ax) - z1 * Math.sin(ax), z: y * Math.sin(ax) + z1 * Math.cos(ax) };
    };
    // Centre the knot so its start meets the thread, then nudge it inside the canvas.
    const k0 = kp(0);
    const cx = clampv(end.x - k0.x * r, M + r, CANVAS_W - M - r);
    const cy = clampv(end.y - k0.y * r, M + r, CANVAS_H - M - r);
    const sx = cx + k0.x * r;
    const sy = cy + k0.y * r;
    const gapLen = hyp(end.x, end.y, sx, sy);
    for (let q = 1; q <= Math.ceil(gapLen / 3); q++) {
      const t = q / Math.ceil(gapLen / 3);
      out.push({ x: end.x + (sx - end.x) * t, y: end.y + (sy - end.y) * t });
      z.push(z[z.length - 1] * (1 - t) + k0.z * t);
    }
    const n = Math.max(140, Math.round(2 * Math.PI * r * fmax / 6));
    for (let q = 1; q <= n; q++) {
      const k = kp(2 * Math.PI * q / n);
      out.push({ x: clampv(cx + k.x * r, M, CANVAS_W - M), y: clampv(cy + k.y * r, M, CANVAS_H - M) });
      z.push(k.z);
    }
    knot = true;
  }

  const widths = out.map((p, i) => {
    const u = i / (out.length - 1);
    return blendNum(W.weightMin, W.weightMax, Math.pow(seriesAt(c.ampContour, Math.min(1, u * 1.3)), 0.8)) *
      (0.6 + 0.6 * c.loud) * (0.85 + 0.15 * z[i]);
  });

  return {
    ctrl: base.ctrl, heads: base.heads, pts: out, widths: widths, z: z,
    tied: base.tied, loops: knot ? 1 : 0, knot: knot,
    ratio: fx + ":" + fy + ":" + fz, junction: null
  };
}

// A wandering strand: steered to its target, bent by open space,
// wobbling with the pitch contour, with trochoid loops along the way.
function walkStrand(start, heading0, targets, c, amount, plain) {
  const W = WANDER_RULES;
  const M = LACE_RULES.margin;

  const ctrl = [{ x: start.x, y: start.y }];
  const heads = [heading0];
  let px = start.x;
  let py = start.y;
  let heading = heading0;

  // Legs: start -> waypoint (-> tie point). Progress runs over the whole path.
  const legLens = [];
  let lx = px;
  let ly = py;
  for (const t of targets) {
    legLens.push(hyp(lx, ly, t.x, t.y));
    lx = t.x;
    ly = t.y;
  }
  const totalDist = Math.max(1, legLens.reduce((a, b) => a + b, 0));
  let leg = 0;
  let target = targets[0];
  const lastTarget = targets[targets.length - 1];
  const stepLen = blendNum(W.stepLong, W.stepShort, c.pitchN);
  const wobAmp = plain ? 0.04 : blendNum(W.wobbleMin, W.wobbleMax, Math.max(c.noisy, amount * 0.6));
  const avoid = blendNum(W.avoidCalm, W.avoidWild, amount);
  const rough = Math.max(c.noisy, amount * 0.5);

  const loopCount = plain ? 0 : Math.round(c.durN * 2 + c.noisy + amount * 1.5 * rnd());
  const loopFracs = [];
  for (let j = 0; j < loopCount; j++) {
    loopFracs.push(clampv((j + 1) / (loopCount + 1) + rnd(-0.12, 0.12), 0.15, 0.85));
  }
  loopFracs.sort((a, b) => a - b);
  const loopR = clampv(blendNum(16, 6, c.pitchN) * (0.7 + 0.6 * amount), 5, 22);
  const loopPts = Math.round(blendNum(10, 6, c.brightN));

  let phase = rnd(Math.PI * 2);
  let loopIdx = 0;
  let loops = 0;
  const maxSteps = Math.min(W.maxSteps + 40, Math.ceil(totalDist / (stepLen * 0.6)) + 10 + loopCount * loopPts);

  for (let k = 0; k < maxSteps; k++) {
    let remaining = hyp(px, py, target.x, target.y);
    if (remaining < stepLen * 1.1) {
      if (leg >= targets.length - 1) break;
      leg++;
      target = targets[leg];
      remaining = Math.max(1, hyp(px, py, target.x, target.y));
    }
    let after = 0;
    for (let q = leg + 1; q < legLens.length; q++) after += legLens[q];
    const prog = clamp01(1 - (remaining + after) / totalDist);

    let vx = (target.x - px) / remaining;
    let vy = (target.y - py) / remaining;

    // Steer around motifs (threads themselves are not avoided).
    const cl = motifClearAt(px, py);
    if (cl > 0.5 && remaining > stepLen * 2) {
      const gx = motifClearAt(px + 8, py) - motifClearAt(px - 8, py);
      const gy = motifClearAt(px, py + 8) - motifClearAt(px, py - 8);
      const gm = Math.hypot(gx, gy);
      if (gm > 1e-4) {
        const wgt = avoid * clamp01(1 - cl / 40) * 1.5;
        vx += gx / gm * wgt;
        vy += gy / gm * wgt;
      }
    }

    // and steer firmly round whisper fans
    for (const z of keepOut) {
      if (hyp(px, py, z.x, z.y) > z.r + 12) continue;
      for (const zc of z.parts) {
        const dz = hyp(px, py, zc.x, zc.y);
        if (dz < zc.r + 10 && dz > 1e-3) {
          const shove = 1.4 * clamp01(1 - (dz - zc.r) / 10);
          vx += (px - zc.x) / dz * shove;
          vy += (py - zc.y) / dz * shove;
        }
      }
    }

    heading = lerpAngle(heading, Math.atan2(vy, vx), 0.45);
    phase += blendNum(0.12, 0.8, seriesAt(c.pitchContour, prog));

    const env = Math.min(1, k / 3, remaining / (stepLen * 4));
    const hd = heading + wobAmp * Math.sin(phase) * env;
    const reach = stepLen * (1 + (rnd() - 0.5) * 0.8 * rough);

    px = clampv(px + Math.cos(hd) * reach, M, CANVAS_W - M);
    py = clampv(py + Math.sin(hd) * reach, M, CANVAS_H - M);
    const zin = keepOutAt(px, py, 1);
    if (zin) {
      const dz = Math.max(1e-3, hyp(px, py, zin.x, zin.y));
      px = zin.x + (px - zin.x) / dz * (zin.r + 2);
      py = zin.y + (py - zin.y) / dz * (zin.r + 2);
    }
    ctrl.push({ x: px, y: py });
    heads.push(heading);

    if (loopIdx < loopFracs.length && prog >= loopFracs[loopIdx]) {
      if (remaining > loopR * 3 && !keepOutAt(px, py, loopR + 2)) {
        const turn = rnd() < 0.5 ? 1 : -1;
        const omega = 2 * Math.PI / loopPts;
        const speed = loopR * omega;
        const drift = speed * W.loopDrift;
        for (let q = 0; q < loopPts; q++) {
          const th = heading + turn * omega * q;
          px = clampv(px + Math.cos(th) * speed + Math.cos(heading) * drift, M, CANVAS_W - M);
          py = clampv(py + Math.sin(th) * speed + Math.sin(heading) * drift, M, CANVAS_H - M);
          ctrl.push({ x: px, y: py });
          heads.push(heading);
        }
        loops++;
      }
      loopIdx++;
    }
  }

  if (lastTarget.tied) {
    ctrl.push({ x: lastTarget.x, y: lastTarget.y });
    heads.push(heading);
  }

  const pts = sampleSpline(ctrl, W.sampleSpacing);
  const widths = pts.map((p, i) => {
    const u = pts.length > 1 ? i / (pts.length - 1) : 0;
    let w = blendNum(W.weightMin, W.weightMax, Math.pow(seriesAt(c.ampContour, u), 0.8)) * (0.6 + 0.6 * c.loud);
    if (!lastTarget.tied) w *= blendNum(1, 0.5, smoothstepv(0.85, 1, u));
    return w;
  });

  return { ctrl: ctrl, heads: heads, pts: pts, widths: widths, tied: lastTarget.tied, loops: loops, junction: null };
}

// Smooth curve through the control points, sampled every few pixels.
function sampleSpline(P, spacing) {
  const n = P.length;
  if (n < 2) return P.slice();

  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = P[i];
    const p1 = P[i + 1];
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(n - 1, i + 2)];
    const f0 = i === 0 ? 1 : 0.5;
    const f1 = i + 1 === n - 1 ? 1 : 0.5;
    const t0x = f0 * (p1.x - a.x);
    const t0y = f0 * (p1.y - a.y);
    const t1x = f1 * (b.x - p0.x);
    const t1y = f1 * (b.y - p0.y);
    const m = Math.max(2, Math.ceil(hyp(p0.x, p0.y, p1.x, p1.y) / spacing));

    for (let j = 0; j < m; j++) {
      const t = j / m;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      out.push({
        x: h00 * p0.x + h10 * t0x + h01 * p1.x + h11 * t1x,
        y: h00 * p0.y + h10 * t0y + h01 * p1.y + h11 * t1y
      });
    }
  }
  out.push({ x: P[n - 1].x, y: P[n - 1].y });
  return out;
}

// ---------------------------------------------------------------------------
// 19. RUNGS: Gabriel bars between wandering threads
// ---------------------------------------------------------------------------

function rungKey(ix, iy) { return ix * 10007 + iy; }

function nearThreadPts(x, y) {
  const H = RUNG_RULES.maxLen;
  const gx = Math.floor(x / H);
  const gy = Math.floor(y / H);
  const out = [];
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const cell = threadHash.get(rungKey(gx + a, gy + b));
      if (cell) for (const idx of cell) out.push(idx);
    }
  }
  return out;
}

// Samples points along the new threads and adds them to the shared pool.
// Returns the indices of the new points.
function addThreadPoints(strands) {
  const H = RUNG_RULES.maxLen;
  const fresh = [];
  for (const st of strands) {
    const sid = strandCounter++;
    let acc = 0;
    let along = 0;
    for (let i = 1; i < st.pts.length; i++) {
      const d = hyp(st.pts[i - 1].x, st.pts[i - 1].y, st.pts[i].x, st.pts[i].y);
      acc += d;
      along += d;
      if (acc < RUNG_RULES.spacing) continue;
      acc = 0;
      const idx = threadPts.length;
      threadPts.push({ x: st.pts[i].x, y: st.pts[i].y, s: sid, a: along });
      const k = rungKey(Math.floor(st.pts[i].x / H), Math.floor(st.pts[i].y / H));
      if (!threadHash.has(k)) threadHash.set(k, []);
      threadHash.get(k).push(idx);
      fresh.push(idx);
    }
  }
  return fresh;
}

// Gabriel test: p and q are joined when no other thread point lies inside the
// circle that has pq as its diameter. Only bars touching a new point are made;
// bars must be short, join different threads (or distant parts of one thread)
// and stay out of motifs.
function findRungs(fresh) {
  const R = RUNG_RULES;
  const isFresh = new Set(fresh);
  const out = [];

  for (const i of fresh) {
    const p = threadPts[i];
    for (const j of nearThreadPts(p.x, p.y)) {
      if (j === i || (isFresh.has(j) && j < i)) continue;
      const q = threadPts[j];
      const len = hyp(p.x, p.y, q.x, q.y);
      if (len < R.minLen || len > R.maxLen) continue;
      if (p.s === q.s && Math.abs(p.a - q.a) < R.sameThreadGap) continue;

      const mx = (p.x + q.x) / 2;
      const my = (p.y + q.y) / 2;
      if (motifClearAt(mx, my) < 3 || motifClearAt(p.x, p.y) < 3 || motifClearAt(q.x, q.y) < 3) continue;
      if (keepOutAt(mx, my, 2) || keepOutAt(p.x, p.y, 2) || keepOutAt(q.x, q.y, 2)) continue;

      const r2 = (len / 2) * (len / 2);
      let empty = true;
      for (const k of nearThreadPts(mx, my)) {
        if (k === i || k === j) continue;
        const o = threadPts[k];
        if ((o.x - mx) * (o.x - mx) + (o.y - my) * (o.y - my) < r2 - 1e-6) {
          empty = false;
          break;
        }
      }
      if (empty) out.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
    }
  }
  return out;
}

function queueRungDrawing(rungs, P) {
  const col = grey(P.tone.v * 0.92, 1);
  for (let i = 0; i < rungs.length; i += 25) {
    const slice = rungs.slice(i, i + 25);
    enqueue(() => drawTaperedRungs(slice, col));
  }
}

// Tapered like the specimen's edges: thick at both ends, thin in the middle.
function drawTaperedRungs(rungs, col) {
  const R = RUNG_RULES;
  const seg = 7;
  overCtx.lineCap = "round";
  overCtx.strokeStyle = col;
  for (const r of rungs) {
    for (let i = 0; i < seg; i++) {
      const tm = -1 + 2 * (i + 0.5) / seg;
      overCtx.lineWidth = R.thin + R.thick * tm * tm;
      overCtx.beginPath();
      overCtx.moveTo(r.x1 + (r.x2 - r.x1) * i / seg, r.y1 + (r.y2 - r.y1) * i / seg);
      overCtx.lineTo(r.x1 + (r.x2 - r.x1) * (i + 1) / seg, r.y1 + (r.y2 - r.y1) * (i + 1) / seg);
      overCtx.stroke();
    }
  }
}

// ---------------------------------------------------------------------------
// 20. REGIONS (which motifs are joined)
// ---------------------------------------------------------------------------

function findRoot(i) {
  while (patchParent[i] !== i) {
    patchParent[i] = patchParent[patchParent[i]];
    i = patchParent[i];
  }
  return i;
}

function joinPatches(a, b) {
  const ra = findRoot(a);
  const rb = findRoot(b);
  if (ra !== rb) patchParent[ra] = rb;
}

// How much of the canvas is taken: inside a motif, or within a few pixels of a
// wandering thread. Worked out twice a second, not every frame.
function filledPercent() {
  if (frameCount - filledCache.frame < 30) return filledCache.value;
  let used = 0;
  const n = GRID_W * GRID_H;
  for (let i = 0; i < n; i++) if (clearField[i] <= 0 || threadField[i] < 6) used++;
  filledCache = { frame: frameCount, value: Math.round(100 * used / n) };
  return filledCache.value;
}

// ---------------------------------------------------------------------------
// 21. ONE SOUND -> ONE MOTIF
// ---------------------------------------------------------------------------

function addContribution(c) {
  soundHistory.push(c);
  soundRandomness(c);

  try {
    c.build = generateLace(c);
    setStatus(c.build
      ? "Contribution " + c.id + ": " + kindName(c.dominant) + (c.layerOf ? " (music: " + c.layerName + ")" : "") + " motif added"
      : "Contribution " + c.id + ": no room left, reset to start a new piece");
  } catch (err) {
    console.error(err);
    setStatus("Lace error: " + err.message);
  }

  lastInterval = c.rhythm;
  addHistoryCard(c);
}

function generateLace(c) {
  currentRandomness = c.randomness;
  const P = laceParams(c);
  // a whisper tries a few sites so its fan does not land on existing threads
  let site = null;
  let patch = null;
  let el = null;
  const tries = P.fill === "loops" ? 5 : 1;
  for (let attempt = 0; attempt < tries; attempt++) {
    site = choosePlacement(c, P);
    if (!site) return null;

    patch = buildPatch(c, P, site);
    if (!patch) return null;

    el = null;
    if (P.fill === "flower") el = fillFlower(patch, P);
    else if (P.fill === "wheel") el = fillWheel(patch, P);
    else if (P.fill === "loops") el = fillLoops(patch, P);
    else if (P.fill === "rings") el = fillRings(patch, P);
    else el = fillHive(patch, P);
    if (!el.keepOut || !fanHitsThreads(el.keepOut)) break;
  }

  let bars = el.keepOut ? [] : findBrides(patch, P);
  let legs = false;
  if (el.keepOut) {
    const hit = nearestCord(el.stemBase.x, el.stemBase.y, LACE_RULES.legReach);
    if (hit && hit.d > 2) {
      bars = [{ x1: el.stemBase.x, y1: el.stemBase.y, x2: hit.q.x, y2: hit.q.y, pid: hit.q.pid, picot: false, leg: true }];
      legs = true;
    }
  } else if (bars.length === 0 && site.mode !== "seed" && site.mode !== "island") {
    bars = findLegs(patch);
    legs = bars.length > 0;
  }
  const fans = P.fans ? placeFans(patch, P) : [];
  const picots = placePicots(patch, P);

  // Commit.
  patches.push(patch);
  patchParent.push(patch.id);
  for (const b of bars) joinPatches(patch.id, b.pid);
  occupyPatch(patch);
  if (el.keepOut) {
    keepOut.push(el.keepOut);
    patch.stemBase = el.stemBase;
  } else {
    insertCord(patch);
  }
  for (const f of fans) occupyFan(f, patch);
  const stitch = startStitch(patch);
  captureStitch = stitch;
  try {
    queuePatchDrawing(patch, el, bars, fans, picots, P);
  } finally {
    captureStitch = null;
  }

  const wanderers = buildWanderers(patch, P, c);
  // the motif's wandering threads (and the rungs between them) are sewn with it
  stitchGrow(stitch, wanderers);
  captureStitch = stitch;
  let rungs;
  try {
    queueWandererDrawing(wanderers, P);
    rungs = findRungs(addThreadPoints(wanderers));
    queueRungDrawing(rungs, P);
  } finally {
    captureStitch = null;
  }
  // earlier whisper rings that were waiting may now have something to tie to
  retryTethers();
  if (el.loopFan) {
    const col = grey(P.tone.v * 0.85, 1);
    const w = clampv(P.meshW * 1.1, 0.8, 1.2);
    const lines = [];
    el.loopFan.rings.forEach((r, ri) => {
      const job = { ring: r, zone: el.keepOut, skip: el.keepOut.parts[1 + ri], pid: patch.id, col: col, w: w };
      const tline = tetherRing(job);
      if (tline) lines.push(tline);
      else pendingTethers.push(job);
    });
    queueTethers(lines, { col: col, w: w });
    for (const r of el.loopFan.rings) {
      whisperRings.push({ x: r.x, y: r.y, r: r.r * (1 + r.e * 0.5), pid: patch.id });
    }
    // rings of this fan can now serve the rings still waiting from earlier fans
    retryTethers();
  }
  laceStats.rungs += rungs.length;
  let wanderLoops = 0;
  for (const w of wanderers) wanderLoops += w.loops;
  const lissRatio = wanderers.length && wanderers[0].ratio ? wanderers[0].ratio : null;

  const threadCount = el.singles.length + el.lines.length + el.pairs.length / 2 + bars.length;
  lastPatch = patch;
  laceStats.wanderers += wanderers.length;
  laceStats.threads += Math.round(threadCount);
  laceStats.brides += bars.length;

  return {
    pid: patch.id,
    mode: site.mode,
    fill: P.fill,
    outline: P.outline,
    threads: Math.round(threadCount),
    knots: el.knots.length,
    style: el.style || null,
    fans: fans.length,
    brides: bars.length,
    legs: legs,
    picots: picots.length,
    radius: Math.round(patch.rMean),
    wanderers: wanderers.length,
    wanderLoops: wanderLoops,
    lissRatio: lissRatio,
    rungs: rungs.length,
    tone: P.tone
  };
}

// ---------------------------------------------------------------------------
// 22. DRAWING (queued, so each motif is stitched over a few frames)
// ---------------------------------------------------------------------------

function enqueue(op) {
  // while a motif is being queued, its steps draw onto that motif's own
  // canvas, which is then revealed round by round (see STITCH_RULES)
  drawQueue.push(captureStitch ? stitchWrap(captureStitch, op) : op);
  drawLog.push(op);     // kept, so the whole piece can be redrawn larger for Save PNG
}

// ---------------------------------------------------------------------------
// STITCHING ANIMATION
// A new motif is sewn: its threads run out from the centre along their own
// paths, the way a needle would carry them, branching wherever threads meet,
// with a bright needle point at each running end. Parts not joined to the
// centre start where the thread nearest to them reaches. When every thread is
// in place the motif is fixed into the lace.
//
// The motif's wandering threads and their rungs are sewn with it, running on
// from the motif out to wherever they wander.
//
// How: once the motif has been drawn on its own canvas, each of its pixels
// gets an arrival time = the shortest distance to it ALONG the drawn threads,
// starting from the centre (a flood fill through the thread pixels). Pixels
// then appear in order of arrival.
// ---------------------------------------------------------------------------

const STITCH_RULES = {
  on: true,            // false = motifs appear at once, as before
  pxPerSecond: 420,    // how fast a thread runs along its path (on screen)
  msMin: 450,          // never quicker than this ...
  msMax: 1700,         // ... or slower than this (long wandering threads)
  jump: 1.8,           // a gap in the threads costs this many times its width
  needles: 4,          // bright needle points shown at the running ends
  maxActive: 6         // with more motifs at once, the oldest is finished off
};
let stitchAnims = [];
let captureStitch = null;

// A motif being sewn keeps its own three layers (under, thread, over), cut to
// a box around the motif and its wandering threads, so everything lands in
// the right layer when it is fixed into the lace.
function startStitch(patch) {
  if (!STITCH_RULES.on) return null;
  while (stitchAnims.length >= STITCH_RULES.maxActive) commitStitch(stitchAnims[0]);
  const r = patch.rMax + LACE_RULES.gap + 8;
  const a = {
    cx: patch.cx, cy: patch.cy,
    box: { x0: patch.cx - r, y0: patch.cy - r, x1: patch.cx + r, y1: patch.cy + r },
    layers: null, queued: 0, done: 0, finished: false, pid: patch.id,
    map: null, start: null
  };
  stitchAnims.push(a);
  return a;
}

// Widen the box so threads leaving the motif (wanderers, rungs) fit in it.
function stitchGrow(a, strands) {
  if (!a) return;
  const m = 14;
  for (const st of strands) {
    for (const q of st.pts) {
      if (q.x - m < a.box.x0) a.box.x0 = q.x - m;
      if (q.y - m < a.box.y0) a.box.y0 = q.y - m;
      if (q.x + m > a.box.x1) a.box.x1 = q.x + m;
      if (q.y + m > a.box.y1) a.box.y1 = q.y + m;
    }
  }
}

function stitchLayers(a) {
  const x0 = Math.max(0, Math.floor(a.box.x0));
  const y0 = Math.max(0, Math.floor(a.box.y0));
  const x1 = Math.min(CANVAS_W, Math.ceil(a.box.x1));
  const y1 = Math.min(CANVAS_H, Math.ceil(a.box.y1));
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const make = () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.translate(-x0, -y0);
    return { canvas: c, ctx: ctx };
  };
  a.layers = { x0, y0, w, h, list: [make(), make(), make()] };   // under, thread, over
}

function stitchWrap(a, op) {
  a.queued++;
  return () => {
    if (a.finished) {
      op();                       // already fixed into the lace: draw straight in
    } else {
      if (!a.layers) stitchLayers(a);
      const L = a.layers.list;
      const keep = [underCtx, threadCtx, overCtx];
      underCtx = L[0].ctx;
      threadCtx = L[1].ctx;
      overCtx = L[2].ctx;
      try {
        op();
      } finally {
        underCtx = keep[0];
        threadCtx = keep[1];
        overCtx = keep[2];
      }
    }
    a.done++;
  };
}

function freeStitch(a) {
  if (a.layers) for (const l of a.layers.list) l.canvas.width = 1;
  if (a.map) for (const v of a.map.views) v.canvas.width = 1;
  a.layers = null;
  a.map = null;
}

function commitStitch(a) {
  if (a.finished) return;
  a.finished = true;
  if (a.layers) {
    const L = a.layers;
    underCtx.drawImage(L.list[0].canvas, L.x0, L.y0);
    threadCtx.drawImage(L.list[1].canvas, L.x0, L.y0);
    overCtx.drawImage(L.list[2].canvas, L.x0, L.y0);
  }
  freeStitch(a);
  stitchAnims = stitchAnims.filter(q => q !== a);
}

// Arrival time of every drawn pixel (all three layers together): a flood fill
// through the thread pixels from the centre (bucket queue, 8 neighbours, in
// half-pixel steps). Every pixel also gets a fallback start from its distance
// to the centre, so parts not touching the centre still begin in order.
function stitchMap(a) {
  const L = a.layers;
  const w = L.w;
  const h = L.h;
  const N = w * h;
  const src = L.list.map(l => l.ctx.getImageData(0, 0, w, h).data);
  const ink = new Uint8Array(N);
  let inked = 0;
  for (let i = 0, j = 3; i < N; i++, j += 4) {
    if (src[0][j] > 12 || src[1][j] > 12 || src[2][j] > 12) {
      ink[i] = 1;
      inked++;
    }
  }
  if (!inked) return null;
  const BIG = 0x3fffffff;
  const dist = new Int32Array(N).fill(BIG);
  const buckets = [];
  let maxD = 0;
  const push = (i, d) => {
    if (d >= dist[i]) return;
    dist[i] = d;
    (buckets[d] || (buckets[d] = [])).push(i);
    if (d > maxD) maxD = d;
  };
  const ccx = a.cx - L.x0;
  const ccy = a.cy - L.y0;
  const jump2 = STITCH_RULES.jump * 2;
  for (let i = 0; i < N; i++) if (ink[i]) {
    push(i, Math.round(Math.hypot((i % w) - ccx, Math.floor(i / w) - ccy) * jump2));
  }
  const off = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const cost = [2, 2, 2, 2, 3, 3, 3, 3];
  for (let d = 0; d <= maxD; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (let k = 0; k < b.length; k++) {
      const i = b[k];
      if (dist[i] !== d) continue;
      const x = i % w;
      for (let q = 0; q < 8; q++) {
        const j = i + off[q];
        if (j < 0 || j >= N || !ink[j]) continue;
        const xj = j % w;
        if (xj - x > 1 || x - xj > 1) continue;
        push(j, d + cost[q]);
      }
    }
    buckets[d] = null;
  }
  let realMax = 0;
  for (let i = 0; i < N; i++) if (ink[i] && dist[i] > realMax) realMax = dist[i];
  // pixels in order of arrival (counting sort)
  const pos = new Int32Array(realMax + 2);
  for (let i = 0; i < N; i++) if (ink[i]) pos[dist[i] + 1]++;
  for (let k = 1; k < pos.length; k++) pos[k] += pos[k - 1];
  const order = new Int32Array(inked);
  for (let i = 0; i < N; i++) if (ink[i]) order[pos[dist[i]]++] = i;
  const views = [0, 1, 2].map(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    return { canvas: c, ctx: ctx, out: ctx.createImageData(w, h) };
  });
  return { src, dist, order, maxD: realMax, shown: 0, views, fresh: [], p: 0 };
}

// Move every motif being sewn forward (once per frame).
function stepStitching() {
  const now = millis();
  for (const a of stitchAnims.slice()) {
    if (a.queued === 0) {
      commitStitch(a);
      continue;
    }
    if (a.done < a.queued) continue;            // still being drawn off screen
    if (!a.map) {
      a.map = a.layers ? stitchMap(a) : null;
      if (!a.map) {
        commitStitch(a);
        continue;
      }
      const lengthPx = a.map.maxD / 2 / UI_SCALE;
      a.ms = clampv(1000 * lengthPx / STITCH_RULES.pxPerSecond, STITCH_RULES.msMin, STITCH_RULES.msMax);
      a.start = now;
    }
    const m = a.map;
    m.p = clamp01((now - a.start) / a.ms);
    const reach = m.p * m.maxD;
    let k = m.shown;
    while (k < m.order.length && m.dist[m.order[k]] <= reach) {
      const i = m.order[k] * 4;
      for (let l = 0; l < 3; l++) {
        const s = m.src[l];
        if (s[i + 3] === 0) continue;
        const o = m.views[l].out.data;
        o[i] = s[i];
        o[i + 1] = s[i + 1];
        o[i + 2] = s[i + 2];
        o[i + 3] = s[i + 3];
      }
      k++;
    }
    if (k > m.shown) {
      m.fresh = m.order.slice(Math.max(m.shown, k - 400), k);
      for (const v of m.views) v.ctx.putImageData(v.out, 0, 0);
    }
    m.shown = k;
  }
}

// Draw the sewn part of each motif into one layer of the stack:
// 0 = under the lace, 1 = with the threads, 2 = over (plus needle points).
function drawStitching(layer) {
  if (layer === 0) stepStitching();
  if (!stitchAnims.length) return;
  const ctx = drawingContext;
  for (const a of stitchAnims.slice()) {
    const m = a.map;
    if (!m) continue;
    ctx.drawImage(m.views[layer].canvas, a.layers.x0, a.layers.y0);
    if (layer === 2) {
      if (m.p < 1 && m.fresh.length) {
        ctx.save();
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        const stepN = Math.max(1, Math.floor(m.fresh.length / STITCH_RULES.needles));
        for (let q = m.fresh.length - 1; q >= 0; q -= stepN) {
          const i = m.fresh[q];
          ctx.beginPath();
          ctx.arc(a.layers.x0 + (i % a.layers.w), a.layers.y0 + Math.floor(i / a.layers.w), 1.6 * UI_SCALE, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (m.p >= 1) commitStitch(a);
    }
  }
}

function processDrawQueue() {
  const remaining = drawQueue.length - queueHead;

  if (remaining <= 0) {
    if (drawQueue.length) {
      drawQueue = [];
      queueHead = 0;
    }
    return;
  }

  const n = Math.min(remaining, Math.max(LACE_RULES.batchesPerFrame, Math.ceil(remaining / 60)));
  for (let i = 0; i < n; i++) drawQueue[queueHead++]();
}

function queuePatchDrawing(patch, el, bars, fans, picots, P) {
  const v = P.tone.v;
  const fine = grey(v * 0.92, 0.9);
  const singleCols = { main: fine, edge: "rgba(0,0,0,0.5)" };
  const pairW = Math.max(0.45, P.meshW * 0.7);
  const batch = LACE_RULES.threadsPerBatch;

  for (let i = 0; i < el.singles.length; i += batch) {
    const slice = el.singles.slice(i, i + batch);
    enqueue(() => drawThreads(slice, P.meshW, singleCols));
  }
  if (el.fineWheel) {
    // the wheel's threads: thin and soft, with a few bolder ones
    const all = el.lines.concat(el.pairs);
    const thin = all.filter(pl => !pl.bold);
    const bold = all.filter(pl => pl.bold);
    const thinW = Math.max(0.35, P.meshW * 0.45);
    const thinCol = grey(v * 0.72, 0.75);
    const boldCol = grey(v * 0.95, 1);
    for (let i = 0; i < thin.length; i += 12) {
      const slice = thin.slice(i, i + 12);
      enqueue(() => drawPolys(slice, thinW, thinCol));
    }
    for (let i = 0; i < bold.length; i += 12) {
      const slice = bold.slice(i, i + 12);
      enqueue(() => drawPolys(slice, thinW * 1.9, boldCol));
    }
  } else {
    if (el.lines.length) enqueue(() => drawPolys(el.lines, P.meshW * 0.9, fine));
    for (let i = 0; i < el.pairs.length; i += 8) {
      const slice = el.pairs.slice(i, i + 8);
      enqueue(() => drawPolys(slice, pairW, fine));
    }
  }
  if (el.dots.length) enqueue(() => drawPicots(threadCtx, el.dots, 0.6, fine));
  if (el.shapes.length) {
    enqueue(() => drawShapes(el.shapes, v));
  }
  if (el.rings) {
    // one step per spoke, bridge set and ring, so each step stays short (also at 3x for Save PNG)
    const rg = el.rings;
    const none = { spokes: [], bridges: [], rings: [], centre: [], knots: [] };
    for (const sp of rg.spokes) enqueue(() => drawRings(Object.assign({}, rg, none, { spokes: [sp] }), v));
    enqueue(() => drawRings(Object.assign({}, rg, none, { bridges: rg.bridges }), v));
    for (const rp of rg.rings) enqueue(() => drawRings(Object.assign({}, rg, none, { rings: [rp] }), v));
    enqueue(() => drawRings(Object.assign({}, rg, none, { centre: rg.centre, knots: rg.knots }), v));
  }
  if (el.loopFan) {
    enqueue(() => drawLoopFan(el.loopFan, v));
  }

  if (el.knots.length) enqueue(() => drawWovenKnots(el.knots, v));

  for (const fan of fans) {
    const fe = fanElements(fan, P);
    enqueue(() => {
      drawPolys(fe.pairs, Math.max(0.45, P.meshW * 0.6), fine);
      drawPolys(fe.lines, P.meshW * 0.8, fine);
      drawOpenLine(fan.edge, Math.max(1, patch.rimW * 0.55), grey(v, 1));
      drawPicots(threadCtx, fe.dots, 0.6, fine);
    });
  }

  if (bars.length) {
    const barPairs = [];
    for (const b of bars) {
      for (const pl of twistedPair(b.x1, b.y1, b.x2, b.y2, 1 + P.meshW * 0.6, 7)) barPairs.push(pl);
    }
    enqueue(() => drawPolys(barPairs, pairW, grey(v, 0.95)));

    const barPicots = bars.filter(b => b.picot).map(b => ({
      x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2, r: 1.2 + P.meshW
    }));
    if (barPicots.length) enqueue(() => drawPicots(threadCtx, barPicots, 0.6, fine));
  }

  if (P.outline === "chain") {
    // a chain half as wide as the old tape: the two threads swing across that width
    const w = clampv(P.cordW * 0.32, 0.8, 1.6);
    const sep = Math.max(1, P.cordW - w);
    enqueue(() => drawChainEdge(patch.pts, sep, w, grey(v, 1)));
  } else if (P.outline !== "none") enqueue(() => drawOutline(patch.pts, patch.widths, P.cordW, P.outline, v));
  if (picots.length) enqueue(() => drawPicots(threadCtx, picots, 0.6, fine));
}

// Petals: sheer (faint fill, bright edge) or solid (doily leaf stitch).
function drawShapes(list, v) {
  threadCtx.lineJoin = "round";
  threadCtx.lineCap = "round";
  for (const sh of list) {
    threadCtx.beginPath();
    threadCtx.moveTo(sh.pts[0].x, sh.pts[0].y);
    for (let i = 1; i < sh.pts.length; i++) threadCtx.lineTo(sh.pts[i].x, sh.pts[i].y);
    threadCtx.closePath();
    threadCtx.fillStyle = sh.solid ? grey(v * 0.9, 1) : grey(v, 0.13);
    threadCtx.fill();
    threadCtx.strokeStyle = grey(v, 1);
    threadCtx.lineWidth = sh.w;
    threadCtx.stroke();
  }
}

function drawPolys(list, w, col) {
  threadCtx.lineCap = "round";
  threadCtx.lineJoin = "round";
  threadCtx.strokeStyle = col;
  threadCtx.lineWidth = w;
  threadCtx.beginPath();
  for (const pl of list) {
    if (pl.length < 2) continue;
    threadCtx.moveTo(pl[0].x, pl[0].y);
    for (let i = 1; i < pl.length; i++) threadCtx.lineTo(pl[i].x, pl[i].y);
  }
  threadCtx.stroke();
}

function drawOpenLine(pts, w, col) {
  drawPolys([pts], w, col);
}

// A woven knot: a small white boss with faint rings of weaving.
function drawWovenKnots(list, v) {
  threadCtx.fillStyle = grey(v, 1);
  threadCtx.beginPath();
  for (const k of list) {
    threadCtx.moveTo(k.x + k.r, k.y);
    threadCtx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
  }
  threadCtx.fill();

  threadCtx.strokeStyle = "rgba(0,0,0,0.4)";
  threadCtx.lineWidth = 0.5;
  threadCtx.beginPath();
  for (const k of list) {
    if (k.r < 2) continue;
    for (const f of [0.62, 0.3]) {
      threadCtx.moveTo(k.x + k.r * f, k.y);
      threadCtx.arc(k.x, k.y, k.r * f, 0, Math.PI * 2);
    }
  }
  threadCtx.stroke();
}

// Outline of a motif: a flat stitched tape, a crochet band, or a smooth solid line.
// A thin closed edge worked like the clap's bars: two fine threads twisted
// round each other (a chain), following the outline.
function drawChainEdge(pts, sep, w, col) {
  const n = pts.length;
  let L = 0;
  for (let i = 0; i < n; i++) L += hyp(pts[i].x, pts[i].y, pts[(i + 1) % n].x, pts[(i + 1) % n].y);
  // a whole number of twists round the loop, so the chain closes cleanly
  const twists = Math.max(4, Math.round(L / Math.max(8, sep * 3.2)));
  const ring = resamplePath(pts.concat([pts[0]]), 1.5);
  const m = ring.length;
  const A = [];
  const B = [];
  let s = 0;
  for (let i = 0; i < m; i++) {
    if (i) s += hyp(ring[i - 1].x, ring[i - 1].y, ring[i].x, ring[i].y);
    const a = ring[(i - 1 + m) % m];
    const b = ring[(i + 1) % m];
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const o = sep * 0.42 * Math.cos(2 * Math.PI * twists * s / L);
    A.push({ x: ring[i].x + nx * o, y: ring[i].y + ny * o });
    B.push({ x: ring[i].x - nx * o, y: ring[i].y - ny * o });
  }
  // a solid white cord the full width of the chain, so the edge reads as one
  // firm line and never as another loose thread
  drawPolys([ring], sep + w * 1.2, col);
  // the chain's twist pressed into it: dark crossing lines, then bright highlights
  drawPolys([A, B], Math.max(0.5, w * 0.55), "rgba(0,0,0,0.5)");
  const hi = [A, B].map(st => st.map((q, i) => ({ x: q.x * 0.82 + ring[i].x * 0.18, y: q.y * 0.82 + ring[i].y * 0.18 })));
  drawPolys(hi, Math.max(0.3, w * 0.25), "rgba(255,255,255,0.55)");
}

function drawOutline(pts, widths, baseW, style, v) {
  const n = pts.length;
  const wAt = i => (widths ? widths[i % n] : baseW);

  threadCtx.lineCap = "round";
  threadCtx.lineJoin = "round";

  if (style === "crochet") {
    // resample to an even stitch spacing so stitches never stretch on bulges
    let wSum = 0;
    for (let i = 0; i < n; i++) wSum += wAt(i);
    const bandW = Math.max(3.2, (wSum / n) * 1.25);
    const even = resamplePath(pts.concat([pts[0]]), 2);
    if (even.length > 2 && hyp(even[0].x, even[0].y, even[even.length - 1].x, even[even.length - 1].y) < 1) even.pop();
    const wp = even.map(p => ({ x: p.x, y: p.y, w: bandW }));
    const ed = offsetEdges(wp, bandW, true);
    drawCrochetBand(ed.outer, ed.inner, true, v, 1);
    return;
  }
  if (style !== "tape") {
    threadCtx.strokeStyle = grey(v, 1);
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      threadCtx.lineWidth = (wAt(i) + wAt(i + 1)) / 2;
      threadCtx.beginPath();
      threadCtx.moveTo(a.x, a.y);
      threadCtx.lineTo(b.x, b.y);
      threadCtx.stroke();
    }
    return;
  }

  const nr = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    return { x: -ty / m, y: tx / m };
  });

  // body
  threadCtx.strokeStyle = grey(v * 0.88, 1);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    threadCtx.lineWidth = (wAt(i) + wAt(i + 1)) / 2;
    threadCtx.beginPath();
    threadCtx.moveTo(a.x, a.y);
    threadCtx.lineTo(b.x, b.y);
    threadCtx.stroke();
  }

  // close stitches across the tape
  threadCtx.strokeStyle = "rgba(0,0,0,0.35)";
  threadCtx.lineWidth = 0.55;
  threadCtx.lineCap = "butt";
  threadCtx.beginPath();
  let carry = 0;
  const tickStep = 1.7;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = hyp(a.x, a.y, b.x, b.y);
    if (len < 1e-6) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const hw = (wAt(i) + wAt(i + 1)) / 4 * 0.8;
    let d = carry;
    for (; d < len; d += tickStep) {
      const px = a.x + ux * d;
      const py = a.y + uy * d;
      threadCtx.moveTo(px + uy * hw - ux * hw * 0.25, py - ux * hw - uy * hw * 0.25);
      threadCtx.lineTo(px - uy * hw + ux * hw * 0.25, py + ux * hw + uy * hw * 0.25);
    }
    carry = d - len;
  }
  threadCtx.stroke();

  // two bright edges
  const ew = Math.max(0.7, baseW * 0.16);
  threadCtx.strokeStyle = grey(v, 1);
  threadCtx.lineWidth = ew;
  threadCtx.lineCap = "round";
  for (const side of [1, -1]) {
    threadCtx.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n];
      const o = side * (wAt(i % n) / 2 - ew / 2);
      const x = p.x + nr[i % n].x * o;
      const y = p.y + nr[i % n].y * o;
      if (i === 0) threadCtx.moveTo(x, y);
      else threadCtx.lineTo(x, y);
    }
    threadCtx.stroke();
  }
}

// Splits each wandering thread where it enters or leaves a motif and
// alternates over / under at each motif it crosses.
function queueWandererDrawing(strands, P) {
  const v = P.tone.v;
  const chunk = 14;
  const jobs = [];

  for (const st of strands) {
    const runs = [];
    let cur = null;

    if (st.z) {
      // Depth decides: near parts pass over (with a gap cut beneath), far parts under.
      let over = st.z[0] >= 0;
      for (let i = 0; i < st.pts.length; i++) {
        if (st.z[i] > WANDER_RULES.depthDeadband) over = true;
        else if (st.z[i] < -WANDER_RULES.depthDeadband) over = false;
        if (!cur || cur.over !== over) {
          cur = { over: over, i0: Math.max(0, i - 1), i1: i };
          runs.push(cur);
        } else {
          cur.i1 = i;
        }
      }
    } else {
      // wander paths: alternate over / under at each motif crossed
      let over = rnd() < 0.5;
      let inside = null;
      for (let i = 0; i < st.pts.length; i++) {
        const ins = motifClearAt(st.pts[i].x, st.pts[i].y) < 1.5;
        if (!cur || ins !== inside) {
          if (ins) over = !over;
          inside = ins;
          cur = { over: ins ? over : true, i0: Math.max(0, i - 1), i1: i };
          runs.push(cur);
        } else {
          cur.i1 = i;
        }
      }
    }

    for (const run of runs) {
      for (let a = run.i0; a < run.i1; a += chunk) {
        const b = Math.min(run.i1, a + chunk);
        let zm = 0;
        if (st.z) {
          for (let i = a; i <= b; i++) zm += st.z[i];
          zm /= (b - a + 1);
        } else {
          zm = run.over ? 0.5 : -0.5;
        }
        const shade = run.over ? v * (0.88 + 0.12 * zm) : v * (0.55 + 0.25 * (zm + 1));
        jobs.push({ st: st, a: a, b: b, first: a === run.i0, over: run.over, z: zm,
          col: grey(shade, run.over ? 1 : 0.8) });
      }
    }
  }

  // Far chunks first, so nearer ones cut across them (correct self-crossings in knots).
  jobs.sort((p, q) => p.z - q.z);
  for (let i = 0; i < jobs.length; i += 6) {
    const slice = jobs.slice(i, i + 6);
    enqueue(() => {
      for (const j of slice) drawWanderChunk(j.st, j.a, j.b, j.first, j.over, j.col);
    });
  }

  const knots = [];
  for (const st of strands) {
    if (!st.tied && !st.knot) {
      const e = st.pts[st.pts.length - 1];
      knots.push({ x: e.x, y: e.y, r: 1 + st.widths[st.widths.length - 1] * 0.8 });
    }
    if (st.junction) knots.push({ x: st.junction.x, y: st.junction.y, r: 1.6 + st.widths[0] * 0.7 });
  }
  if (knots.length) enqueue(() => drawKnots(knots, grey(v, 1)));
}

function drawWanderChunk(st, a, b, first, over, col) {
  const ctx = over ? overCtx : underCtx;
  const pts = st.pts;
  const last = pts.length - 1;
  let wSum = 0;
  for (let i = a; i <= b; i++) wSum += st.widths[i];
  const w = wSum / (b - a + 1);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Black casing opens a gap in whatever lies underneath. It stays clear of
  // the chunk's own ends, so it never nicks the neighbouring chunks of the
  // same thread (chunks are drawn in depth order, not along the thread).
  if (over) {
    const c0 = Math.min(b, a + 2);
    const c1 = Math.max(c0, b - 2);
    if (c1 > c0) {
      ctx.strokeStyle = "rgb(" + PAPER.join(",") + ")";
      ctx.lineWidth = w + 2 * WANDER_RULES.gap;
      ctx.beginPath();
      ctx.moveTo(pts[c0].x, pts[c0].y);
      for (let i = c0 + 1; i <= c1; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }

  // The thread itself reaches a little into both neighbours.
  const s0 = Math.max(0, a - 2);
  const s1 = Math.min(last, b + 2);
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(pts[s0].x, pts[s0].y);
  for (let i = s0 + 1; i <= s1; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawKnots(list, col) {
  overCtx.fillStyle = col;
  overCtx.beginPath();
  for (const k of list) {
    overCtx.moveTo(k.x + k.r, k.y);
    overCtx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
  }
  overCtx.fill();
}

function tracePaths(ctx, list) {
  ctx.beginPath();
  for (const t of list) {
    ctx.moveTo(t.x1, t.y1);
    ctx.quadraticCurveTo(t.qx, t.qy, t.x2, t.y2);
  }
}

function drawThreads(list, w, cols) {
  threadCtx.lineCap = "round";
  threadCtx.strokeStyle = cols.edge;
  threadCtx.lineWidth = w + 0.9;
  tracePaths(threadCtx, list);
  threadCtx.stroke();

  threadCtx.strokeStyle = cols.main;
  threadCtx.lineWidth = w;
  tracePaths(threadCtx, list);
  threadCtx.stroke();
}

function drawPicots(ctx, list, w, col) {
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(0.6, w);
  ctx.beginPath();
  for (const p of list) {
    ctx.moveTo(p.x + p.r, p.y);
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  }
  ctx.stroke();
}

function drawLiveIndicator() {
  noStroke();
  if (micEnabled && calibrationSamples) {
    fill(150);
    textSize(8 * UI_SCALE);
    textAlign(RIGHT);
    text("measuring room noise", width - 46 * UI_SCALE, 34 * UI_SCALE);
  }
  if (!currentEvent) return;
  fill(255);
  circle(width - 30 * UI_SCALE, 30 * UI_SCALE, 10 * UI_SCALE);
}

function drawCanvasInformation() {
  // Footer strip under the lace: one row of counters, evenly spaced.
  noStroke();
  fill(PAPER[0], PAPER[1], PAPER[2]);
  rect(0, CANVAS_H, width, FOOTER_H);
  stroke(45);
  strokeWeight(UI_SCALE);
  line(FOOTER_INSET, CANVAS_H + 2 * UI_SCALE, width - FOOTER_INSET, CANVAS_H + 2 * UI_SCALE);

  const lastC = soundHistory[soundHistory.length - 1];
  const items = [
    "RANDOMNESS (last sound): " + (lastC && lastC.randomness !== undefined ? Math.round(lastC.randomness * 100) + "%" : "-"),
    "MOTIFS: " + patches.length,
    "FILLED: " + filledPercent() + "%",
    "THREADS: " + laceStats.threads,
    "WANDERING: " + laceStats.wanderers,
    "BRIDES: " + laceStats.brides,
    "RUNGS: " + laceStats.rungs,
    "TETHERS: " + laceStats.tethers
  ];

  noStroke();
  fill(140);
  textSize(8 * UI_SCALE);
  // one row on wide canvases, two rows of four on narrow ones, four rows of two on phones
  const footShown = FOOTER_H / UI_SCALE;
  const perRow = footShown > 56 ? 2 : footShown > 30 ? 4 : items.length;
  const rowsN = Math.ceil(items.length / perRow);
  const left = FOOTER_INSET;
  const right = width - FOOTER_INSET;
  for (let r = 0; r < rowsN; r++) {
    const row = items.slice(r * perRow, (r + 1) * perRow);
    const y = CANVAS_H + (FOOTER_H / rowsN) * (r + 0.5) + 3 * UI_SCALE;
    const firstEnd = left + textWidth(row[0]);
    const lastStart = right - textWidth(row[row.length - 1]);
    const slot = (lastStart - firstEnd) / Math.max(1, row.length - 1);
    for (let i = 0; i < row.length; i++) {
      if (i === 0) {
        textAlign(LEFT);
        text(row[i], left, y);
      } else if (i === row.length - 1) {
        textAlign(RIGHT);
        text(row[i], right, y);
      } else {
        textAlign(CENTER);
        text(row[i], firstEnd + slot * i, y);
      }
    }
  }
}

// Saves just the lace (no labels) as a PNG.
// Save PNG: the lace is redrawn from scratch SAVE_SCALE times larger (every
// thread is a vector stroke, so it stays sharp), then downloaded. The redraw
// runs a few steps per frame so the editor's loop protection is never hit.
function savePiece() {
  if (saveJob) return;
  const S = SAVE_SCALE;
  const big = () => {
    const c = document.createElement("canvas");
    c.width = CANVAS_W * S;
    c.height = CANVAS_H * S;
    const cx = c.getContext("2d");
    cx.setTransform(S, 0, 0, S, 0, 0);
    return { c: c, ctx: cx };
  };
  saveJob = { ops: drawLog.slice(), i: 0, under: big(), thread: big(), over: big() };
  setStatus("Preparing a " + CANVAS_W * S + " x " + CANVAS_H * S + " PNG ... 0%");
}

function stepSaveJob() {
  const job = saveJob;
  const keep = [underCtx, threadCtx, overCtx];
  underCtx = job.under.ctx;
  threadCtx = job.thread.ctx;
  overCtx = job.over.ctx;
  const t0 = performance.now();
  try {
    while (job.i < job.ops.length && performance.now() - t0 < 30) job.ops[job.i++]();
  } finally {
    underCtx = keep[0];
    threadCtx = keep[1];
    overCtx = keep[2];
  }
  if (job.i < job.ops.length) {
    setStatus("Preparing a " + CANVAS_W * SAVE_SCALE + " x " + CANVAS_H * SAVE_SCALE + " PNG ... " +
      Math.floor(100 * job.i / job.ops.length) + "%");
    return;
  }

  const out = document.createElement("canvas");
  out.width = CANVAS_W * SAVE_SCALE;
  out.height = CANVAS_H * SAVE_SCALE;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "rgb(" + PAPER.join(",") + ")";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(job.under.c, 0, 0);
  ctx.drawImage(job.thread.c, 0, 0);
  ctx.drawImage(job.over.c, 0, 0);
  saveJob = null;
  out.toBlob(blob => {
    const link = document.createElement("a");
    link.download = "sonic-lace.png";
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    setStatus("Saved sonic-lace.png (" + out.width + " x " + out.height + ")");
  }, "image/png");
}

// ---------------------------------------------------------------------------
// 23. SOUND RECORDS
// ---------------------------------------------------------------------------

function addHistoryCard(c) {
  const historyBox = select("#history");
  if (!historyBox) return;
  const boxEl = historyBox.elt;
  const atBottom = boxEl.scrollHeight - boxEl.scrollTop - boxEl.clientHeight < 30;
  requestAnimationFrame(() => {
    if (atBottom) boxEl.scrollTop = boxEl.scrollHeight;
  });

  // one compact row per sound; click it to open the full record underneath
  const rec = createDiv();
  rec.parent(historyBox);
  rec.style("border-bottom", "1px solid #e6e6e6");
  rec.style("font-size", "8px");
  rec.style("background", "transparent");
  const row = createDiv();
  row.parent(rec);
  row.style("display", "grid");
  row.style("grid-template-columns", "26px 78px 110px 1fr 10px");
  row.style("gap", "10px");
  row.style("align-items", "center");
  row.style("padding", "3px 6px");
  row.style("cursor", "pointer");
  row.elt.classList.add("rec-row");
  const card = createDiv();
  card.parent(rec);
  card.style("display", "none");
  card.style("padding", "2px 6px 7px 38px");
  card.style("line-height", "1.6");
  card.style("color", "#333");

  const modeNames = {
    seed: "first motif",
    fill: "fills an enclosed gap",
    near: "next to the last motif",
    frontier: "grows the outer edge",
    island: "starts a separate island",
    squeeze: "squeezes into the largest gap left"
  };
  const fillNames = { flower: "flower", wheel: "Battenberg wheel", loops: "loop fan", rings: "concentric rings", hive: "beehive" };

  const mixText = KINDS
    .map(k => [k, c.weights[k]])
    .sort((a, b) => b[1] - a[1])
    .map(p => kindName(p[0]) + " " + Math.round(p[1] * 100) + "%")
    .join(" &middot; ");

  let built = "<br><b>Not built:</b> no room left";

  if (c.build) {
    built =
      "<br><b>Built as:</b> " + fillNames[c.build.fill] + (c.build.style && c.build.style !== fillNames[c.build.fill] ? " (" + c.build.style + ")" : "") +
      " (" + c.build.outline + " outline), " +
      modeNames[c.build.mode] + "<br>" +
      (c.build.fans ? "Fans: " + c.build.fans + " &middot; " : "") +
      (c.build.knots ? "Knots: " + c.build.knots + "<br>" : "") +
      "Size: " + c.build.radius + " px<br>" +
      "Threads: " + c.build.threads + " &middot; " +
      (c.build.legs ? "Legs: " : "Brides: ") + c.build.brides +
      (c.build.picots ? " &middot; Picots: " + c.build.picots : "") + "<br>" +
      "Wandering threads: " + c.build.wanderers +
      (c.build.rungs ? " &middot; Rungs: " + c.build.rungs : "") +
      (c.build.lissRatio ? " &middot; Lissajous " + c.build.lissRatio + " &middot; Knots: " + c.build.wanderLoops
        : (c.build.wanderLoops ? " &middot; Loops: " + c.build.wanderLoops : ""));
  }

  const bar = KINDS.filter(k => c.weights[k] > 0.005).sort((a, b) => c.weights[b] - c.weights[a])
    .map(k => "<span title='" + kindName(k) + " " + Math.round(c.weights[k] * 100) + "%' style='display:inline-block;height:10px;width:" +
      (c.weights[k] * 100).toFixed(1) + "%;background:" + KIND_COLOURS[c.dominant === k ? k : k] + "'></span>").join("");
  const summary = (c.layerOf ? "music: " + c.layerName + " &middot; " : "") + (c.build
    ? fillNames[c.build.fill] + " &middot; " + c.build.radius + " px &middot; randomness " + Math.round((c.randomness || 0) * 100) + "%"
    : "not built: no room left");
  row.html(
    "<span style='color:#999'>#" + c.id + "</span>" +
    "<b>" + kindName(c.dominant) + "</b>" +
    "<span style='display:flex;background:#eee'>" + bar + "</span>" +
    "<span class='rec-sum' style='color:#555;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + summary + "</span>" +
    "<span class='arrow' style='color:#999'>&#9656;</span>"
  );
  let isOpen = false;
  row.elt.addEventListener("click", () => {
    isOpen = !isOpen;
    card.style("display", isOpen ? "block" : "none");
    row.elt.querySelector(".arrow").innerHTML = isOpen ? "&#9662;" : "&#9656;";
  });
  row.elt.addEventListener("mouseenter", () => {
    row.style("background", "#eeede8");
    hoverPid = c.build ? c.build.pid : null;
  });
  row.elt.addEventListener("mouseleave", () => {
    row.style("background", "transparent");
    hoverPid = null;
  });

  card.html(
    "<b>" + summary + "</b><br><i>" + mixText + "</i><br>" +
    "Pitch: " + (c.pitch > 0
      ? Math.round(c.pitch) + " Hz (" + Math.round(c.stability * 100) + "% steady)"
      : "unpitched") + "<br>" +
    "Peak level: " + c.peakDb.toFixed(1) + " dB<br>" +
    "Brightness: " + Math.round(c.centroid) + " Hz<br>" +
    "Noisiness: " + Math.round(clamp01(c.flatness * 2.5) * 100) + "%<br>" +
    "Attack: " + Math.round(c.attack * 1000) + " ms" +
    (c.percussive ? " (percussive)" : "") + "<br>" +
    "Duration: " + c.duration.toFixed(2) + " s<br>" +
    "Interval since previous: " + c.rhythm.toFixed(2) + " s<br>" +
    "<b>Randomness: " + Math.round((c.randomness || 0) * 100) + "%</b> (busyness " +
    Math.round((c.busyness || 0) * 100) + "%, layers " + Math.round((c.layers || 0) * 100) + "%)" +
    built
  );
}

// ---------------------------------------------------------------------------
// 24. RESET
// ---------------------------------------------------------------------------

function resetLaceState() {
  for (const a of stitchAnims) freeStitch(a);
  stitchAnims = [];
  captureStitch = null;
  patches = [];
  patchParent = [];
  cordHash = new Map();
  drawQueue = [];
  drawLog = [];
  saveJob = null;
  queueHead = 0;
  lastPatch = null;
  lastInterval = 0;
  laceStats = { threads: 0, brides: 0, wanderers: 0, rungs: 0, tethers: 0 };
  filledCache = { frame: -999, value: 0 };
  threadPts = [];
  threadHash = new Map();
  strandCounter = 0;
  keepOut = [];
  whisperRings = [];
  pendingTethers = [];

  clearField = new Float32Array(GRID_W * GRID_H);
  clearField.fill(LACE_RULES.clearCap);
  threadField = new Float32Array(GRID_W * GRID_H);
  threadField.fill(LACE_RULES.clearCap);

  if (threadCtx) {
    underCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    threadCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    overCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function resetLace() {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }
  // rebuild at the current window size (it may have changed since loading)
  refitLace();
  hoverPid = null;
  soundHistory = [];
  soundClock = 0;
  recentTimes = [];
  currentEvent = null;
  lastSoundStart = 0;

  const historyBox = select("#history");
  if (historyBox) historyBox.html("");

  setStatus("Lace reset");
}
