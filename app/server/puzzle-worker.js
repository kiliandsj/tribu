import { parentPort } from 'node:worker_threads';
import { generate } from '../public/shared/sudoku.js';
parentPort.on('message', level => parentPort.postMessage({ level, ...generate(level) }));
