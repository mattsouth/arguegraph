# Argumentation semantics in arguegraph

This page explains the eight semantics that arguegraph implements. It then works through two small argument frameworks that, between them, show every difference between those semantics.

## Frameworks, labellings and extensions

An argument framework is a set of arguments and an *attack* (or *defeat*) relation between them. In the diagrams below, `A --> B` means A attacks B. Arguegraph is given a framework the other way round, as a map from each argument to the arguments that attack it:

```js
import { ArgumentFramework } from 'arguegraph';
// A attacks B, and B attacks A
const af = new ArgumentFramework({ A: ['B'], B: ['A'] });
```

A *labelling* gives every argument exactly one of three labels: `in` (accepted), `out` (rejected) or `undec` (undecided). Most of the semantics below are built on *complete* labellings, in which:

- an argument is `in` if and only if every argument attacking it is `out` (so an unattacked argument is always `in`);
- an argument is `out` if and only if some argument attacking it is `in`;
- every other argument is `undec`.

The arguments labelled `in` form an *extension*. In extension terms, a set of arguments is *conflict-free* if none of them attacks another. It is *admissible* if it is conflict-free and defends each of its members, attacking every attacker. A complete labelling's `in` set is exactly a *complete* extension: an admissible set that contains every argument it defends.

A semantics picks out some labellings (or extensions) as acceptable. Some semantics always pick exactly one; others can pick several, or none at all.

## The semantics

Each semantics is a class in `lib.js`. Construct it with a framework, then call `labellings()` or `extensions()`:

```js
import { ArgumentFramework, PreferredLabeller } from 'arguegraph';
const af = new ArgumentFramework({ A: ['B'], B: ['A'] });
new PreferredLabeller(af).extensions();   // [ Set {'B'}, Set {'A'} ]
```

### Complete (`CompleteSemantics`)

Every complete labelling, as defined above. The others below either choose among the complete labellings or, in CF2's case, take a different approach. There is always at least one complete labelling. For two arguments that attack each other there are three: neither is accepted, A is accepted, or B is accepted.

Arguegraph lists the grounded labelling first.

### Grounded (`GroundedLabeller`)

The complete labelling with the fewest arguments `in`, which is also the one with the most arguments `undec`. It accepts the unattacked arguments, rejects what they attack, accepts what that leaves defended, and so on until nothing changes. It is the most sceptical semantics: it accepts only what is beyond dispute.

There is always exactly one grounded extension, and it is the intersection of all the complete extensions. It may be empty, as it is for two arguments that attack each other.

### Preferred (`PreferredLabeller`)

The complete labellings with as many arguments `in` as possible, where no other complete labelling's `in` set strictly contains theirs. A preferred extension is a maximal admissible set: it accepts as much as it can defend. There is always at least one. For two arguments that attack each other, there are two: {A} and {B}.

### Stable (`StableSemantics`)

The complete labellings with nothing `undec`: every argument is either accepted or rejected by an accepted argument. A stable extension attacks every argument outside it. Every stable extension is preferred, but some frameworks have no stable extension. The simplest is a single argument that attacks itself: it can't be `in`, because its attacker isn't `out`, and it can't be `out`, because its attacker isn't `in`.

`StableSemantics.extensions()` gives the stable extensions. Its `labellings()` returns all the preferred labellings.

### Semi-stable (`SemiStableSemantics`)

The complete labellings whose `undec` set is minimal, where no other complete labelling leaves strictly fewer arguments undecided. These are always preferred, and as close to stable as the framework allows. When a framework has stable extensions, the semi-stable extensions are exactly the stable ones. Unlike stable semantics, there is always at least one.

### Ideal (`IdealSemantics`)

The largest admissible set of arguments that are in *every* preferred extension. It is a single extension, and always complete. It contains the grounded extension but can be larger, because it accepts arguments that defend themselves, which grounded semantics never does.

### Eager (`EagerSemantics`)

The largest admissible set of arguments that are in every *semi-stable* extension (Caminada 2007). It is also a single complete extension. Because there can be fewer semi-stable extensions than preferred ones, their intersection can be larger, so the eager extension always contains the ideal extension and can be larger.

For both ideal and eager, `extensions()` gives the single extension. `labellings()` returns the underlying preferred or semi-stable labellings.

### CF2 (`CF2Semantics`)

CF2 (Baroni, Giacomin and Guida 2005) is not based on admissibility, so an accepted argument doesn't have to be defended. It splits the framework into strongly connected components, the groups of arguments that can reach each other along attacks, and works through them in order. It removes the arguments already attacked by an accepted argument, then picks from what is left of each component a maximal conflict-free set: as many arguments as can sit together without attacking each other.

The main difference shows up on odd cycles. For A → B → C → A, every admissibility-based semantics accepts nothing, but CF2 has three extensions: {A}, {B} and {C}.

CF2 extensions are always conflict-free and contain the grounded extension, and every stable extension is a CF2 extension. Because a CF2 extension needn't be admissible, the labellings `CF2Semantics.labellings()` returns may not be legal: they label the extension `in`, what it attacks `out`, and the rest `undec`.

### How they relate

- stable ⊆ semi-stable ⊆ preferred ⊆ complete, as sets of extensions.
- grounded ⊆ ideal ⊆ eager, as extensions. Ideal is contained in every preferred extension, and eager in every semi-stable one.
- Grounded, ideal and eager always give exactly one extension. Complete, preferred, semi-stable and CF2 always give at least one. Stable can give none.

## Two frameworks that tell the semantics apart

No single framework with four or fewer arguments gives eight different answers, one for each semantics. The two frameworks below, with four arguments each, are enough between them: for every pair of semantics, at least one of the two gives different extensions under each. This is the smallest such set: checking every framework with up to four arguments finds no single one that does it. If only three arguments are allowed, three frameworks are needed.

### Example 1

A and C attack each other, B attacks itself, and A and B both attack D.

```mermaid
graph LR
  A --> C
  C --> A
  B --> B
  A --> D
  B --> D
```

```js
new ArgumentFramework({ A: ['C'], B: ['B'], C: ['A'], D: ['A', 'B'] });
```

| Semantics | Extensions | Labellings (in / out / undec) |
|---|---|---|
| Grounded | {} | {} / {} / {A, B, C, D} |
| Complete | {}, {A}, {C} | {} / {} / {A, B, C, D}<br>{A} / {C, D} / {B}<br>{C} / {A} / {B, D} |
| Preferred | {A}, {C} | {A} / {C, D} / {B}<br>{C} / {A} / {B, D} |
| Stable | none | |
| Semi-stable | {A} | {A} / {C, D} / {B} |
| Ideal | {} | {} / {} / {A, B, C, D} |
| Eager | {A} | {A} / {C, D} / {B} |
| CF2 | {A}, {C, D} | {A} / {C, D} / {B}<br>{C, D} / {A} / {B} (not a legal labelling) |

What it shows:

- **Grounded vs complete vs preferred.** No argument is unattacked, so grounded accepts nothing. A and C can each defend themselves against the other, which gives the two other complete extensions, {A} and {C}. These are also the preferred extensions.
- **Stable has no extension.** B attacks itself, so it can never be `in` or `out`; it is always `undec`, and stable semantics allows no `undec`.
- **Preferred vs semi-stable.** Accepting A rejects C and D, leaving only B undecided. Accepting C rejects A but leaves D undecided too, because D's other attacker, B, is undecided. {A} leaves strictly less undecided, so it is the only semi-stable extension.
- **Ideal vs eager.** The two preferred extensions have nothing in common, so the ideal extension is empty. There is only one semi-stable extension, so the eager extension is {A}.
- **CF2 vs the rest.** B is a component on its own, and a self-attacking argument is never chosen. When C is chosen from the A–C component, neither of D's attackers has been accepted, so D is accepted too. D is not defended against B, which is why no admissibility-based semantics accepts it.

This framework separates 26 of the 28 pairs of semantics. It gives the same answer for grounded and ideal ({}), and for semi-stable and eager ({A}).

### Example 2

A attacks itself, A and D attack each other, and B and C attack each other.

```mermaid
graph LR
  A --> A
  A --> D
  D --> A
  B --> C
  C --> B
```

```js
new ArgumentFramework({ A: ['A', 'D'], B: ['C'], C: ['B'], D: ['A'] });
```

| Semantics | Extensions | Labellings (in / out / undec) |
|---|---|---|
| Grounded | {} | {} / {} / {A, B, C, D} |
| Complete | {}, {B}, {C}, {D}, {B, D}, {C, D} | {} / {} / {A, B, C, D}<br>{B} / {C} / {A, D}<br>{C} / {B} / {A, D}<br>{D} / {A} / {B, C}<br>{B, D} / {A, C} / {}<br>{C, D} / {A, B} / {} |
| Preferred | {B, D}, {C, D} | {B, D} / {A, C} / {}<br>{C, D} / {A, B} / {} |
| Stable | {B, D}, {C, D} | as preferred |
| Semi-stable | {B, D}, {C, D} | as preferred |
| Ideal | {D} | {D} / {A} / {B, C} |
| Eager | {D} | {D} / {A} / {B, C} |
| CF2 | {B, D}, {C, D} | as preferred |

What it shows:

- **Grounded vs ideal.** D's only attacker is A, and D attacks A back, so D defends itself. D is in both preferred extensions, so ideal semantics accepts it. Grounded semantics never accepts an argument that relies on defending itself, so its extension stays empty.
- **Semi-stable vs eager.** Here the preferred extensions are stable, so they are also the semi-stable ones. Eager takes only what both share, {D}, while semi-stable keeps both.
- **Complete.** Every combination of "D or not" with "B, C or neither" is complete, giving six complete extensions.

Example 2 separates the two pairs Example 1 couldn't, and 21 of the 28 pairs in all.

### Which example separates each pair

Each cell lists the examples that give the two semantics different extensions.

| | Complete | Preferred | Stable | Semi-stable | Ideal | Eager | CF2 |
|---|---|---|---|---|---|---|---|
| **Grounded** | 1, 2 | 1, 2 | 1, 2 | 1, 2 | 2 | 1, 2 | 1, 2 |
| **Complete** | | 1, 2 | 1, 2 | 1, 2 | 1, 2 | 1, 2 | 1, 2 |
| **Preferred** | | | 1 | 1 | 1, 2 | 1, 2 | 1 |
| **Stable** | | | | 1 | 1, 2 | 1, 2 | 1 |
| **Semi-stable** | | | | | 1, 2 | 2 | 1 |
| **Ideal** | | | | | | 1 | 1, 2 |
| **Eager** | | | | | | | 1, 2 |

### Smaller examples for single differences

Many pairs differ on much smaller frameworks:

- **A single argument that attacks itself.** Stable has no extension, and every other semantics gives the empty extension.
- **Two arguments that attack each other.** Grounded, ideal and eager accept nothing. Preferred, stable, semi-stable and CF2 give {A} and {B}. Complete gives all three.
- **A attacks itself and attacks B.** Only CF2 accepts B; the admissibility-based semantics can't, because nothing defends B from A.

Telling preferred from semi-stable, and ideal from eager, takes at least three arguments and four attacks. For example, in `{ A: ['C'], B: ['A', 'B'], C: ['A'] }` (A and C attack each other, A attacks B, and B attacks itself), the preferred extensions are {A} and {C} but only {A} is semi-stable, and the ideal extension is empty but the eager extension is {A}.

## References

- Caminada, M. (2008). *A Gentle Introduction to Argumentation Semantics.* (in this folder)
- Caminada, M. (2007). Comparing two unique extension semantics for formal argumentation: ideal and eager. *Proceedings of BNAIC 2007.*
- Dung, P. M., Mancarella, P. and Toni, F. (2007). Computing ideal sceptical argumentation. *Artificial Intelligence* 171.
- Baroni, P., Giacomin, M. and Guida, G. (2005). SCC-recursiveness: a general schema for argumentation semantics. *Artificial Intelligence* 168.
- Modgil, S. and Caminada, M. (2009). Proof theories and algorithms for abstract argumentation frameworks. In *Argumentation in Artificial Intelligence*, Springer.
