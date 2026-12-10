# Sonic Lace

**The disorder of sound, let loose inside the strict logic of lace-making: every sound both follows and breaks its rules.**

Sonic Lace listens to a room and stitches each sound into a growing piece of generative lace, white thread on black. A voice, a breath, a clap or the murmur of the room each becomes one motif, tied to its neighbours with brides and threads. Calm sounds make neat, regular lace; busy, layered or noisy sounds make the threads wander and tangle, yet everything stays tied into one fabric.

> How can the unpredictability of sound challenge the rules of an otherwise ordered system of textile construction?

## Try it

Open the live page (GitHub Pages), press **START** and allow the microphone. No microphone? Use the **TEST** buttons, **Burst x 5** or **Demo x 12**.

## Five kinds of sound, five motifs

| Sound | Heard as | Motif |
|---|---|---|
| **Steady Tone** | humming, singing held notes, a drone | Battenberg wheel with fine and bold spokes |
| **Vocal** | talking, singing words | flower doily with a ring of small flowers |
| **Breath/Mumble** | whispering, breathing, mumbling, a soft hiss | Irish-crochet loop fan, tethered to nearby lace |
| **Sharp Hit** | a clap, a knock, a tap | beehive of chain-walled cells |
| **Ambient** | wind, rain, rustle, birdsong, musical texture | concentric crochet rings |

**Music is heard in its layers.** A stretch of music adds several motifs at once, one per layer it can hear: bass and pads → Steady Tone, drums → Sharp Hit, vocals or lead melody → Vocal, sustained high texture (cymbals, air, reverb) → Ambient. Someone talking over the music adds a Vocal layer: talking is told apart by its syllable rhythm in the voice band (measured against the backing), pitch that glides instead of landing on notes, and short consonant bursts. The records show which layer each motif came from.

Each sound is measured live (loudness, pitch, brightness, noisiness, rhythm, layering), scored against the five kinds, and built from the strongest one. The mix of the others shapes size, spacing and thread weight.

**Stitching animation.** Each new motif is sewn from the inside out: its threads run out from the centre along their own paths, branching where threads meet, with a small bright needle point at each running end. Parts not joined to the centre start as the nearest thread reaches them, and the motif's wandering threads (with the rungs between them) run on out from it to wherever they wander. Each motif takes about a second at most. When every thread is in place the motif is fixed into the lace (`STITCH_RULES` in `sketch.js`: `pxPerSecond` sets the sewing speed, `msMin` and `msMax` the shortest and longest time per motif, `on: false` shows motifs at once).

**Randomness** — how far the lace's rules bend — comes from the sound itself: how busy the room is (many sounds close together) and how layered each sound is (extra voices or notes, pitched and noisy at once).

## The page

On wide screens the title sits between the controls and the TEST buttons, with the records and live sound side by side under the lace. On phones everything stacks: title, controls, lace, TEST buttons, live sound, records.

- **Header** — START / STOP listening, reset, save PNG; the TEST buttons.
- **The lace** — fills the page width. The strip under it counts motifs, how full the canvas is, threads, wandering threads, brides, rungs and tethers.
- **Sound contributions** — one row per sound with its mix. Hover a row to outline its motif; click for the full record.
- **Live sound** — the waveform plus a scrolling history of level, pitch, brightness, noisiness and layers, with each sound named.

The download button redraws the whole piece at 1.5× (`SAVE_SCALE` in `sketch.js`) for a sharp PNG.

## Run it locally

The microphone only works on `https://` or `localhost`, so serve the folder rather than opening the file:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Publish on GitHub Pages

1. Push this folder to a GitHub repository.
2. **Settings → Pages → Build and deployment**: Source *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Your page appears at `https://<user>.github.io/<repo>/`.

## Files

```
index.html                    page layout
style.css                     page styles (Schibsted Grotesk)
sketch.js                     the sketch: listening, analysis, lace, records, monitor
assets/sonic-lace-heading.png title artwork
assets/bg-desktop.jpg         lace background (wide screens)
assets/bg-mobile.jpg          lace background (phones, narrow screens)
```

Built with [p5.js](https://p5js.org) (loaded from jsDelivr) and the Web Audio API. Typeface: [Schibsted Grotesk](https://fonts.google.com/specimen/Schibsted+Grotesk) via Google Fonts. All tunable numbers live at the top of `sketch.js` (`AUDIO_RULES`, `LACE_RULES`, `WANDER_RULES`, `CHAOS_RULES`, `CHARACTERS`).
