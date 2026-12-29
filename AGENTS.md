# AGENTS.md

This file provides guidance to AI coding agents working with code in this repository.

## Overview

Arguegraph is a small, dependency-free JavaScript (ES module) library for Dung-style abstract argumentation: an argument framework is a directed graph of arguments and defeats, and the library computes labellings/extensions under different semantics. It is mostly pedagogic. All library code lives in `lib.js`; all tests in `test.js`. There is no build or lint step.

## Commands

- Run all tests: `npm test` (Node's built-in runner, `node --test test.js`; there are no dependencies to install)
- Run a subset of tests: `node --test --test-name-pattern="Preferred labeller" test.js` (matches `describe`/`it` names)

Tests use `node:test` and `node:assert/strict`, not mocha or chai. `assertIncludesLabelling` in `test.js` checks that a list of labellings contains one equal to the expected `Labelling` (using `Labelling.equals`).

CI (`.github/workflows/nodejsci.yml`) runs `npm test` on Node 22.x, 24.x and 26.x. Node 22 is the minimum (`engines` in `package.json`) because the code relies on the native ES2025 Set methods.

## Architecture

- **Sets of arguments**: arguments are string ids and every set of arguments is a `Set`, using the native `union` / `intersection` / `difference` / `isSubsetOf` / `isDisjointFrom` methods. Methods that take a set of arguments accept any iterable (arrays included). Everything the library returns as a set of arguments is a `Set`, but `labellings()` and `extensions()` return arrays (of `Labelling`s and of `Set`s). The module-private helpers are `isSameSet`, `isStrictSubset`, `sceptical` (the intersection of labellings' `in` sets) and `largestAdmissibleSubset`.
- **`ArgumentFramework`**: built from a plain object `{ arg: [defeaters of arg] }`.
  - Every argument must be a key, even when it has no defeaters. The object stores *who defeats an argument*, not *who it attacks*. The constructor validates it and throws on bad input.
  - It builds `argids` (a `Set`), `defeatermap` (a `Map` from each argument to its defeaters, read with `defeatersOf(arg)`) and `defeatsmap` (the reverse, read with `defeatedBy(arg)`). These Sets are returned directly, not copied, so callers must not change them.
  - Every method that takes argument ids has a final `checkParams` flag (default `true`) that throws for unknown arguments. Internal calls pass `false` to skip the check. The exception is `isLegalLabelling`, which returns `false` for a labelling that doesn't cover exactly the framework's arguments.
  - Checks of a labelling against the framework live here: `isLegalLabelling(labelling)`, plus `illegallyIn(labelling)` / `illegallyOut(labelling)`, which return the arguments that break the in/out labelling rules.
- **`Labelling`**: three disjoint Sets `in` / `out` / `undec`, copied from the constructor's arguments. The constructor throws if an argument has two labels. `move(arg, from, to)` changes it in place and returns it, and `clone()` makes a copy. `equals()` ignores order. `labelled()` returns every labelled argument, and `unlabelled(args)` the members of `args` without a label. A `Labelling` is deliberately a plain value, not linked to any framework.
- **Labellers / semantics**: a private abstract base class `Labeller(af)` defines `extensions()` as the `in` set of each labelling from `labellings()`; its `labellings()` throws, so subclasses must implement it.
  - `GroundedLabeller`: iterative in/out propagation starting from all-undec (Caminada 2008 pp. 16–17; Modgil & Caminada 2009 §4.1). It returns a single labelling.
  - `CompleteSemantics`: every complete labelling. It starts from the grounded labelling (every complete extension contains the grounded extension) and searches the conflict-free subsets of the remaining `undec` arguments, keeping the complete ones, so it is exponential in the number of arguments grounded leaves `undec`. The grounded labelling comes first.
  - `PreferredLabeller`: starts from all-`in` and transitions illegally-in arguments to out/undec (super-illegal arguments first), pruning candidates that are strictly dominated (Modgil & Caminada 2009 §5.1).
  - `StableSemantics`, `SemiStableSemantics` and `IdealSemantics` extend `PreferredLabeller`. Stable overrides only `extensions()`, keeping preferred labellings with an empty `undec`; its `labellings()` still returns all the preferred labellings. Semi-stable overrides `labellings()`, keeping the preferred labellings with minimal `undec`. That equals the definition over complete labellings, because every semi-stable labelling is preferred. Ideal intersects the preferred extensions, then takes the largest admissible subset.
  - `EagerSemantics` extends `SemiStableSemantics` and, like ideal, overrides only `extensions()`: the largest admissible subset of the intersection of the semi-stable extensions (Caminada 2007). `largestAdmissibleSubset` gets it by repeatedly dropping arguments the set no longer defends, rather than trying subsets.
  - `CF2Semantics` extends `Labeller` directly, because CF2 extensions need not be admissible (Baroni, Giacomin & Guida 2005). It works through the strongly connected components in order: it drops the arguments defeated by those already chosen and recurses on the rest. A framework that is a single component gets its maximal conflict-free sets. Its `labellings()` labels each extension `in`, what the extension defeats `out` and the rest `undec`, so they need not be legal.
- Error messages are asserted verbatim in tests (e.g. `'unknown arg - 2'`), so changing a message means updating `test.js`.

## Notes

- User-visible changes go in `CHANGELOG`, under the version they will ship in.
- The demo site is on the `gh-pages` branch. Its `js/arguegraph.js` is an unmodified copy of `lib.js`, which `js/arguegraph.global.js` puts on `window` for the pages' scripts. To update the demo, copy `lib.js` over it and adjust the pages for any API changes. The pages need an HTTP server to run locally (e.g. `python3 -m http.server`), because browsers don't load module scripts from `file://`.
- The reference paper (Caminada 2008) is in `etc/`. The README TODO lists planned work: argument games and alternative sources of arguments.
