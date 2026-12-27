import { test } from 'node:test';
import assert from 'node:assert/strict';
import { javascript } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';
import { callAt, signatureParts } from './hints.js';

const call = (marked) => {
    const state = EditorState.create({ doc: marked.replace('|', ''), extensions: javascript() });
    const found = callAt(state, marked.indexOf('|'));
    return found && `${found.name} ${found.index}`;
};

test('argument index of the call around the cursor', () => {
    assert.equal(call('foo(|'), 'foo 0');
    assert.equal(call('foo(a, b|)'), 'foo 1');
    assert.equal(call('foo("a,(", [1, 2], {x: 1, y: |'), 'foo 2');
    assert.equal(call('foo(bar(1, 2), |)'), 'foo 1');
    assert.equal(call('foo(a, /* , */ |)'), 'foo 1');
    assert.equal(call('foo(a)|'), null);
    assert.equal(call('if (a, |'), null);
    assert.equal(call('function foo(a, |'), null);
    assert.equal(call('x(() => { go; |'), null);
});

test('signature parts', () => {
    assert.deepEqual(signatureParts('public function f(array $a = [1, 2], Closure $b): int', 'f').params, ['array $a = [1, 2]', 'Closure $b']);
    assert.deepEqual(signatureParts('const add = (cb: (x) => void, m: Map<a, b>) =>', 'add').params, ['cb: (x) => void', 'm: Map<a, b>']);
    assert.equal(signatureParts('class A', 'A'), null);
});
