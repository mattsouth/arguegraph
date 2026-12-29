# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Arguegraph is a small, dependency-free JavaScript (ES module) library for Dung-style abstract argumentation: an argument framework is a directed graph of arguments and defeats, and the library computes labellings/extensions under different semantics. It is mostly pedagogic. All library code lives in `lib.js`; all tests in `test.js`. There is no build or lint step.

## Commands

- Run all tests: `npm test` (Node's built-in runner, `node --test test.js`; there are no dependencies to install)
- Run a subset of tests: `node --test --test-name-pattern="Preferred labeller" test.js` (matches `describe`/`it` names)

Tests use `node:test` and `node:assert/strict`, not mocha or chai. `assertIncludesLabelling` in `test.js` checks that a list of labellings contains one equal to the expected `Labelling` (using `Labelling.equals`).

CI (`.github/workflows/nodejsci.yml`) runs `npm test` on Node 22.x, 24.x and 26.x. Node 22 is the minimum (`engines` in `package.json`) because the code relies on the native ES2025 Set methods.

## Architecture

- **Sets of arguments**: arguments are string ids and every set of arguments is a `Set`, using the native `union` / `intersection` / `difference` / `isSubsetOf` / `isDisjointFrom` methods. Methods that take a set of arguments accept any iterable (arrays included). Everything the library returns as a set of arguments is a `Set`, but `labellings()` and `extensions()` return arrays (of `Labelling`s and of `Set`s). The only module-private helpers are `isSameSet`, `isStrictSubset` and `powerset`.
- **`ArgumentFramework`**: built from a plain object `{ arg: [defeaters of arg] }`. Every argument must be a key, even when it has no defeaters. It stores *who defeats an argument*, not *who it attacks*. The constructor validates the object, throws on bad input, and builds `argids` (a `Set`), `defeatermap` (`Map` of arg to its defeaters, read with `defeatersOf(arg)`) and `defeatsmap` (the reverse, read with `defeatedBy(arg)`). These Sets are returned directly, not copied, so callers must not change them. Query methods (`isConflictFree`, `isAcceptable`, `isAdmissible`, `isComplete`, `isStable`) take an optional `checkParams` flag (default `true`) that validates argument ids. The framework also checks labellings: `illegallyIn(labelling)` / `illegallyOut(labelling)` return the arguments breaking the in/out rules (and throw for unknown arguments unless `checkParams` is `false`), and `isLegalLabelling` returns `false` for a labelling that doesn't cover exactly the framework's arguments. Internal calls pass `false` to skip the check.
- **`Labelling`**: three disjoint Sets `in` / `out` / `undec`, copied from the constructor's arguments. `move(arg, from, to)` changes it in place and returns it, and `clone()` makes a copy. `equals()` ignores order. `unlabelled(args)` returns the members of `args` that have no label. A `Labelling` is deliberately a plain value not linked to any framework; checks against a framework live on `ArgumentFramework`.
- **Labellers / semantics**: a private abstract base class `Labeller(af)` defines `extensions()` as the `in` set of each labelling from `labellings()`; its `labellings()` throws, so subclasses must implement it.
  - `GroundedLabeller`: iterative in/out propagation starting from all-undec (Caminada 2008 pp. 16–17; Modgil & Caminada 2009 §4.1). It returns a single labelling.
  - `PreferredLabeller`: starts from all-`in` and transitions illegally-in arguments to out/undec (super-illegal arguments first), pruning candidates that are strictly dominated (Modgil & Caminada 2009 §5.1).
  - `StableSemantics`, `SemiStableSemantics` and `IdealSemantics` extend `PreferredLabeller`. Stable overrides only `extensions()`, keeping preferred labellings with an empty `undec` (its `labellings()` still returns all the preferred ones). Semi-stable overrides `labellings()`, keeping the preferred labellings with minimal `undec`. That equals the definition over complete labellings, because every semi-stable labelling is preferred. Ideal intersects the preferred extensions, then takes the largest admissible subset.
- Error messages are asserted verbatim in tests (e.g. `'unknown arg - 2'`), so changing a message means updating `test.js`.

## Notes

- The demo site on the `gh-pages` branch ships its own older copy of the library (`js/arguegraph.js`), so API changes here don't affect it.
- The reference paper (Caminada 2008) is in `etc/`. The README TODO lists planned work: argument games, more semantics (eager, CF2), and enumerating all complete labellings.
