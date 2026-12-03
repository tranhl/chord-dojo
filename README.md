# Chord Dojo

A web app for getting faster at changing between open guitar chords. The app shows a chord and its chart and listens through the microphone. As soon as you play it, the next chord comes up. In **Challenge** mode each chord has a time limit; in **Practice** mode there's no limit and spaced repetition brings back the chords you find hard. You can hide the charts to practise from chord names only. A **Tuner** tab gets the guitar in tune first.

The app has no build step and no dependencies: plain HTML, CSS and JavaScript modules. Node is only used for the tests.

## Run it

```bash
python3 serve.py
```

Then open <http://localhost:8765>. The app needs the microphone, and browsers only allow it on `localhost` or `https://`, so open the app through the server rather than as a file. `serve.py` is a small wrapper around Python's built-in server that turns caching off. `python3 -m http.server` also works.

## Develop

[Devbox](https://www.jetify.com/devbox) sets up Node 22 and Python 3.12 (`devbox.json`). Once, to install the test tools and the browser the end-to-end tests drive:

```bash
devbox run setup
```

Then:

| Command | What it does |
| --- | --- |
| `devbox run serve` | serve the app on <http://localhost:8765> |
| `devbox run test` | unit tests (Vitest) |
| `devbox run test:watch` | unit tests, rerun on every change |
| `devbox run test:e2e` | end-to-end tests (Playwright, headless Chromium) |
| `devbox run build` | build the GitHub Pages site into `_site/` |

The same `npm test`, `npm run test:e2e` and so on work without Devbox, given Node 22 and Python 3.

## Deploy (GitHub Pages)

`.github/workflows/ci.yml` runs on every push and pull request:

1. **unit** and **e2e** run side by side. Any failing test fails the build. Traces of failed end-to-end tests are kept as a build artifact for a week.
2. **deploy** (pushes to `main` only, once both pass): `scripts/build-pages.sh` copies the app (`index.html`, `css/`, `js/`) into `_site/` and adds the commit to every module and stylesheet URL (`?v=<commit>`), then publishes it to GitHub Pages. Pages lets browsers cache files for 10 minutes, and without the version a visit just after a deploy could mix new modules with old ones.

Pages serves over `https://`, so the microphone works there. In the repository's **Settings → Pages**, the source must be **GitHub Actions**.

## Features

- **Challenge mode**: each chord has 1–10 s (in half-second steps) to be played. The clock counts down at the top of the stage and the bar under it shrinks, turning red in the last quarter. Play the chord and the next one appears at once. If time runs out, the chord is marked wrong (with what it sounded like) or "nothing heard", and the run moves on. Chords come shuffled (each once per round, never twice in a row) or **in the order you selected them** (handy for a fixed progression).
- **Practice mode**: no time limit. Each chord waits until you play it, with a clock counting up. Chords are picked by spaced repetition (below), so the ones you miss or skip come back within a few changes. `→` or the **Skip** button moves on without playing.
- **Change time**: every chord you play is timed from when it appeared to the strum that played it, not to when the app recognised it, so the analysis delay doesn't count against you. The score card shows the average, and so do each run, each chord and the history chart. In Challenge mode a chord whose time runs out (wrong, nothing heard or buzzing) counts as taking the whole time limit, the least it would have taken, so misses can't make the average look faster. The run results say so when it happens. Skips in Practice mode, and the chord cards behind spaced repetition, count only chords actually played.
- **Results**: ✓ right in time, *slow* (right, but after the time ran out), ✗ wrong, nothing heard, *skipped* (practice), or *buzzing* (hard mode). Only ✓ counts towards accuracy and streaks.
- **30 open chords** with finger numbers and highlighted root notes: major, minor, 7, m7, maj7, sus2/sus4 and add9. There are presets (Beginner 8, CAGED, G·C·D·Em, 7ths, All).
- **Runs**: 8, 16, 24 or 32 chords per run, or endless. No chord is shown until you press Start: between runs the stage shows what the next run will be. A run stops by itself after its last chord, and the stage shows how it went at a glance: accuracy, average change time (and whether it beat your last run), best streak, and a bar for each chord's change time, slowest first, with ✓ / ◷ slow / ✗ marks. The stage shows how far through a run you are. An optional 3-second countdown gives you time to get your hand in place for the first chord; strum it once the countdown ends.
- **Start / Stop** sits on the stage, under the chord (or `Space`). What the run will be, and what the mode means, is shown there before you start.
- **Controls**: one bar under the stage holds the mode, the time per chord (Challenge only), the chords per run, what to show (chart, next chord) and **Settings** (⚙).
- **Settings** (⚙): the microphone: input, level meter, noise gate, strictness, hard mode, and what the mic is hearing. A red dot on the button means the microphone is off.
- **Next chord in view**: the next chord waits, faded, to the right of the current one. At each change the chords slide along like a carousel. **Show → Next** turns it off.
- **Hide the chart** (`H`, or **Show → Chart**) to practise from chord names only.
- **Sound cues**: a short tone for a right chord and a lower one for a miss, with ticks for the countdown. They're pitched outside the range the mic listens to, so they can play through speakers.
- **Live feedback**: an indicator shows whether what you're playing right now matches. Audio is analysed in the browser and never leaves your device.
- **Microphone**: the app asks for it once, when it loads, and the trainer and the tuner share it. It stays on while the app is open. If permission is refused, a **Try again** button appears on the stage, in Settings and on the Tuner tab. Browsers only start audio after a click or key press, so if the badge says *Paused*, click anywhere.
- **History**: every run you finish or stop is saved in this browser, together with your settings. The History card shows totals, a chart of the average change time for recent runs, a chord-by-chord strip for each run, and where each chord stands (needs work / learning / solid) with its average change time. **Export** downloads it all as JSON; **Clear** deletes the runs and chord progress but keeps your settings.
- **Hard mode**: the right chord also has to ring clean before it counts. If it is still buzzing when time runs out it scores as "≈ buzzing", and the live indicator tells you while it's happening. A buzz meter shows the level against the line where it starts counting.

- **Tuner** (its own tab; `#tuner` opens it directly): play one string and it shows the note, how many cents off it is on a needle, and whether to tighten or loosen the string. It picks the nearest string by itself, or you can choose one to tune a string that is far off. Strings held in tune for half a second get a ✓. The reference pitch is adjustable (A4 = 430–450 Hz). Switching to the tuner stops a run.

Keyboard: `Space` start/stop, `H` toggle chart, `↑`/`↓` time per chord in Challenge mode (±0.5 s, hold `Shift` for ±1 s), `→` skip (practice).

## How the listening works

1. Every 40 ms the latest ~0.34 s of microphone audio goes through an FFT (`js/fft.js`).
2. Spectral peaks between 70 Hz and 1.4 kHz are folded into a 12-note **chroma** vector. The guitar's tuning offset is estimated from the peaks first, so a guitar that is slightly sharp or flat still reads correctly (`js/chroma.js`). The sound cues sit above 1.4 kHz, so they are never counted as notes.
3. Each chord's template is built from its **exact voicing** plus the harmonics of each string. The chord on screen counts as played when it matches well and no other chord matches clearly better.
4. **String by string.** Chroma folds octaves together, so a chord with a string left out or an extra string ringing can still match it. So the same peaks are also kept note by note (C2–C7), and the voicing is checked against them:
   - every string whose note no other string makes must be sounding (*Almost: the A string isn't sounding*);
   - every muted string must stay quiet: the notes its open string would add must not be there (*Almost: mute the low E string*);
   - no note the chord can't make, harmonics included, may ring (*Almost: a stray F is ringing*). This catches a finger on the wrong fret and a different chord that shares the same notes.

   Some things can't be told from the sound. A string an octave above another string in the chord (G's top G over its bass G) can't be checked as missing: the lower string's harmonic is the same note. G and Gmaj7 differ only in G4 against F♯4 on the top string, and each is a harmonic of the other chord, so the two can be mistaken for each other. Leftover notes of the previous chord count as stray, so lift the old fingers as you change.
5. **Spotting strums.** Each frame also compares the spectrum of the newest ~40 ms of audio with the 40 ms before it. When a large share of the newest sound is new (spectral flux), that is a strum (`OnsetDetector` in `js/listener.js`). This catches a soft strum over a chord that is still ringing, which a jump in level would miss.
6. `js/attempt.js` listens for the chord on screen, and only for a fresh strum of it. The previous chord ringing on can sound a lot like the next one (Dm with a finger lifting off is nearly D), so matching frames only count once they are mostly made of a strum that came at least 0.2 s after the chord appeared. Strums in those first 0.2 s are ignored: nobody changes chord that fast, and it keeps the sound cue and fingers leaving the strings from counting. If a strum is missed, sound clearly louder than the previous chord also counts as fresh. The chord counts as played once it has matched for 3 frames in a row and for a quarter of a second after the strum: a strum takes a moment to reach the top strings, and a wrong note there isn't heard in the first frames. Until it is strummed, the live indicator shows *Listening…*.
7. **Timing the change.** The change is timed from the strum that started the matching frames. If no strum was picked up close enough, it is timed from when the chord began to fill the window. Recognition lags the strum by about a quarter of a second, so in Challenge mode the app keeps listening for 0.35 s after the clock reaches zero. A chord strummed in time still counts, and one strummed after it scores as *slow*.

**Strictness** sets how close a match must be, and how loud a string must be to count as sounding or as ringing when it shouldn't. *Normal* rejects a missing string, an extra open string and a stray note. *Strict* tightens all three. *Lenient* doesn't check for missing strings and lets quieter extra and stray notes through.

Tip: press **Calibrate** (in Settings) while the room is quiet to set the noise gate.

### The tuner

`js/pitch.js` finds the pitch with YIN (de Cheveigné & Kawahara): the shortest lag at which the waveform nearly repeats. It measures the period of the whole waveform, so a low string still reads at its true pitch on a mic that barely picks up its fundamental, and a strong second harmonic doesn't make it jump an octave. A real string is slightly stiff, so its upper harmonics run a little sharp; while they're loud, just after the pluck, they would pull the reading several cents sharp. So the first estimate is refined on a copy low-passed to the lowest two or three harmonics. Each reading uses about 60 ms of audio, 25 times a second. `js/tuner.js` averages the last fifth of a second, ignores one-off jumps, and picks the target string.

### Buzz detection (hard mode)

A buzzing string slaps against the fret wire and makes a broadband rasp. A clean chord has very little energy above a few kHz. `js/buzz.js` measures that rasp:

1. Each frame looks at only the newest ~43 ms of audio, so the rasp in one moment isn't averaged away by a longer window.
2. It takes the 25th-percentile power between 2.5 and 7 kHz. Using the percentile rather than the peak ignores clicks and single high harmonics. It subtracts the room's noise floor (learned while you're silent) and expresses the result in dB relative to the chord's fundamentals (70 Hz–1.4 kHz). The value therefore doesn't change with how hard you strum.
3. Once the chord matches, it only counts when the median of the last few readings is under the line. That lets you press harder to fix a buzz without strumming again, and the change is still timed from the strum.

Guitars and mics differ a lot in brightness, so the threshold is **learned from your own clean playing**. The app records the buzz level of correctly played chords. Hard mode sets its line a margin above the typical clean level and never lets it drop below a floor. Hard mode starts judging buzz after 5 correct chords. **Sensitivity** (Relaxed / Normal / Picky) sets the margin. Use **Re-learn my clean sound** after changing guitar, strings or mic.

Hard mode needs a mic that captures up to ~7 kHz. Bluetooth headset mics usually don't, so use the laptop's built-in mic or a USB mic.

## Practice order (spaced repetition)

`js/spaced.js` keeps a card per chord, in the style of SM-2 (the SuperMemo / Anki scheduler). The intervals are in seconds, so it works within a run as well as across days:

- **Played right:** the chord's interval grows. It is 30 s, then 2 min, then the last interval × the chord's *ease*. Ease starts at 2.5 and rises a little with each success.
- **Missed** (wrong chord, nothing heard, skipped, slower than the time in Challenge mode, or buzzing in hard mode): the interval drops to 10 s and the ease falls, so that chord also grows back more slowly. Slow and buzzing lower the ease less than a wrong chord.
- **Picking:** Practice weights each chord by how overdue it is (time since its last attempt ÷ its interval), squared. It never repeats the last chord, or the last two in pools of 5 or more. A chord you keep missing comes back about every third change, chords you've nailed are rested but still turn up now and then, and chords never scored count as due.

Challenge runs update the cards too, so Practice already knows your weak chords. Each card also keeps the chord's average change time.

Runs (`chord-dojo:runs:v1`, newest 500 kept), chord cards (`…:chords:v1`) and settings (`…:settings:v1`) live in `localStorage`. They stay on this device and in this browser, and clearing the site's data deletes them, so use Export to keep a copy. Data saved before the app was renamed (under `open-chord-trainer:…`) moves to the new keys on the first visit (`js/storage.js`).

## Tests

**Unit tests** (`tests/*.test.js`, Vitest) check every voicing against its chord formula, test the shuffle, and run the detector on synthesized strums of all 30 chords under ten conditions: out of tune, thin laptop mic, noisy room, ringing out, slow strum and so on. Each chord must be recognised as itself and pass the string-by-string check, and wrong chords must be rejected, as must every chord with a string left out, an extra open string, or one string a fret off (over 2,500 strums). The buzz tests run strums with simulated fret buzz alongside clean ones and pick scrapes. Buzzing chords must be flagged and clean ones must pass. The tuner tests check pure tones to within half a cent, and every open string to within 1.5 cents: in tune or out, on a thin mic, in a noisy room and just after the pluck. They also check the smoothing and the tuned marks. The onset tests check that each strum is found once, including soft strums over a ringing chord, and that a chord ringing out in a noisy room sets none off. The attempt tests check that a chord change is timed from the strum, that the previous chord ringing on (even a Dm that sounds like D as the fingers lift) never counts, that a chord already ringing has to be strummed again, that a slow strum with a wrong top string is never accepted on its first, low strings, and that time-outs report what was heard. Other tests check that timed-out challenge chords count at the time limit in the averages, the spaced-repetition schedule (a chord that is always missed must come up far more often, and never back to back), and that runs, including ones saved by older versions, and chord cards are saved and read back safely. The detection tests are split across several files (`tests/strings-*.test.js`, with shared strums in `tests/strums.js`) so Vitest can run them in parallel.

**End-to-end tests** (`e2e/*.spec.js`, Playwright) drive the real app in Chromium with a fake microphone (`e2e/fake-mic.js`): `getUserMedia` returns a stream the test plays synthesized strums into. They check that the app loads with the microphone on; that in Practice mode a wrong note on the top string is called out (*a stray F is ringing*), is never shown as ✓ and doesn't move on, while the right chord does; that a string left out is called out; that in Challenge mode chords played in time are scored right, and chords that time out count as the whole limit (*misses count as 1.0 s*); that `Space` starts and stops a run but not while Settings is open; and that history saved under the old app name carries over.

## Layout

```
index.html        app shell
css/style.css     styles
js/main.js        UI wiring, state, scoring
js/chords.js      chord library (frets, fingers, notes)
js/diagram.js     SVG chord charts
js/cues.js        sound cues (right, miss, countdown)
js/picker.js      shuffle / in-order / spaced-repetition chord selection
js/spaced.js      spaced-repetition cards and picking
js/history.js     saved runs and chord cards (localStorage)
js/listener.js    microphone capture, per-frame analysis, strum onsets
js/fft.js         radix-2 FFT
js/chroma.js      chroma extraction, chord templates, matching
js/buzz.js        fret-buzz measure and learned threshold
js/attempt.js     listens for each chord, times the change
js/pitch.js       single-note pitch detection (YIN) for the tuner
js/tuner.js       tuner readings: notes, cents, target string, tuned marks
js/settings.js    persisted settings (localStorage)
js/storage.js     localStorage keys, and moving data saved under the old app name
tests/            unit tests (Vitest), strum synthesizer
e2e/              end-to-end tests (Playwright), fake microphone
scripts/          GitHub Pages build
.github/          CI: unit and end-to-end tests, then deploy to GitHub Pages
devbox.json       development environment (Node, Python)
serve.py          no-cache local server
```
