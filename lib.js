/*
 * The MIT License (MIT)
 *
 * Copyright (c) 2014 Matthew South
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of
 * this software and associated documentation files (the "Software"), to deal in
 * the Software without restriction, including without limitation the rights to
 * use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
 * the Software, and to permit persons to whom the Software is furnished to do so,
 * subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 * FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
 * IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

// Abstract argumentation involves manipulating sets of arguments. Arguments
// are identified by strings and sets of arguments are Sets, using the native
// Set methods (union, intersection, difference, isSubsetOf, isDisjointFrom).
// Methods that take a set of arguments accept any iterable, e.g. an array.

// returns true if Sets A and B have the same members
const isSameSet = (A, B) => A.size === B.size && A.isSubsetOf(B);

// returns true if every member of Set A is in Set B and B has more members
const isStrictSubset = (A, B) => A.size < B.size && A.isSubsetOf(B);

// returns the largest admissible subset of args, which must be conflict free, in
// framework af. Repeatedly dropping the members of args that args no longer defends
// reaches it: an admissible subset of args is defended by itself, so it is never
// dropped, and what remains at the end defends all its members.
const largestAdmissibleSubset = (af, args) => {
  let current = new Set(args);
  for (;;) {
    const defended = new Set([...current].filter((arg) => af.isAcceptable(arg, current, false)));
    if (defended.size === current.size) { return current; }
    current = defended;
  }
};

// returns the intersection of the in sets of labellings, all within the framework af
const sceptical = (af, labellings) =>
  labellings.reduce((args, labelling) => args.intersection(labelling.in), af.argids);

const LABELS = ['in', 'out', 'undec'];

// An ArgumentFramework wraps a map of defeats* (called the defeatermap) that
// defines a network of arguments and provides functions for interrogating that
// network. Errors are thrown for inconsistent/malformed networks and queries.
// * The term "defeats" is widely used in the supporting literature, but it may
// not be the best word to use, as it suggests a resolved struggle.  Alternative
// terms that could be used here include "attack" and "conflict with".
export class ArgumentFramework {
  // defeatermap: object whose keys are arguments and whose values are arrays of
  // the arguments that defeat them
  constructor(defeatermap = {}) {
    this.argids = new Set(Object.keys(defeatermap));
    this.defeatermap = new Map(); // argument -> Set of its defeaters
    this.defeatsmap = new Map(); // argument -> Set of the arguments it defeats
    for (const arg of this.argids) {
      this.defeatsmap.set(arg, new Set());
    }
    for (const [arg, defeaters] of Object.entries(defeatermap)) {
      if (!Array.isArray(defeaters)) {
        throw new Error(`defeatermap[${arg}] is not an array. defeatermap must contain arrays.`);
      }
      for (const defeater of defeaters) {
        if (!this.argids.has(defeater)) {
          throw new Error(`unknown defeater of ${arg} - ${defeater}`);
        }
        this.defeatsmap.get(defeater).add(arg);
      }
      this.defeatermap.set(arg, new Set(defeaters));
    }
  }

  // returns the Set of arguments that defeat arg
  // arg: member of argids
  // checkParams: optionally check that arg is known
  defeatersOf(arg, checkParams = true) {
    if (checkParams) { this._checkArg(arg); }
    return this.defeatermap.get(arg);
  }

  // returns the Set of arguments defeated by arg
  // arg: member of argids
  // checkParams: optionally check that arg is known
  defeatedBy(arg, checkParams = true) {
    if (checkParams) { this._checkArg(arg); }
    return this.defeatsmap.get(arg);
  }

  // returns true if arg is defeated by a member of args
  // arg: member of argids
  // args: subset of argids
  // checkParams: optionally check that arg and each member of args are known
  isDefeated(arg, args, checkParams = true) {
    if (checkParams) { this._checkArg(arg); }
    const set = this._argSet(args, checkParams);
    return !this.defeatermap.get(arg).isDisjointFrom(set);
  }

  // returns true if no member of args defeats another member of args
  // args: subset of argids
  // checkParams: optionally check that each member of args is known
  isConflictFree(args, checkParams = true) {
    const set = this._argSet(args, checkParams);
    return [...set].every((arg) => !this.isDefeated(arg, set, false));
  }

  // returns true if arg is acceptable wrt args, i.e. all defeaters of arg are defeated by args
  // arg: member of argids
  // args: subset of argids
  // checkParams: optionally check that arg and each member of args are known
  isAcceptable(arg, args, checkParams = true) {
    if (checkParams) { this._checkArg(arg); }
    const set = this._argSet(args, checkParams);
    return [...this.defeatermap.get(arg)].every((defeater) => this.isDefeated(defeater, set, false));
  }

  // returns true if args is conflict free and each member is acceptable wrt args
  // args: subset of argids
  // checkParams: optionally check that each member of args is known
  isAdmissible(args, checkParams = true) {
    const set = this._argSet(args, checkParams);
    return this.isConflictFree(set, false) && [...set].every((arg) => this.isAcceptable(arg, set, false));
  }

  // returns true if args is admissible and every argument acceptable wrt args is in args
  // args: subset of argids
  // checkParams: optionally check that each member of args is known
  isComplete(args, checkParams = true) {
    const set = this._argSet(args, checkParams);
    const others = [...this.argids.difference(set)];
    return this.isAdmissible(set, false) && !others.some((other) => this.isAcceptable(other, set, false));
  }

  // returns true if args is conflict free and every argument not in args is defeated by a member of args
  // args: subset of argids
  // checkParams: optionally check that each member of args is known
  isStable(args, checkParams = true) {
    const set = this._argSet(args, checkParams);
    const others = [...this.argids.difference(set)];
    return this.isConflictFree(set, false) && others.every((other) => this.isDefeated(other, set, false));
  }

  // returns true if exactly the arguments of this framework are labelled and
  // the labelling obeys the rules:
  // 1. all defeaters of an "in" argument are labelled "out"
  // 2. at least one defeater of an "out" argument is labelled "in"
  // 3. at least one defeater of an "undec" argument is also labelled "undec"
  //    and no defeaters of an "undec" argument are labelled "in"
  isLegalLabelling(labelling) {
    if (!isSameSet(labelling.labelled(), this.argids)) { return false; }
    const defeaters = (arg) => this.defeatermap.get(arg);
    return this.illegallyIn(labelling, false).size === 0 &&
      this.illegallyOut(labelling, false).size === 0 &&
      [...labelling.undec].every((arg) =>
        defeaters(arg).isDisjointFrom(labelling.in) && !defeaters(arg).isDisjointFrom(labelling.undec));
  }

  // returns the Set of arguments labelled "in" that break rule 1 above,
  // i.e. that have a defeater not labelled "out"
  // checkParams: optionally check that every labelled argument is known
  illegallyIn(labelling, checkParams = true) {
    this._argSet(labelling.labelled(), checkParams);
    return new Set([...labelling.in].filter((arg) => !this.defeatermap.get(arg).isSubsetOf(labelling.out)));
  }

  // returns the Set of arguments labelled "out" that break rule 2 above,
  // i.e. that have no defeater labelled "in"
  // checkParams: optionally check that every labelled argument is known
  illegallyOut(labelling, checkParams = true) {
    this._argSet(labelling.labelled(), checkParams);
    return new Set([...labelling.out].filter((arg) => this.defeatermap.get(arg).isDisjointFrom(labelling.in)));
  }

  // check that arg is known in the framework
  _checkArg(arg) {
    if (!this.argids.has(arg)) {
      throw new Error(`unknown arg - ${arg}`);
    }
  }

  // returns args as a Set, optionally checking that all its members are known in the framework
  _argSet(args, check) {
    const set = args instanceof Set ? args : new Set(args);
    if (check) {
      const unknown = set.difference(this.argids);
      if (unknown.size > 0) {
        throw new Error(`unknown members of args - [${[...unknown]}]`);
      }
    }
    return set;
  }
}

// A Labelling consists of three disjoint Sets of arguments, "in", "out" and "undec".
// It is a plain value, not tied to any ArgumentFramework: the framework's
// isLegalLabelling, illegallyIn and illegallyOut methods check it against one.
export class Labelling {
  // ins, outs, undecs: iterables of arguments, copied into the labelling
  constructor(ins = [], outs = [], undecs = []) {
    this.in = new Set(ins);
    this.out = new Set(outs);
    this.undec = new Set(undecs);
    for (const [a, b] of [['in', 'out'], ['in', 'undec'], ['out', 'undec']]) {
      if (!this[a].isDisjointFrom(this[b])) {
        throw new Error(`invalid labelling - dup found in ${a}/${b}`);
      }
    }
  }

  // returns true if labelling has the same labels as this
  equals(labelling) {
    return LABELS.every((label) => isSameSet(this[label], labelling[label]));
  }

  // returns the Set of all labelled arguments
  labelled() {
    return this.in.union(this.out).union(this.undec);
  }

  // returns the Set of members of args that are not labelled
  unlabelled(args) {
    return new Set(args).difference(this.labelled());
  }

  // returns copy of this labelling
  clone() {
    return new Labelling(this.in, this.out, this.undec);
  }

  // move arg from one label to another
  // returns this labelling, updated
  move(arg, from, to) {
    for (const label of [from, to]) {
      if (!LABELS.includes(label)) {
        throw new Error(`unknown label - ${label}`);
      }
    }
    if (!this[from].has(arg)) {
      throw new Error(`argument ${arg} does not have label ${from}`);
    }
    this[from].delete(arg);
    this[to].add(arg);
    return this;
  }
}

// abstract class to be extended by particular labellers / semantics
class Labeller {
  constructor(af) {
    this.af = af;
  }

  // returns an array of labellings associated with labeller semantics
  labellings() {
    throw new Error(`${this.constructor.name} does not implement labellings()`);
  }

  // returns an array of extensions (Sets of arguments) associated with labeller semantics
  extensions() {
    return this.labellings().map((labelling) => labelling.in);
  }
}

// a particularly sceptical semantics that returns a single labelling
export class GroundedLabeller extends Labeller {
  // see pages 16/17 of Caminada's Gentle Introduction and
  // and section 4.1 of Modgil and Caminada
  // start with an all undec labelling and repeatedly push the arguments
  // that you can to in/out until nothing changes
  labellings() {
    const { af } = this;
    const labelling = new Labelling();
    let changed = true;
    while (changed) {
      changed = false;
      // extendin: label arg 'in' if all its defeaters are labelled 'out' (or it has no defeaters)
      for (const arg of labelling.unlabelled(af.argids)) {
        if (af.defeatersOf(arg, false).isSubsetOf(labelling.out)) {
          labelling.in.add(arg);
          changed = true;
        }
      }
      // extendout: label arg 'out' if one of its defeaters is labelled 'in'
      for (const arg of labelling.unlabelled(af.argids)) {
        if (af.isDefeated(arg, labelling.in, false)) {
          labelling.out.add(arg);
          changed = true;
        }
      }
    }
    labelling.undec = labelling.unlabelled(af.argids);
    return [labelling];
  }
}

// Every complete labelling: a labelling where an argument is in iff all its
// defeaters are out, and out iff one of its defeaters is in (Caminada 2008).
// Every complete extension contains the grounded extension and avoids what it
// defeats, so this starts from the grounded labelling and searches the
// conflict-free subsets of the remaining undec arguments for complete ones.
// The first labelling returned is the grounded one.
export class CompleteSemantics extends Labeller {
  labellings() {
    const { af } = this;
    const [grounded] = new GroundedLabeller(af).labellings();
    const candidates = [...grounded.undec].filter((arg) => !af.isDefeated(arg, new Set([arg]), false));
    const result = [];
    const choose = (i, extension) => {
      if (i === candidates.length) {
        if (af.isComplete(extension, false)) {
          const out = new Set([...af.argids].filter((arg) => af.isDefeated(arg, extension, false)));
          result.push(new Labelling(extension, out, af.argids.difference(extension).difference(out)));
        }
        return;
      }
      const arg = candidates[i];
      choose(i + 1, extension);
      if (!af.isDefeated(arg, extension, false) && af.defeatedBy(arg, false).isDisjointFrom(extension)) {
        choose(i + 1, new Set(extension).add(arg));
      }
    };
    choose(0, new Set(grounded.in));
    return result;
  }
}

// A credulous semantics that can return multiple labellings
export class PreferredLabeller extends Labeller {
  // see section 5.1 of Modgil and Caminada 2009
  labellings() {
    const { af } = this;
    let candidates = [];

    // splits the illegally 'in' arguments into the super-illegal ones, which
    // are defeated by a legally 'in' or an 'undec' argument, and the rest
    const checkIn = (labelling) => {
      const illegals = af.illegallyIn(labelling, false);
      const legals = labelling.in.difference(illegals);
      const superIllegal = [];
      const illegal = [];
      for (const arg of illegals) {
        const defeaters = af.defeatersOf(arg, false);
        if (!defeaters.isDisjointFrom(legals) || !defeaters.isDisjointFrom(labelling.undec)) {
          superIllegal.push(arg);
        } else {
          illegal.push(arg);
        }
      }
      return { superIllegal, illegal };
    };

    // returns a copy of labelling with arg moved from in to out, and any
    // arguments made illegally 'out' by that move moved to undec
    const transitionLabelling = (labelling, arg) => {
      const next = labelling.clone().move(arg, 'in', 'out');
      const illegallyOut = af.illegallyOut(next, false);
      for (const defeated of af.defeatedBy(arg, false)) {
        if (illegallyOut.has(defeated)) {
          next.move(defeated, 'out', 'undec');
        }
      }
      if (illegallyOut.has(arg) && next.out.has(arg)) {
        next.move(arg, 'out', 'undec');
      }
      return next;
    };

    const findLabellings = (labelling) => {
      // stop if labelling is worse than an existing candidate
      if (candidates.some((existing) => isStrictSubset(labelling.in, existing.in))) { return; }
      const { superIllegal, illegal } = checkIn(labelling);
      if (superIllegal.length > 0) {
        findLabellings(transitionLabelling(labelling, superIllegal[0]));
      } else if (illegal.length > 0) {
        illegal.forEach((arg) => findLabellings(transitionLabelling(labelling, arg)));
      } else {
        // labelling is legal: drop the candidates it beats, and add it if it is new
        candidates = candidates.filter((existing) => !isStrictSubset(existing.in, labelling.in));
        if (!candidates.some((existing) => existing.equals(labelling))) {
          candidates.push(labelling);
        }
      }
    };

    findLabellings(new Labelling(af.argids));
    return candidates;
  }
}

// Stable extensions are preferred extensions that defeat all other arguments in a framework
export class StableSemantics extends PreferredLabeller {
  // Filter the labellings based on those that have empty undec
  extensions() {
    return this.labellings()
      .filter((labelling) => labelling.undec.size === 0)
      .map((labelling) => labelling.in);
  }
}

// Semi-stable labellings are the complete labellings with minimal undec (Caminada 2006).
// They are the same as the stable labellings whenever a framework has any, but
// unlike stable semantics they always give at least one labelling.
export class SemiStableSemantics extends PreferredLabeller {
  // Every semi-stable labelling is preferred, and a preferred labelling whose undec
  // is minimal among the preferred labellings is minimal among all the complete
  // ones (a complete labelling with smaller undec would imply a semi-stable, so
  // preferred, labelling with smaller undec). So filter the preferred labellings.
  labellings() {
    const preferred = super.labellings();
    return preferred.filter((labelling) =>
      !preferred.some((other) => isStrictSubset(other.undec, labelling.undec)));
  }
}

// Ideal semantics yields a single extension that can be less sceptical than grounded
export class IdealSemantics extends PreferredLabeller {
  // Return the largest admissible subset of the intersection of all the preferred
  // extensions (which is conflict free, as there is always a preferred extension)
  extensions() {
    return [largestAdmissibleSubset(this.af, sceptical(this.af, this.labellings()))];
  }
}

// Eager semantics yields a single extension that can be less sceptical than ideal
// (Caminada 2007)
export class EagerSemantics extends SemiStableSemantics {
  // Return the largest admissible subset of the intersection of all the semi-stable
  // extensions (which is conflict free, as there is always a semi-stable extension)
  extensions() {
    return [largestAdmissibleSubset(this.af, sceptical(this.af, this.labellings()))];
  }
}

// CF2 semantics (Baroni, Giacomin and Guida 2005) treats odd and even cycles alike,
// unlike the admissibility based semantics. It works through the strongly connected
// components (SCCs) of the framework in order: in each, it drops the arguments
// defeated by those already chosen and recurses on what is left. A framework that
// is a single SCC gets its maximal conflict free sets. CF2 extensions are maximal
// conflict free sets of the whole framework, but need not be admissible.
export class CF2Semantics extends Labeller {
  // returns an array of extensions (Sets of arguments)
  extensions() {
    const { af } = this;

    // returns the SCCs of the framework restricted to args, as an array of Sets in
    // an order where no SCC is defeated by a later one (Tarjan's algorithm, which
    // finds them in the reverse order)
    const components = (args) => {
      const index = new Map();
      const lowlink = new Map();
      const stack = [];
      const found = [];
      const visit = (arg) => {
        index.set(arg, index.size);
        lowlink.set(arg, index.get(arg));
        stack.push(arg);
        for (const defeated of af.defeatedBy(arg, false)) {
          if (!args.has(defeated)) { continue; }
          if (!index.has(defeated)) {
            visit(defeated);
            lowlink.set(arg, Math.min(lowlink.get(arg), lowlink.get(defeated)));
          } else if (stack.includes(defeated)) {
            lowlink.set(arg, Math.min(lowlink.get(arg), index.get(defeated)));
          }
        }
        if (lowlink.get(arg) === index.get(arg)) {
          const component = new Set();
          let member;
          do {
            member = stack.pop();
            component.add(member);
          } while (member !== arg);
          found.push(component);
        }
      };
      for (const arg of args) {
        if (!index.has(arg)) { visit(arg); }
      }
      return found.reverse();
    };

    // returns the maximal conflict free sets of the framework restricted to args
    // (Bron-Kerbosch, finding maximal sets of arguments with no conflict between them)
    const naive = (args) => {
      const conflict = (a, b) => af.defeatersOf(a, false).has(b) || af.defeatersOf(b, false).has(a);
      const result = [];
      const extend = (chosen, candidates, excluded) => {
        if (candidates.length === 0 && excluded.length === 0) {
          result.push(new Set(chosen));
          return;
        }
        for (const arg of [...candidates]) {
          extend([...chosen, arg],
            candidates.filter((other) => other !== arg && !conflict(arg, other)),
            excluded.filter((other) => !conflict(arg, other)));
          candidates = candidates.filter((other) => other !== arg);
          excluded = [...excluded, arg];
        }
      };
      extend([], [...args].filter((arg) => !conflict(arg, arg)), []);
      return result;
    };

    // returns the CF2 extensions of the framework restricted to args
    const cf2 = (args) => {
      const sccs = components(args);
      if (sccs.length <= 1) { return naive(args); }
      const result = [];
      // extension: the arguments chosen from the SCCs before sccs[i]
      const choose = (i, extension) => {
        if (i === sccs.length) {
          result.push(extension);
          return;
        }
        const undefeated = new Set([...sccs[i]].filter((arg) => af.defeatersOf(arg, false).isDisjointFrom(extension)));
        for (const part of cf2(undefeated)) {
          choose(i + 1, extension.union(part));
        }
      };
      choose(0, new Set());
      return result;
    };

    return cf2(af.argids);
  }

  // returns a labelling for each extension: the extension in, the arguments it
  // defeats out and the rest undec. These need not be legal labellings, as CF2
  // extensions need not be admissible.
  labellings() {
    return this.extensions().map((extension) => {
      const out = new Set([...this.af.argids].filter((arg) => this.af.isDefeated(arg, extension, false)));
      return new Labelling(extension, out, this.af.argids.difference(extension).difference(out));
    });
  }
}
