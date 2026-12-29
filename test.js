import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ArgumentFramework, Labelling, GroundedLabeller, PreferredLabeller, IdealSemantics, StableSemantics, SemiStableSemantics } from './lib.js';

// a Labelling as plain arrays, for readable failure messages
const show = (labelling) => JSON.stringify({ in: [...labelling.in], out: [...labelling.out], undec: [...labelling.undec] });

// asserts that labellings contains a labelling equal to expected
const assertIncludesLabelling = (labellings, expected) =>
  assert.ok(labellings.some((labelling) => labelling.equals(expected)),
    `expected [${labellings.map(show)}] to include ${show(expected)}`);

describe('A Labelling', function() {
  describe('should provide expected legality check for ', function() {
    it('chain of three', function() {
      const basic = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
      // check that the label undec doesnt serve as a wildcard
      assert.equal(basic.isLegalLabelling(new Labelling([],[],['0','1','2'])), false);
      // check expected labelling
      assert.equal(basic.isLegalLabelling(new Labelling(['0','2'],['1'],[])), true);
    });

    it('symmetric defeat', function() {
      const symmetric = new ArgumentFramework({ '0' : ['1'], '1' : ['0'] });
      // catch labelling with missing arguments
      assert.equal(symmetric.isLegalLabelling(new Labelling(['0'],[],[])), false);
      // check expected labellings
      assert.equal(symmetric.isLegalLabelling(new Labelling(['0'],['1'],[])), true);
      assert.equal(symmetric.isLegalLabelling(new Labelling(['1'],['0'],[])), true);
      assert.equal(symmetric.isLegalLabelling(new Labelling([],[],['0','1'])), true);
    });

    it('labelling with an argument the framework does not know', function() {
      const af = new ArgumentFramework({ '0' : [] });
      assert.equal(af.isLegalLabelling(new Labelling(['0','1'],[],[])), false);
    });
  });

  it('should reject an argument with more than one label', function() {
    assert.throws(() => new Labelling(['0'],['0'],[]), { message: 'invalid labelling - dup found in in/out' });
    assert.throws(() => new Labelling(['0'],[],['0']), { message: 'invalid labelling - dup found in in/undec' });
    assert.throws(() => new Labelling([],['0'],['0']), { message: 'invalid labelling - dup found in out/undec' });
  });

  it('should compare labels regardless of order, without changing either labelling', function() {
    const a = new Labelling(['1','0'],['2'],[]);
    const b = new Labelling(['0','1'],['2'],[]);
    assert.ok(a.equals(b));
    assert.deepEqual([...a.in], ['1','0']);
    assert.ok(!a.equals(new Labelling(['0'],['1','2'],[])));
  });

  it('should copy its arguments, so a clone is independent', function() {
    const ins = ['0'];
    const labelling = new Labelling(ins,['1'],[]);
    ins.push('2');
    assert.deepEqual([...labelling.in], ['0']);
    const clone = labelling.clone().move('0','in','undec');
    assert.ok(labelling.in.has('0'));
    assert.ok(clone.undec.has('0'));
  });

  it('should only move arguments between known labels it holds', function() {
    const labelling = new Labelling(['0'],[],[]);
    assert.throws(() => labelling.move('0','in','maybe'), { message: 'unknown label - maybe' });
    assert.throws(() => labelling.move('0','out','undec'), { message: 'argument 0 does not have label out' });
  });
});

describe('An Argument Framework', function() {
  describe('with malformed constructor param', function() {
    it('should throw error if param isnt map of arrays', function() {
      assert.throws(() => new ArgumentFramework(['0']), { message: 'defeatermap[0] is not an array. defeatermap must contain arrays.' });
    });

    it('should throw error if map of arrays is incomplete', function() {
      assert.throws(() => new ArgumentFramework({'0':['1']}), { message: 'unknown defeater of 0 - 1' });
    });
  });

  describe('with malformed query params should throw errors', function() {
    it('for single arg params', function() {
      const af = new ArgumentFramework({'0':['1'],'1':[]});
      assert.throws(() => af.defeatedBy('2'), { message: 'unknown arg - 2' });
    });

    it('for arg set params', function() {
      const af = new ArgumentFramework({'0':['1'],'1':[]});
      assert.throws(() => af.isDefeated('1', ['2']), { message: 'unknown members of args - [2]' });
    });
  });

  it('should find the illegally labelled arguments of a labelling', function() {
    const af = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
    // 0 is defeated by 1, which is not out (1 is legal: its defeater 2 is out);
    // 2 has no defeater at all, so none that is in
    const labelling = new Labelling(['0','1'],['2'],[]);
    assert.deepEqual([...af.illegallyIn(labelling)], ['0']);
    assert.deepEqual([...af.illegallyOut(labelling)], ['2']);
    assert.throws(() => af.illegallyIn(new Labelling(['x'])), { message: 'unknown members of args - [x]' });
    assert.throws(() => af.illegallyOut(new Labelling([],['x'])), { message: 'unknown members of args - [x]' });
  });

  it('should accept Sets or arrays of arguments in queries', function() {
    const af = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
    assert.equal(af.isComplete(new Set(['0','2'])), true);
    assert.equal(af.isComplete(['0','2']), true);
    assert.deepEqual([...af.defeatedBy('1')], ['0']);
    assert.deepEqual([...af.defeatersOf('0')], ['1']);
  });

  describe('should give expected query results for a ', function() {
    it('single argument', function() {
      const trivial = new ArgumentFramework({ '0' : [] });
      assert.equal(trivial.isConflictFree([]), true);
      assert.equal(trivial.isConflictFree(['0']), true);
      assert.equal(trivial.isAcceptable('0', []), true);
      assert.equal(trivial.isAdmissible(['0']), true);
      assert.equal(trivial.isComplete(['0']), true);
      assert.equal(trivial.isStable(['0']), true);
    });

    it('self defeating argument', function() {
      const depressed = new ArgumentFramework({ '0' : ['0'] });
      assert.equal(depressed.isConflictFree(['0']), false);
      assert.equal(depressed.isAcceptable('0', ['0']), true);
      assert.equal(depressed.isAdmissible(['0']), false);
      assert.equal(depressed.isComplete(['0']), false);
      assert.equal(depressed.isStable(['0']), false);
    });

    it('symmetric defeat', function() {
      const symmetric = new ArgumentFramework({ '0' : ['1'], '1' : ['0'] });
      assert.equal(symmetric.isComplete(['0']), true);
      assert.equal(symmetric.isComplete(['1']), true);
    });

    it('chain of three', function() {
      const basic = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
      assert.equal(basic.isConflictFree(['0']), true);
      assert.equal(basic.isConflictFree(['0','1']), false);
      assert.equal(basic.isConflictFree(['0','2']), true);
      assert.equal(basic.isAcceptable('0', []), false);
      assert.equal(basic.isAcceptable('0', ['0']), false);
      assert.equal(basic.isAcceptable('0', ['0','2']), true);
      assert.equal(basic.isAdmissible(['0','2']), true);
      assert.equal(basic.isComplete(['0','2']), true);
      assert.equal(basic.isStable(['0','2']), true);
    });
  });
});

describe('Grounded labeller', function() {
  it('chain of three', function() {
    const basic = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
    const labeller = new GroundedLabeller(basic);
    const extensions = labeller.extensions();
    assert.equal(extensions.length, 1); // by definition for this labeller!
    const extension = extensions[0];
    assert.equal(extension.size, 2);
    assert.ok(extension.has('0'));
    assert.ok(extension.has('2'));
  });

  it('tree with cross defeat', function() {
    const af = new ArgumentFramework({ '0' : [], '1' : ['0'], '2' : ['1','3'], '3': ['1'] });
    const labeller = new GroundedLabeller(af);
    const extension = labeller.extensions()[0];
    assert.equal(extension.size, 2);
    assert.ok(extension.has('0'));
    assert.ok(extension.has('3'));
  });
});

describe('Preferred labeller', function() {
  it('self-attacked', function() {
    const basic = new ArgumentFramework({ '0' : ['0'] });
    const labeller = new PreferredLabeller(basic);
    const labellings = labeller.labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling([],[],['0']));
  });

  it('chain of three', function() {
    const basic = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : [] });
    const labeller = new PreferredLabeller(basic);
    const labellings = labeller.labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling(['0','2'],['1'],[]));
  });

  it('cycle of three', function() {
    const cycle = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : ['0'] });
    const labeller = new PreferredLabeller(cycle);
    const labellings = labeller.labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling([],[],['0','1','2']));
  });

  it('symmetric defeat', function() {
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'] });
    const labeller = new PreferredLabeller(af);
    const labellings = labeller.labellings();
    assert.equal(labellings.length, 2);
    assertIncludesLabelling(labellings, new Labelling(['A'],['B'],[]));
    assertIncludesLabelling(labellings, new Labelling(['B'],['A'],[]));
  });

  // regression test: a labelling found later strictly dominates an earlier
  // candidate, which must be pruned. Before 0cebddc (2017) the pruning
  // spliced the candidate list while iterating it, which threw on undefined.
  it('framework that requires pruning candidates', function() {
    const map = {
      'A': ['B'],
      'B': ['D'],
      'C': ['A','D'],
      'D': ['C'],
      'E': ['D'],
      'F': ['D']
    };
    const af = new ArgumentFramework(map);
    const labeller = new PreferredLabeller(af);
    const labellings = labeller.labellings();
    assert.equal(labellings.length, 2);
    assertIncludesLabelling(labellings, new Labelling(['B','C','E','F'], ['A','D'], []));
    assertIncludesLabelling(labellings, new Labelling(['A','D'], ['B','C','E','F'], []));
  });
});

describe('Stable Semantics', function() {
  // there are two preferred labellings {in:['A'],out:['B'],undec:['C','D','E']}
  // and {in:['B','D'],out:['A','C','E'],undec:[]} of which only one is stable
  it('connected odd and even rings example', function() {
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'], 'C' : ['B','E'], 'D' : ['C'], 'E': ['D'] });
    const reasoner = new StableSemantics(af);
    const extensions = reasoner.extensions();
    assert.equal(extensions.length, 1);
    assert.ok(extensions[0].has('B'));
    assert.ok(extensions[0].has('D'));
  });
});

describe('Semi-stable Semantics', function() {
  // the stable labelling {in:['B','D'],out:['A','C','E'],undec:[]} is the only semi-stable one
  it('matches stable semantics when there are stable labellings', function() {
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'], 'C' : ['B','E'], 'D' : ['C'], 'E': ['D'] });
    const labellings = new SemiStableSemantics(af).labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling(['B','D'],['A','C','E'],[]));
  });

  // the self-defeating F stops any labelling being stable. Of the two preferred
  // labellings, {in:['A'],...,undec:['C','D','E','F']} and {in:['B','D'],...,undec:['F']},
  // only the second has minimal undec
  it('picks the preferred labellings with minimal undec when none is stable', function() {
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'], 'C' : ['B','E'], 'D' : ['C'], 'E': ['D'], 'F': ['F'] });
    assert.equal(new StableSemantics(af).extensions().length, 0);
    assert.equal(new PreferredLabeller(af).labellings().length, 2);
    const labellings = new SemiStableSemantics(af).labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling(['B','D'],['A','C','E'],['F']));
  });

  it('keeps every labelling when their undecs are incomparable', function() {
    // A and B defeat each other, and each defeats a different self-defeating argument
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'], 'C' : ['A','C'], 'D' : ['B','D'] });
    const extensions = new SemiStableSemantics(af).extensions();
    assert.equal(extensions.length, 2);
  });

  it('gives an all-undec labelling for an odd cycle', function() {
    const cycle = new ArgumentFramework({ '0' : ['1'], '1' : ['2'], '2' : ['0'] });
    const labellings = new SemiStableSemantics(cycle).labellings();
    assert.equal(labellings.length, 1);
    assertIncludesLabelling(labellings, new Labelling([],[],['0','1','2']));
  });

  // compares with the definition directly: the complete extensions E whose range
  // (E and the arguments E defeats) is maximal, on every framework with up to 3 arguments
  it('agrees with the definition on all small frameworks', function() {
    const key = (args) => [...args].sort().join(',');
    for (let n = 0; n <= 3; n++) {
      const ids = [...Array(n).keys()].map(String);
      const pairs = ids.flatMap((a) => ids.map((b) => [a, b]));
      for (let mask = 0; mask < 2 ** pairs.length; mask++) {
        const map = Object.fromEntries(ids.map((a) => [a, []]));
        pairs.forEach(([a, b], i) => { if (mask & (1 << i)) { map[a].push(b); } });
        const af = new ArgumentFramework(map);
        const subsets = ids.reduce((subs, a) => [...subs, ...subs.map((sub) => [...sub, a])], [[]]);
        const complete = subsets.filter((sub) => af.isComplete(sub)).map((sub) => new Set(sub));
        const range = (ext) => new Set([...ext, ...ids.filter((a) => af.isDefeated(a, ext))]);
        const expected = complete.filter((ext) =>
          !complete.some((other) => range(ext).isSubsetOf(range(other)) && range(other).size > range(ext).size));
        const actual = new SemiStableSemantics(af).extensions();
        assert.deepEqual(actual.map(key).sort(), expected.map(key).sort(), JSON.stringify(map));
      }
    }
  });
});

describe('Ideal Semantics', function() {
  // an example where the ideal extension is smaller than the sceptically preferred set.
  // There are two preferred extensions in this framework, ['A','D'] and ['B','D'] but ['D']
  // ['D'] on it's own is not admissible, so the the ideal extension is empty
  it('floating acceptance', function() {
    const af = new ArgumentFramework({ 'A' : ['B'], 'B' : ['A'], 'C' : ['A','B'], 'D' : ['C'] });
    const reasoner = new IdealSemantics(af);
    const extensions = reasoner.extensions();
    assert.equal(extensions.length, 1);
    assert.equal(extensions[0].size, 0);
  });

  // the grounded extension of this example is empty but the ideal extension
  // includes 'B'
  it('symmetric defeat plus one self-defeat', function() {
    const af = new ArgumentFramework({ 'A' : ['B','A'], 'B' : ['A'] });
    const reasoner = new IdealSemantics(af);
    const extensions = reasoner.extensions();
    assert.equal(extensions.length, 1);
    assert.equal(extensions[0].size, 1);
    assert.deepEqual([...extensions[0]], ['B']);
  });
});
