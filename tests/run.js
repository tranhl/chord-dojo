import { runAll } from './harness.js';
import './chords.test.js';
import './picker.test.js';
import './detection.test.js';
import './buzz.test.js';
import './onset.test.js';
import './attempt.test.js';
import './tuner.test.js';
import './spaced.test.js';
import './history.test.js';

runAll(document.getElementById('out'));
