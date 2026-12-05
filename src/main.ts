/** Starts the page: the styles, then the app (see app/App.svelte). */
import { mount } from 'svelte';
import App from './app/App.svelte';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './common/base.css';
import './app/topbar.css';
import './common/cards.css';
import './trainer/trainer.css';
import './trainer/stage/stage.css';
import './common/chords/chord-diagram.css';
import './common/controls.css';
import './trainer/setup/chord-pool.css';
import './settings/microphone/microphone.css';
import './trainer/score/score.css';
import './trainer/history/history.css';
import './tone/tone.css';
import './rhythm/rhythm.css';
import './tuner/tuner.css';
import './learn/learn.css';
import './learn/path/path.css';
import './learn/lessons/lessons.css';
import './learn/lessons/basics/basics.css';
import './learn/lessons/two-strings/two-strings.css';
import './learn/lessons/two-shapes/two-shapes.css';
import './settings/settings.css';
import './intro/intro.css';

mount(App, { target: document.body });
