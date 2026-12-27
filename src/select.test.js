import { test } from 'node:test';
import assert from 'node:assert/strict';
import { javascript } from '@codemirror/lang-javascript';
import { StreamLanguage } from '@codemirror/language';
import { kotlin } from '@codemirror/legacy-modes/mode/clike';
import { EditorSelection, EditorState } from '@codemirror/state';
import { expandRange } from './select.js';

const steps = (doc, at, language, id = '') => {
    const state = EditorState.create({ doc, extensions: language });
    const out = [];
    for (let range = EditorSelection.cursor(doc.indexOf(at) + 1); (range = expandRange(state, range, id));) out.push(state.sliceDoc(range.from, range.to));
    return out;
};

test('Ctrl+W: word, string contents, string, arguments, call, statement, block, file', () => {
    const doc = 'function run() {\n    const x = foo(a, "hello world", b);\n}\n';
    assert.deepEqual(steps(doc, 'hello', javascript()), [
        'hello', 'hello world', '"hello world"', 'a, "hello world", b', '(a, "hello world", b)', 'foo(a, "hello world", b)',
        'const x = foo(a, "hello world", b);', '    const x = foo(a, "hello world", b);',
        '\n    const x = foo(a, "hello world", b);\n', '{\n    const x = foo(a, "hello world", b);\n}', 'function run() {\n    const x = foo(a, "hello world", b);\n}', doc,
    ]);
});

test('Ctrl+W: brackets in a stream language, ignoring ones inside strings', () => {
    const out = steps('fun a() {\n    f(x, ")")\n}', 'x,', StreamLanguage.define(kotlin));
    assert.deepEqual(out.slice(0, 3), ['x', 'x, ")"', '(x, ")")']);
});

test('Ctrl+W: indentation blocks', () => {
    const out = steps('def a():\n    x = 1\n    y = 2\n', 'x =', [], 'python');
    assert.ok(out.includes('    x = 1\n    y = 2') && out.includes('def a():\n    x = 1\n    y = 2'), JSON.stringify(out));
});
