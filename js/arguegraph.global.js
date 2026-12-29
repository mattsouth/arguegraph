// Puts the arguegraph classes (ArgumentFramework, Labelling, GroundedLabeller, ...)
// on window, for the demo pages' classic scripts. js/arguegraph.js is a copy of
// lib.js from the main branch. Module scripts run before DOMContentLoaded, so
// page code that waits for that event can use the classes.
import * as arguegraph from './arguegraph.js';
Object.assign(window, arguegraph);
