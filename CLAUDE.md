# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Arguegraph is a small, dependency-free JavaScript (ES module) library for Dung-style abstract argumentation: an argument framework is a directed graph of arguments and defeats, and the library computes labellings/extensions under different semantics. It is mostly pedagogic. All library code lives in `lib.js`; all tests in `test.js`. There is no build or lint step.

## Commands

- Run all tests: `npm test` (Node's built-in runner, `node --test test.js`; there are no dependencies to install)
- Run a subset of tests: `node --test --test-name-pattern="Preferred labeller" test.js` (matches `describe`/`it` names)

Tests use `node:test` and `node:assert/strict`, not mocha or chai. `assertIncludesLabelling` in `test.js` checks that a list of labellings contains one deeply equal to the expected `Labelling`; array order matters.

CI (`.github/workflows/nodejsci.yml`) runs `npm test` on Node 22.x, 24.x and 26.x.

## Architecture

- **Set helpers** (top of `lib.js`): arguments are string ids and sets are plain arrays assumed to have no duplicates. `complement(A, B)` returns the members of **B** not in A, so the argument order is reversed from what you might expect. `powerset`, `isSubset`, `isStrictSubset`, `intersection` and `union` are module-private.
- **`ArgumentFramework`**: wraps a `defeatermap` (`{ arg: [defeaters of arg] }`). Every argument must be a key, even when it has no defeaters. The map stores *who defeats an argument*, not *who it attacks*; `defeatedBy(arg)` gives the reverse direction. The constructor validates the map and throws on bad input. Query methods (`isConflictFree`, `isAcceptable`, `isAdmissible`, `isComplete`, `isStable`, `isLegalLabelling`) take an optional `checkParams` flag (default `true`) that validates argument ids. Internal calls pass `false` to skip the check.
- **`Labelling`**: three disjoint arrays `in` / `out` / `undec`. `move(arg, from, to)` changes it in place, and `clone()` makes a copy. `equals()` sorts its own and the other labelling's arrays in place.
- **Labellers / semantics**: a private abstract base class `Labeller(af)` defines `extensions()` as the `in` set of each labelling from `labellings()`.
  - `GroundedLabeller`: iterative in/out propagation starting from all-undec (Caminada 2008 pp. 16–17; Modgil & Caminada 2009 §4.1). It returns a single labelling.
  - `PreferredLabeller`: starts from all-`in` and transitions illegally-in arguments to out/undec (super-illegal arguments first), pruning candidates that are strictly dominated (Modgil & Caminada 2009 §5.1).
  - `StableSemantics` and `IdealSemantics` extend `PreferredLabeller` and override only `extensions()`. Stable keeps preferred labellings with an empty `undec`. Ideal intersects the preferred extensions, then takes the largest admissible subset.
- Error messages are asserted verbatim in tests (e.g. `'unknown arg - 2'`), so changing a message means updating `test.js`.

## Notes

- The code was ported from CoffeeScript with decaffeinate (v0.3.0), which explains some idioms (`checkParams == null`, `var` closures, `!!ok`). A commented-out browser/CommonJS export block remains at the bottom of `lib.js`.
- The reference paper (Caminada 2008) is in `etc/`. The README TODO lists planned work: argument games, more semantics (semi-stable, eager, CF2), and enumerating all complete labellings.
