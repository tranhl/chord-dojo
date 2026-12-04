/** Starts the page: the styles, then the app (see App.svelte). */
import { mount } from 'svelte';
import App from './App.svelte';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/topbar.css';
import './styles/layout.css';
import './styles/stage.css';
import './styles/chord-diagram.css';
import './styles/controls.css';
import './styles/chord-pool.css';
import './styles/microphone.css';
import './styles/score.css';
import './styles/history.css';
import './styles/tone.css';
import './styles/rhythm.css';
import './styles/tuner.css';
import './styles/learn.css';
import './styles/settings.css';
import './styles/intro.css';

mount(App, { target: document.body });
