import { test } from 'node:test';
import assert from 'node:assert/strict';
import { javascript } from '@codemirror/lang-javascript';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import { EditorState } from '@codemirror/state';
import { codePath } from './breadcrumbs.js';
import { renameTarget, replaceInText, usagesInText } from './refactor.js';

const target = (doc, at, language, id) => {
    const state = EditorState.create({ doc, extensions: language });
    const found = renameTarget(state, doc.indexOf(at), id);
    return { name: found.name, local: found.local, lines: found.ranges.map((range) => state.doc.lineAt(range.from).number) };
};

test('rename: a JS local stays in its function; strings, comments, members and shadows are skipped', () => {
    const doc = "const id = 0;\nfunction f(id) {\n    // id\n    log('id', a.id, id);\n    x((id) => id);\n    return { id: id };\n}\nfunction g() {\n    return id;\n}\n";
    assert.deepEqual(target(doc, 'id) {', javascript(), 'javascript'), { name: 'id', local: true, lines: [2, 4, 6] });
    assert.deepEqual(target(doc, 'id = 0', javascript(), 'javascript').local, false);
    assert.equal(target(doc, 'f(id', javascript(), 'javascript').local, false);
});

test('rename: PHP variables keep the $, python locals', () => {
    const source = '<?php\nfunction a($user) {\n    echo "hi $user";\n    return $user->user;\n}\nfunction b($user) {}\n';
    assert.deepEqual(target(source, '$user', php(), 'php'), { name: '$user', local: true, lines: [2, 3, 4] });
    const py = 'total = 1\ndef f():\n    total = 2\n    return total\n';
    assert.deepEqual(target(py, 'total = 2', python(), 'python'), { name: 'total', local: true, lines: [3, 4] });
});

test('rename: usages in another file and replacing with CRLF kept', async () => {
    const text = "greet();\r\n// greet\r\nx = 'greet' + greet;\r\n";
    const found = await usagesInText(text, 'a.js', 'greet');
    assert.deepEqual(found.map(({ line, col }) => `${line}:${col}`), ['1:1', '3:15']);
    assert.equal(replaceInText(text, found, 'hello'), "hello();\r\n// greet\r\nx = 'greet' + hello;\r\n");
});

test('code path: namespace, class, method and variable, with siblings', () => {
    const doc = '<?php\nnamespace App\\Models;\nclass User\n{\n    public function name($first)\n    {\n        return $first;\n    }\n    public function age() {}\n}\n';
    const state = EditorState.create({ doc, extensions: php() });
    const path = codePath(state, doc.indexOf('$first;'), 'php');
    assert.deepEqual(path.map((crumb) => `${crumb.kind} ${crumb.name}`), ['namespace App\\Models', 'class User', 'method name', 'variable $first']);
    assert.deepEqual(path[2].siblings.map((s) => s.name), ['name', 'age']);
    assert.deepEqual(codePath(state, doc.length, 'php').map((crumb) => crumb.name), ['App\\Models']);
    const py = 'class A:\n    def b(self):\n        pass\n';
    assert.deepEqual(codePath(EditorState.create({ doc: py, extensions: python() }), py.indexOf('pass'), 'python').map((c) => c.name), ['A', 'b']);
});
