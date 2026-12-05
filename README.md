# Helio

A web app for getting good at guitar. It listens through the microphone as you play and tells you what to fix. The **Chords** view drills changes between chords, open and barre: it shows a chord and its chart, and as soon as you play it, the next chord comes up. In **Challenge** mode each chord has a time limit; in **Practice** mode there's no limit and spaced repetition brings back the chords you find hard. You can hide the charts to practise from chord names only. A **Rhythm** view has you strum chord progressions to a metronome, and a **Tuner** view gets the guitar in tune first. **Learn** teaches barre chords and the major scale a step at a time, listening as you go. Switch between them from the menu at the top left.

The app is written in [TypeScript](https://www.typescriptlang.org) and [Svelte](https://svelte.dev), and built with [Vite](https://vite.dev). The listening, judging and timing are plain TypeScript modules with no dependencies (`src/common/audio/`, and the `.ts` modules in each feature's folder).

## Run it

It needs Node 22.

```bash
npm ci
npm run dev
```

Then open <http://localhost:8765>. The app needs the microphone, and browsers only allow it on `localhost` or `https://`, so open the app through the server rather than as a file.

## Develop

Once, to install the browser the end-to-end tests drive:

```bash
npx playwright install chromium
```

Then:

| Command | What it does |
| --- | --- |
| `npm run dev` | serve the app on <http://localhost:8765>, reloading on every change |
| `npm run check` | type-check: the app and its unit tests with svelte-check, the end-to-end tests and configs with `tsc` |
| `npm test` | unit tests (Vitest) |
| `npm run test:watch` | unit tests, rerun on every change |
| `npm run test:e2e` | end-to-end tests (Playwright, headless Chromium) |
| `npm run build` | build the GitHub Pages site into `_site/` |
| `npm run preview` | serve the built site on <http://localhost:8765> |

## Deploy (GitHub Pages)

`.github/workflows/ci.yml` runs on every push and pull request:

1. **types**, **unit** and **e2e** run side by side. A type error or any failing test fails the build. Traces of failed end-to-end tests are kept as a build artifact for a week.
2. **deploy** (pushes to `main` only, once all three pass): `npm run build` bundles the app into `_site/`, then publishes it to GitHub Pages. Vite puts a hash of each file's contents in the script and stylesheet names, so although Pages lets browsers cache files for 10 minutes, a visit just after a deploy never mixes new code with old.

Pages serves over `https://`, so the microphone works there. In the repository's **Settings → Pages**, the source must be **GitHub Actions**.

## Features

- **Challenge mode**: each chord has 1–10 s (in half-second steps) to be played. The clock counts down at the top of the stage and the bar under it shrinks, turning red in the last quarter. Play the chord and the next one appears at once. If time runs out, the chord is marked wrong (with what it sounded like) or "nothing heard", and the run moves on. Chords come shuffled (each once per round, never twice in a row) or **in the order you selected them** (handy for a fixed progression).
- **Practice mode**: no time limit. Each chord waits until you play it, with a clock counting up. Chords are picked by spaced repetition (below), so the ones you miss or skip come back within a few changes. `→` or the **Skip** button moves on without playing.
- **Change time**: every chord you play is timed from when it appeared to the strum that played it, not to when the app recognised it, so the analysis delay doesn't count against you. The score card shows the average, and so do each run, each chord and the history chart. In Challenge mode a chord whose time runs out (wrong, nothing heard or buzzing) counts as taking the whole time limit, the least it would have taken, so misses can't make the average look faster. The run results say so when it happens. Skips in Practice mode, and the chord cards behind spaced repetition, count only chords actually played.
- **Results**: ✓ right in time, *slow* (right, but after the time ran out), ✗ wrong, nothing heard, *skipped* (practice), or *buzzing* (the right chord, but with fret buzz). Only ✓ counts towards accuracy and streaks.
- **30 open chords** with finger numbers and highlighted root notes: major, minor, 7, m7, maj7, sus2/sus4 and add9. There are presets (Beginner 8, CAGED, G·C·D·Em, 7ths, All).
- **Barre chords**: the **Barre chords** card adds them to a run, beside the open chords picked in the Chords card (or instead of them). Pick the shapes (the **E shape**, its root on the low E string, and the **A shape**, its root on the A string), the qualities (major, minor, 7, m7, maj7, sus4) and the frets the barre lies across (1 to 12). The app makes every chord that matches: up to 144. On the stage a barre chord shows its name, where it is played (*E shape · fret 3*) and its chart (up the neck, the chart names its top fret). Everywhere else it is named with its place, *G (E shape, fret 3)*, so it isn't taken for the open G. Only that voicing counts: an open G played for it is a stray B ringing. The history and spaced repetition keep each barre chord apart from the open chord of the same name.
- **Runs**: 8, 16, 24 or 32 chords per run, or endless. No chord is shown until you press Start: between runs the stage shows what the next run will be. A run stops by itself after its last chord, and the stage shows how it went at a glance: accuracy, average change time (and whether it beat your last run), best streak, and a bar for each chord's change time, slowest first, with ✓ / ◷ slow / ✗ marks. The stage shows how far through a run you are. A 3-second countdown gives you time to get your hand in place for the first chord; strum it once the countdown ends.
- **Start / Stop** sits on the stage, under the chord (or `Space`). What the run will be is shown there before you start.
- **Controls**: the bar under the stage holds the mode, the time per chord and the order, shuffled or as picked (both Challenge only), the chords per run and what to show (chart, next chord).
- **Side panels**: the Chords and Barre chords cards fold away to their titles and counts (click the title). They stay as you left them.
- **Settings** (⚙, top right, in every view): the microphone (input, level meter, noise gate); the sound cues' volume; chord detection (what the mic is hearing, note by note, then strictness, responsiveness and guitar tone); and buzz detection. A red dot on the button means the microphone is off.
- **Next chord in view**: the next chord waits, faded, to the right of the current one. At each change the chords slide along like a carousel. **Show → Next** turns it off.
- **Hide the chart** (`H`, or **Show → Chart**) to practise from chord names only.
- **Sound cues**: a short tone for a right chord and a lower one for a miss, with ticks for the countdown. They're pitched outside the range the mic listens to, so they can play through speakers.
- **Live feedback**: an indicator shows whether what you're playing right now matches. Audio is analysed in the browser and never leaves your device.
- **Responsiveness** (Settings): how quickly the live feedback in the Chords view follows the sound. A ringing chord's readings waver (a string fades before the rest, two close chords trade places), so showing each one at once flickers. **Fast** does that. **Balanced**, the default, shows a new reading once it has lasted 0.2 s, and **Steady** once it has lasted 0.4 s; the first word on a strum still comes at once. Scoring and the tuner don't depend on it.
- **Intro**: a first visit opens a short intro instead of a permission prompt. It explains the views and how the app listens, says why it needs the microphone (the sound is analysed on the device and never recorded or uploaded), turns the microphone on only when you press the button, then shows the same microphone controls as Settings (input, level meter, noise gate, Calibrate) while it checks that it hears a strum, and asks whether the guitar is acoustic, clean electric or distorted. It can be skipped (`Escape` or *Skip intro*) and seen again from Settings. Anyone who used the app before it existed doesn't see it.
- **Microphone**: the views share one microphone. It is let go while you're elsewhere (another window has focus, another tab or app, the screen locked), so the browser and the phone stop showing it in use; a run in progress stops. It comes back on when you return if the browser still allows it. On later visits it turns on by itself if the browser already allows it; if the browser would ask again, nothing pops up as the page loads, and it turns on when you press Start (or the button in Settings or the Tuner view). If permission is refused, a **Try again** button appears on the stage, in Settings and in the Tuner view. Browsers only start audio after a click or key press, so if the badge says *Paused*, click anywhere.
- **History**: every run you finish or stop is saved in this browser, together with your settings. The History card shows totals, a chart of the average change time for recent runs, a chord-by-chord strip for each run, and where each chord stands (needs work / learning / solid) with its average change time. **Export** downloads it all as JSON; **Clear** deletes the runs and chord progress but keeps your settings.
- **Electric guitar**: in Settings, **Guitar tone** is *Acoustic*, *Clean* (an electric through a clean or lightly crunchy amp) or *Distorted*. Distortion mixes a chord's notes into new ones, which on a clean tone would count as stray notes; on *Distorted* the app works out which notes each chord makes through distortion and looks for mistakes only among the rest. Right chords still pass, but fewer mistakes can be heard (on synthesized high-gain strums: about 70% of strings left out, 80% of strings a fret off and 65% of muted strings ringing are still caught, against all of them on a clean tone), and very heavy distortion can make it reject chords played right. The app listens for distortion as you play: on *Clean* it offers to switch the tone if your guitar sounds distorted (never on *Acoustic*, which can't be), and on *Distorted* it warns when the distortion is heavy enough to make judging unreliable, suggesting you turn the gain down, or give the app your guitar's dry signal (DI) and choose *Clean*. Buzz detection is off on *Distorted*, since distortion reads as fret buzz.
- **Buzz detection** (always on with a clean tone): the right chord also has to ring clean before it counts. If it is still buzzing when time runs out it scores as "≈ buzzing", and the live indicator tells you while it's happening. A buzz meter shows the level against the line where it starts counting.

- **Rhythm** (its own view; `#rhythm` opens it directly; early version): pick a chord progression (G–D–Em–C, a 12-bar blues and others), a strumming pattern (whole notes up to D · DU · UDU), a tempo (40–140 bpm) and how many times through. Under *Make it your own* you can change the chord of any bar, add bars (up to 16) or take them out, and tap each of the pattern's eight slots through down, up and rest. A preset you change becomes *Custom*, and choosing *Custom* again after trying a preset brings yours back. A metronome counts in one bar, then you play one chord a bar. Every strum is timed against its slot in the pattern: the lane under the chord lights each one green (within 30 ms), blue (within 60 ms), amber (early or late) or red (missed), and every bar's chord is checked string by string, as in the Chords view. The results show the share of strums on the beat, clean bars, whether you lean ahead of or behind the beat and how steady you are, and each bar with what went wrong (*stray C♯ ringing*, *the B string not sounding*). The app hears when you strum but not which way, so the up and down arrows are a guide. The click is pitched where neither the chord detector nor the strum timer listens, so it's safe through speakers. Rhythm runs aren't saved to History yet.
- **Learn** (its own view; `#learn` opens it directly): a path to barre chords, a lesson at a time. Lesson 0, *How barre chords work* (`#learn/barre-basics`), is interactive: it asks you to play the open E fingered 2 3 4 (your index finger becomes the nut), then to slide the shape up the neck while a chart follows the fret the app hears it at, and names the chord after the note under your index finger: the root. Its last part shows the root on two charts that label each string with the note it plays, and sums up every barre chord as two questions (which shape, and where is its root?) for the shape where you last played or picked it. Finishing the lesson there marks it done on the path (kept in this browser). *All lessons*, at the top of a lesson, leads back to the path. A bar floating at the foot of the lesson shows that the app is listening, how loud, and what it heard (*Heard G · E shape, fret 3*, or which string isn't ringing), and leads back or on to each part. Lesson 1, *Notes on two strings* (`#learn/two-strings`), drills the notes on the low E and A strings to the 12th fret, where every barre chord's root sits: a run of 20 notes, each named with its string (*C, on the A string*) and timed (2–8 s; Start or `Space`). The app hears the note as the tuner does, so it can't tell the strings apart, and the same pitch on the other string counts. A wrong note shows on a fretboard of the two strings with which way to go (*B: that's fret 2. Go one fret higher.*); a note not found in time shows where it was. You can drill one string or both, and the natural notes or all twelve. A note is solid once you find it first time in under 3 seconds, three times running; between runs the fretboard maps every note with the solid ones filled, the path shows how many of the 24 are solid, and the lesson is done when they all are (kept in this browser). Lesson 2, *The two shapes* (`#learn/two-shapes`), puts the E shape (root on the low E string) and the A shape (root on the A string) on a board, each as a major, minor, 7 and m7 chord. Each chart is the chord at its row's fret (− and + move it), with every string labelled by the part it plays (R, 3 or ♭3, 5, ♭7), and a dashed ring where a finger sat in the major shape before minor or 7 moved it. The board asks for one shape at a time (*Play this*; click another to pick it) and ticks it off when it hears it with the barre at any fret; the row's charts follow to that fret. The sound can't always tell the shapes apart: the E shape at fret 6 and up plays the A shape five frets down with one more root on top, which the strings below make as a harmonic, and the open A chords are the E shape at fret 5 without it. So the shape asked for counts whenever the sound fits it, another only when the sound fits nothing else, and the listening bar names both when it can't tell (*E shape, fret 8 or A shape, fret 3*). The shapes played are kept in this browser; the lesson is done when all eight are. Lesson 3, *Find it* (`#learn/find-it`), is a run of 10 chord names with no chart (Start or `Space`), each up for 20 seconds: play it as a barre chord in either shape, anywhere on the neck. Stuck, a hint at a time (*Where's the root?*, then *Which shape?*, or `H`) shows the root on the fretboard of the low E and A strings, then both charts; a chord not found in time shows them before the next. You pick the qualities (major, minor, 7, m7) and the roots (natural notes or all twelve). The best run played to its end is kept, and shown on the path; a clean run, every chord found without a hint, finishes the lesson. On the path, the first lesson not yet done stands out.
- **Tuner** (the tuning-fork button beside Settings, top right, opens it and closes it back to the view you were in; `#tuner` opens it directly): play one string and it shows the note, how many cents off it is on a needle, and whether to tighten or loosen the string. It picks the nearest string by itself, or you can choose one to tune a string that is far off. Strings held in tune for half a second get a ✓. The reference pitch is adjustable (A4 = 430–450 Hz). Switching views stops a run.

Keyboard: `T` open and close the tuner (from any view), `Space` start/stop (Chords and Rhythm), `↓` on the view menu to open it and `↑`/`↓` then `Enter` to pick a view, `H` toggle chart, `↑`/`↓` time per chord in Challenge mode (±0.5 s, hold `Shift` for ±1 s), `→` skip (practice).

## How the listening works

1. Every 40 ms the latest ~0.34 s of microphone audio goes through an FFT (`src/common/audio/fft.ts`).
2. Spectral peaks between 70 Hz and 1.4 kHz are folded into a 12-note **chroma** vector. The guitar's tuning offset is estimated from the peaks first, so a guitar that is slightly sharp or flat still reads correctly (`src/common/audio/chroma.ts`). The sound cues sit above 1.4 kHz, so they are never counted as notes.
3. Each chord's template is built from its **exact voicing** plus the harmonics of each string. The chord on screen counts as played when it matches well and no other chord matches clearly better. Every chord the app knows is a template, open and barre alike. Another voicing of the same chord (the open G and the barre G) makes the same notes in other octaves, which chroma folds together, so it doesn't count as another chord: which voicing was played, the strings say.
4. **String by string.** Chroma folds octaves together, so a chord with a string left out or an extra string ringing can still match it. So the same peaks are also kept note by note (C2–C7), and the voicing is checked against them:
   - every string whose note no other string makes must be sounding (*Almost: the A string isn't sounding*);
   - every muted string must stay quiet: the notes its open string would add must not be there (*Almost: mute the low E string*);
   - no note the chord can't make, harmonics included, may ring (*Almost: a stray F is ringing*). This catches a finger on the wrong fret and a different chord that shares the same notes.

   Some things can't be told from the sound. A string an octave above another string in the chord (G's top G over its bass G) can't be checked as missing: the lower string's harmonic is the same note. G and Gmaj7 differ only in G4 against F♯4 on the top string, and each is a harmonic of the other chord, so the two can be mistaken for each other. Some barre chords make the same notes as another voicing, apart from notes an octave above ones both play, which are harmonics: the open A chords (A, Am, A7, Am7, Amaj7, Asus4) and the E shape at fret 5, the open D chords and the A shape at fret 5 or the E shape at fret 10, and the A shape at frets 1 to 7 and the E shape five frets higher. Each pair counts as the other. *Lenient* doesn't check for missing strings, so there the open F and Fmaj7, which are the top four strings of the E shape at fret 1, count as it too. Leftover notes of the previous chord count as stray, so lift the old fingers as you change.
5. **Spotting strums.** Each frame also compares the spectrum of the newest ~40 ms of audio with the 40 ms before it. When a large share of the newest sound is new (spectral flux), that is a strum (`OnsetDetector` in `src/common/audio/listener.ts`). This catches a soft strum over a chord that is still ringing, which a jump in level would miss.
6. `src/trainer/attempt.ts` listens for the chord on screen, and only for a fresh strum of it. The previous chord ringing on can sound a lot like the next one (Dm with a finger lifting off is nearly D), so matching frames only count once they are mostly made of a strum that came at least 0.2 s after the chord appeared. Strums in those first 0.2 s are ignored: nobody changes chord that fast, and it keeps the sound cue and fingers leaving the strings from counting. If a strum is missed, sound clearly louder than the previous chord also counts as fresh. The chord counts as played once it has matched for 3 frames in a row and for a quarter of a second after the strum: a strum takes a moment to reach the top strings, and a wrong note there isn't heard in the first frames. Until it is strummed, the live indicator shows *Listening…*.
7. **Timing the change.** The change is timed from the strum that started the matching frames. If no strum was picked up close enough, it is timed from when the chord began to fill the window. Recognition lags the strum by about a quarter of a second, so in Challenge mode the app keeps listening for 0.35 s after the clock reaches zero. A chord strummed in time still counts, and one strummed after it scores as *slow*.

**Strictness** sets how close a match must be, and how loud a string must be to count as sounding or as ringing when it shouldn't. *Normal* rejects a missing string, an extra open string and a stray note. *Strict* tightens all three. *Lenient* doesn't check for missing strings and lets quieter extra and stray notes through.

Tip: press **Calibrate** (in Settings, or in the intro) while the room is quiet to set the noise gate.

### Rhythm timing

Frames come every 40 ms, too coarse to time a strum, so on the frame that spots one (spectral flux up to 3 kHz) `locateOnset` in `src/common/audio/listener.ts` pins it down: it band-passes the last 0.1 s to the pick-attack band (1.5–6 kHz), measures the energy in 1 ms blocks, and finds the step up (the next 10 ms against the 20 ms before). The strum began at the first step nearly as big as the biggest, so a louder string later in the strum doesn't pull it late. On synthesized strums the median error is about 5 ms. The metronome clicks at 7 and 8.4 kHz, above the flux band, and are notched out before the step search. Expected strum times allow for the audio output and input latency the browser reports; if every strum leans the same way by a similar amount, that estimate may be off for your setup.

### Distortion

An overdriven amp is a nonlinearity: every pair of partials in the chord mixes into new ones at their sum and difference (intermodulation). That's why distorted thirds sound muddy, and why the stray-note check fails on a distorted chord played right. The research on this (neural distortion removal, instrument-agnostic transcription such as Basic Pitch) is too heavy for a browser, or untested on distortion. But the app always knows which chord should be playing, so `distortionNotes` in `src/common/audio/chroma.ts` predicts the notes distortion makes of that voicing (sums and differences of the first three harmonics of each note) and leaves them out of the stray and muted-string checks. `src/tone/distortion.ts` measures how distorted the guitar sounds: the share of the note spectrum in the notes distortion would make of the chord, on frames where the chord is recognised, over the last couple of seconds. Anything else the chord can't make is not distortion: an acoustic's body booming as each strum lands (its resonances around 110 and 200 Hz), an open string left out of the chord ringing along, or a wrong note. Frames where that is louder than distortion's own notes are skipped, so a clean acoustic never reads as distorted. A wrong note can also be one of the notes distortion would make (a string a fret off often is), but distortion spreads over many of them at once, while a wrong note puts it all into one note and its overtones: when one note holds nearly all of it, only the rest counts. Distortion also squashes the dynamics, so on a distorted tone a smaller rise counts as a strum.

### The tuner

`src/common/audio/pitch.ts` finds the pitch with YIN (de Cheveigné & Kawahara): the shortest lag at which the waveform nearly repeats. It measures the period of the whole waveform, so a low string still reads at its true pitch on a mic that barely picks up its fundamental, and a strong second harmonic doesn't make it jump an octave. A real string is slightly stiff, so its upper harmonics run a little sharp; while they're loud, just after the pluck, they would pull the reading several cents sharp. So the first estimate is refined on a copy low-passed to the lowest two or three harmonics. Each reading uses about 60 ms of audio, 25 times a second. `src/tuner/tuner.ts` averages the last third of a second, ignores a jump until three readings in a row agree with it, and picks the target string.

### Buzz detection

A buzzing string slaps against the fret wire and makes a broadband rasp. A clean chord has very little energy above a few kHz. `src/common/audio/buzz.ts` measures that rasp:

1. Each frame looks at only the newest ~43 ms of audio, so the rasp in one moment isn't averaged away by a longer window.
2. It takes the 25th-percentile power between 2.5 and 7 kHz. Using the percentile rather than the peak ignores clicks and single high harmonics. It subtracts the room's noise floor (learned while you're silent) and expresses the result in dB relative to the chord's fundamentals (70 Hz–1.4 kHz). The value therefore doesn't change with how hard you strum.
3. Once the chord matches, it only counts when the median of the last few readings is under the line. That lets you press harder to fix a buzz without strumming again, and the change is still timed from the strum.

Guitars and mics differ a lot in brightness, so the threshold is **learned from your own clean playing**. The app records the buzz level of correctly played chords. The detector sets its line a margin above the typical clean level and never lets it drop below a floor. Until it has heard 5 correct chords, it only flags obvious buzz. **Sensitivity** (Relaxed / Normal / Picky) sets the margin. Use **Re-learn clean sound** after changing guitar, strings or mic.

Buzz detection needs a mic that captures up to ~7 kHz. Bluetooth headset mics usually don't, so use the laptop's built-in mic or a USB mic. On a mic that doesn't, chords are still judged, just not for buzz.

## Practice order (spaced repetition)

`src/trainer/history/spaced.ts` keeps a card per chord, in the style of SM-2 (the SuperMemo / Anki scheduler). The intervals are in seconds, so it works within a run as well as across days:

- **Played right:** the chord's interval grows. It is 30 s, then 2 min, then the last interval × the chord's *ease*. Ease starts at 2.5 and rises a little with each success.
- **Missed** (wrong chord, nothing heard, skipped, slower than the time in Challenge mode, or buzzing): the interval drops to 10 s and the ease falls, so that chord also grows back more slowly. Slow and buzzing lower the ease less than a wrong chord.
- **Picking:** Practice weights each chord by how overdue it is (time since its last attempt ÷ its interval), squared. It never repeats the last chord, or the last two in pools of 5 or more. A chord you keep missing comes back about every third change, chords you've nailed are rested but still turn up now and then, and chords never scored count as due.

Challenge runs update the cards too, so Practice already knows your weak chords. Each card also keeps the chord's average change time.

Runs (`helio:runs:v1`, newest 500 kept), chord cards (`…:chords:v1`) and settings (`…:settings:v1`) live in `localStorage`. They stay on this device and in this browser, and clearing the site's data deletes them, so use Export to keep a copy. Data saved before the app was renamed (under `chord-dojo:…` or `open-chord-trainer:…`) moves to the new keys on the first visit (`src/common/storage.ts`).

## Tests

**Unit tests** (`*.test.ts` beside the code each one tests, Vitest) check every voicing, open and barre, against its chord formula and the root its name says, check the barre chords' names, spellings (B♭, G♯m), ids and barres, and which ones a selection on the Barre chords card picks, test the shuffle, and run the detector on synthesized strums of all 30 chords under twelve conditions: out of tune, thin laptop mic, noisy room, ringing out, slow strum, electric through a clean or crunchy amp and so on. Each chord must be recognised as itself and pass the string-by-string check, and wrong chords must be rejected, as must every chord with a string left out, an extra open string, or one string a fret off (over 2,500 strums). The buzz tests run strums with simulated fret buzz alongside clean ones and pick scrapes. Buzzing chords must be flagged and clean ones must pass. The tuner tests check pure tones to within half a cent, and every open string to within 1.5 cents: in tune or out, on a thin mic, in a noisy room and just after the pluck. They also check the smoothing and the tuned marks, and that a pitch wavering ±8 cents wavers under ±2 on the needle while a new string still takes over within 0.12 s. The onset tests check that each strum is found once, including soft strums over a ringing chord, and that a chord ringing out in a noisy room sets none off. The attempt tests check that a chord change is timed from the strum, that the previous chord ringing on (even a Dm that sounds like D as the fingers lift) never counts, that a chord already ringing has to be strummed again, that a slow strum with a wrong top string is never accepted on its first, low strings, and that time-outs report what was heard. Other tests check that timed-out challenge chords count at the time limit in the averages, the spaced-repetition schedule (a chord that is always missed must come up far more often, and never back to back), and that runs, including ones saved by older versions, chord cards and settings (the barre chords picked among them) are saved and read back safely. Every detection test judges against all 174 templates, open and barre. The barre detection tests play all 144 barre chords, clean and sharp on a thin laptop mic, at Normal and Strict: each played right must be accepted, and the open chord of the same name and the other shape's voicing must be rejected, except the pairs that make the same notes (see *How the listening works*). The detection tests run at 48 kHz, and a sample-rate test repeats the core checks at 44.1 kHz, which many devices record at. The distortion tests run every chord through a simulated overdriven amp: on a clean tone, distortion's own notes count as mistakes; on the distorted tone every chord played right is accepted and most mistakes are still caught; and the distortion meter tells clean, distorted and heavy apart, and a wrong note from distortion (even a string a fret off on a note distortion would make), and never takes an acoustic's body booming as a strum lands, or an open string ringing along, for distortion. The rhythm tests check how a run is laid out and how strums are paired with their slots and graded, time synthesized strums (down strums and up strums over a ringing chord, slow, soft, noisy, on a thin or quiet mic, electric with crunch or high gain) to a median error under 8 ms, check that a metronome click as loud as the guitar is never taken for a strum or for when one began, and that each bar's chord is judged on its own (a stray note in the last bar of G–D–Em–C flags that bar alone). The barre tests check that the E shape is heard at the right fret, 0 to 12, under all twelve playing conditions, that the open E and the shape at fret 12 are told apart at every strictness, that an open G or C isn't taken for the shape and a minor chord isn't heard as it, and that a barre with a string that doesn't ring still counts and names the string. The two-strings tests check the 24 notes and their names, that a note heard is judged right on its string to fret 12 and a wrong one says which way to go (to the nearer fret, for the open string's note), when a note becomes solid, that the next note is never the last and notes not yet solid come up more, and that every note on both strings, plucked alone, in tune or up to 30 cents off, is heard as itself. The detection tests are split across several files (`src/common/audio/strings-*.test.ts`, with shared strums in `src/common/audio/testing/strums.ts`) so Vitest can run them in parallel.

**End-to-end tests** (`e2e/*.spec.ts`, Playwright) drive the real app in Chromium with a fake microphone (`e2e/fake-mic.ts`): `getUserMedia` returns a stream the test plays synthesized strums into. They check that a first visit opens the intro and asks for the microphone only when told to, that it hears a strum, that the noise gate set there is the one in Settings, and that it keeps the tone chosen, that skipping it leaves the microphone off until Start, and that a later visit the browser would ask about waits for Start, and that the microphone is let go while another window or tab has the player's attention and comes back with them; that the app loads with the microphone on; that in Practice mode a wrong note on the top string is called out (*a stray F is ringing*), is never shown as ✓ and doesn't move on, while the right chord does; that a string left out is called out; that in Challenge mode chords played in time are scored right, and chords that time out count as the whole limit (*misses count as 1.0 s*); that `Space` starts and stops a run but not while Settings is open; that a run of barre chords alone, picked on the Barre chords card with the Chords card cleared, shows the chord's name, where it is played and its chart, counts the barre G (E shape, fret 3) and not the open G, and keeps the name and place when `H` hides the chart; that the barre chords picked survive a reload; that history saved under the old app name carries over; and, in the Rhythm view, that a progression strummed in time scores every strum and every bar, that a bar with a wrong note is called out, that a progression and pattern of your own are kept and played (and a pattern of only rests asks for a strum), and that switching views stops a run and the view menu works by mouse and keyboard, and the tuner button opens the tuner and closes it back to that view; in Learn, that lesson 0 hears the open E, follows the shape up the neck and can be moved by hand, sums up the shape where it was last picked or played in part 3, is done once finished there, and stays done; that the tuner opens over a lesson and closes back to it where the player was, and that the lesson leads back to the path; that lesson 1 asks for a note on a string, says where a wrong one is and which way to go, counts the right one, shows where a note not found in time was, and shows on the path that it's under way; that lesson 2 asks for each shape in turn, hears it anywhere on the neck (the E shape at fret 8 counting for the A shape at fret 3 it sounds like), keeps the shapes played, and is done once all eight are; that lesson 3 gives its hints one at a time, doesn't take the major chord for the minor, counts the chord in either shape, and is finished by a clean run; and that a distorted guitar on the clean tone brings up the offer to switch, that switching lets it be judged right, that the acoustic tone never offers it, and that very heavy distortion on the distorted tone brings up a warning that can be dismissed.

## Layout

The code is grouped by feature, and a folder inside another is a part of that feature: `src/trainer/stage/` is the Chords view's stage, `src/learn/lessons/basics/` is lesson 0. Each folder keeps together what its feature needs: the components that draw it (`.svelte`), its state (`.svelte.ts`, Svelte classes whose fields the components react to), its logic (plain `.ts` with no DOM or Svelte, so the unit tests run it directly), the types they share (`.types.ts`, beside the module that owns them), its stylesheet, and its unit tests (`.test.ts`). `src/common/` holds what every feature uses, the audio engine and the chord library among them. Features may use each other's parts: the tuner borrows Settings' device picker, and every feature reads the settings. `src/main.ts` loads all the stylesheets, in the order they cascade.

```
index.html                  app shell
src/main.ts                 mounts the app, loads the stylesheets
src/app/                    the shell around the views
  App.svelte                the views, keyboard shortcuts, the player leaving and coming back
  TopBar.svelte             the view menu, and the Tuner and Settings buttons
  navigation.svelte.ts      which view is showing, and the address
  frames.ts                 where each frame the microphone hears goes
  dialogs.svelte.ts         which dialogs are open
src/common/                 what every feature uses
  base.css                  colours, resets and type
  cards.css, controls.css   cards; buttons, switches, steppers and selects
  Segmented.svelte          a row of options, one picked
  Logo.svelte               the logo
  format.ts                 times, dates and percentages for display
  storage.ts                localStorage keys, and moving data saved under the old app name
  chords/                   chord library (frets, fingers, notes): the open chords and the barre chords; SVG chord charts
    barre.ts                the E and A barre shapes in six qualities, and how their chords are named
  audio/                    the audio context, the microphone, and what it hears
    audio.svelte.ts         the audio context and sound cues
    cues.ts                 sound cues (right, miss, countdown)
    mic.svelte.ts           the microphone: asking for it, letting it go while the player is away, level, gate
    listener.ts             microphone capture, per-frame analysis, strum onsets
    fft.ts                  radix-2 FFT
    chroma.ts               chroma extraction, chord templates, matching
    pitch.ts                single-note pitch detection (YIN)
    buzz.ts                 fret-buzz measure
    testing/                for the tests: a synthesized guitar, and strums under twelve playing conditions
src/trainer/                Chords
  trainer.svelte.ts         a run, from Start to the saved result
  live.svelte.ts            what the microphone hears right now, against the chord on screen
  attempt.ts                listens for each chord, times the change
  buzz.ts                   the buzz threshold, learned from chords played right
  picker.ts                 shuffle / in-order / spaced-repetition chord selection
  run-report.ts             how a run went, against the runs before it
  stage/                    the chord carousel, timer, live readout, and the ready and results panels
  setup/                    the chords to practise (open, with their presets, and barre), their order, and the run options
  score/                    the score of the run in progress
  history/                  saved runs and chord cards (localStorage), spaced repetition, the trend chart
src/rhythm/                 Rhythm: the stage, results, progression and pattern editing
  rhythm.ts                 patterns, progressions (presets and your own), strum timing and grading, bar-by-bar chord judging
  metronome.ts              metronome clicks, pitched out of the detectors' way
  rhythm.svelte.ts          a run in the Rhythm view
src/tuner/                  Tuner
  tuner.ts                  readings: notes, cents, target string, tuned marks
  tuner.svelte.ts           the tuner's reading
src/learn/                  Learn
  learn.ts                  which lessons are done (localStorage)
  path/                     the path: a card per lesson
  lessons/                  what every lesson has: the way back to the path, and the listening bar
    basics/                 lesson 0: the E shape at every fret, which fret it's heard at, its chart
    two-strings/            lesson 1: the drill, judging a note heard, when a note is solid, the fretboard
    two-shapes/             lesson 2: the eight shapes, which the sound fits, each string's part, the board
    find-it/                lesson 3: the run of chord names, the hints, when a chord is found, the best run
src/settings/               Settings, and the settings every feature reads (defaults, loading, saving)
  microphone/               the device, its level, what it hears, buzz
src/tone/                   how distorted the guitar sounds; the offer to switch tone, and the heavy-distortion warning
src/intro/                  the first-visit intro
e2e/                        end-to-end tests (Playwright), fake microphone
.github/                    CI: unit and end-to-end tests, then deploy to GitHub Pages
```
