import { test } from 'node:test';
import assert from 'node:assert/strict';
import { javascript } from '@codemirror/lang-javascript';
import { StreamLanguage } from '@codemirror/language';
import { kotlin } from '@codemirror/legacy-modes/mode/clike';
import { EditorState } from '@codemirror/state';
import { comments, docTokens } from './docblock.js';

const read = (text) => docTokens(text).map(({ from, to, kind }) => `${kind} ${text.slice(from, to)}`);

test('doc tokens: PHPDoc tags, types and variables', () => {
    assert.deepEqual(read('/**\n * @param int|string $id the id\n * @param array<int, Foo> $map\n * @return array{key: int}|null\n * @var \\App\\Models\\User[] $users\n * @template T of ?Foo\n * @phpstan-type Row array{id: int}\n * @deprecated use {@link Other::run()} instead\n */'), [
        'tag @param', 'type int|string', 'variable $id', 'tag @param', 'type array<int, Foo>', 'variable $map', 'tag @return', 'type array{key: int}|null',
        'tag @var', 'type \\App\\Models\\User[]', 'variable $users', 'tag @template', 'type T', 'type ?Foo', 'tag @phpstan-type', 'type Row', 'type array{id: int}',
        'tag @deprecated', 'tag @link', 'type Other::run()',
    ]);
});

test('doc tokens: JSDoc braces, and only doc comments', () => {
    assert.deepEqual(read('/** @param {Map<string, number>} seed @returns {(a: number) => void} */'), ['tag @param', 'type Map<string, number>', 'tag @returns', 'type (a: number) => void']);
    assert.deepEqual(read('/* @param int $x */'), []);
    assert.deepEqual(read('/** mail me@example.com */'), []);
});

test('comment ranges: whole block in lezer and stream languages', () => {
    const doc = 'a()\n/**\n * @param x\n */\n/** two */\nb()';
    for (const language of [javascript(), StreamLanguage.define(kotlin)]) {
        const state = EditorState.create({ doc, extensions: language });
        assert.deepEqual(comments(state, 0, doc.length).map(({ from, to }) => doc.slice(from, to)), ['/**\n * @param x\n */', '/** two */']);
    }
});
