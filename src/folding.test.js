import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { StreamLanguage, ensureSyntaxTree } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { bracketDepths } from './rainbow.js';
import { foldRange } from './fold.js';
import { bookmarks, bookmarkList } from './bookmarks.js';

const make = (doc, extensions = []) => {
    const state = EditorState.create({ doc, extensions });
    ensureSyntaxTree(state, doc.length, 1000);
    return state;
};
const depths = (doc, language) => {
    const state = make(doc, language);
    return bracketDepths(state, [{ from: 0, to: doc.length }]).map(({ pos, depth }) => `${doc[pos]}${depth}`).join(' ');
};

test('rainbow depth skips strings and comments, but not template expressions', () => {
    assert.equal(depths('f([{}], ")(") // (', javascript()), '(0 [1 {2 }2 ]1 )0');
    assert.equal(depths('`( ${a[0]} )`', javascript()), '{0 [1 ]1 }0');
    assert.equal(depths('echo "(" # [\nf() { :; }', StreamLanguage.define(shell)), '(0 )0 {0 }0');
    assert.equal(depths(') (]', []), '(0');
});

test('stream languages fold brackets and indentation', () => {
    const doc = 'run() {\n    echo "}"\n}\nif true; then\n    ls\nfi';
    const state = make(doc, StreamLanguage.define(shell));
    assert.deepEqual(foldRange(state, 0), { from: 7, to: doc.indexOf('\n}') + 1 });
    const start = state.doc.line(4);
    assert.deepEqual(foldRange(state, start.from), { from: start.to, to: state.doc.line(5).to });
    assert.equal(foldRange(state, state.doc.line(5).from), null);
    const rb = make('def a\n  1\n\n  2\nend\n', StreamLanguage.define(ruby));
    assert.deepEqual(foldRange(rb, 0), { from: 5, to: rb.doc.line(4).to });
});

test('doc comments and import blocks fold; lezer blocks are left to the language', () => {
    const doc = '/**\n * a\n */\nimport a from "a";\nimport {\n    b,\n} from "b";\n\nif (x) {\n    y();\n}';
    const state = make(doc, javascript());
    assert.deepEqual(foldRange(state, 0), { from: 3, to: doc.indexOf('*/') });
    assert.deepEqual(foldRange(state, state.doc.line(4).from), { from: state.doc.line(4).from + 6, to: state.doc.line(7).to });
    assert.equal(foldRange(state, state.doc.line(5).from), null);
    assert.equal(foldRange(state, state.doc.line(9).from), null);
});

test('bookmarks follow edits and go with their line', () => {
    let state = make('one\ntwo\nthree', bookmarks({ initial: [{ line: 2 }, { line: 3, mnemonic: '1' }] }));
    const lines = () => bookmarkList(state).map((mark) => `${mark.line}${mark.mnemonic && `/${mark.mnemonic}`} ${mark.text}`);
    const edit = (changes) => { state = state.update({ changes }).state; };
    edit({ from: 0, insert: 'zero\n' });
    assert.deepEqual(lines(), ['3 two', '4/1 three']);
    edit({ from: state.doc.line(3).from, insert: '// ' });
    edit({ from: state.doc.line(3).from, insert: '\n' });
    assert.deepEqual(lines(), ['4 // two', '5/1 three']);
    edit({ from: state.doc.line(4).from, to: state.doc.line(5).from });
    assert.deepEqual(lines(), ['4/1 three']);
    edit({ from: 0, to: state.doc.length, insert: state.doc.toString() });
    assert.deepEqual(lines(), ['4/1 three']);
});
