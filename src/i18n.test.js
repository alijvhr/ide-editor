import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupKey, translationFiles, translationKeyAt } from './i18n.js';

const at = (line, part) => {
    const found = translationKeyAt(line, line.indexOf(part) + 1);
    return found && `${found.kind} ${found.key}`;
};

test('translation calls', () => {
    assert.equal(at("echo __('messages.welcome');", 'welcome'), 'laravel messages.welcome');
    assert.equal(at("@lang('a.b')", 'a.b'), 'laravel a.b');
    assert.equal(at("Lang::get('Hello world')", 'world'), 'laravel Hello world');
    assert.equal(at("trans_choice('apples', 2)", 'apples'), 'laravel apples');
    assert.equal(at("{{ $t('a.b') }}", 'a.b'), 'js a.b');
    assert.equal(at("i18n.t('ns:a.b')", 'a.b'), 'js ns:a.b');
    assert.equal(at("$this->translator->trans('user.name')", 'name'), 'symfony user.name');
    assert.equal(at("format('x')", 'x'), null);
    assert.equal(translationKeyAt("t('a')", 0), null);
});

test('translation files by framework', () => {
    const paths = ['lang/en.json', 'lang/fa/messages.php', 'resources/lang/en/admin/users.php', 'public/locales/en/common.json', 'src/locales/fa.json', 'translations/messages.en.yaml', 'package.json'];
    const list = (kind, key) => translationFiles(kind, key, paths).map((file) => `${file.locale} ${file.path} ${file.key}`);
    assert.deepEqual(list('laravel', 'messages.a'), ['en lang/en.json messages.a', 'fa lang/fa/messages.php a']);
    assert.deepEqual(list('laravel', 'admin/users.title'), ['en lang/en.json admin/users.title', 'en resources/lang/en/admin/users.php title']);
    assert.deepEqual(list('js', 'common:ok'), ['en public/locales/en/common.json ok']);
    assert.deepEqual(list('js', 'ok'), ['en lang/en.json ok', 'en public/locales/en/common.json ok', 'fa src/locales/fa.json ok']);
    assert.deepEqual(list('symfony', 'a.b'), ['en translations/messages.en.yaml a.b']);
});

test('key lookup inside each format', () => {
    const php = "<?php\nreturn [\n    // 'a' => 'no',\n    'welcome' => 'Hi :name',\n    'a' => array(\n        'b' => [\n            'c' => \"Deep\",\n        ],\n    ),\n];";
    assert.deepEqual(lookupKey(php, 'x.php', 'welcome'), { value: 'Hi :name', line: 4, col: 5 });
    assert.deepEqual(lookupKey(php, 'x.php', 'a.b.c'), { value: 'Deep', line: 7, col: 13 });
    assert.equal(lookupKey(php, 'x.php', 'a.c'), null);
    const json = '{\n  "Hello world": "سلام",\n  "a": { "list": ["x"], "b": "B" },\n  "c.d": "D"\n}';
    assert.deepEqual(lookupKey(json, 'en.json', 'Hello world'), { value: 'سلام', line: 2, col: 3 });
    assert.equal(lookupKey(json, 'en.json', 'a.b').value, 'B');
    assert.equal(lookupKey(json, 'en.json', 'c.d').line, 4);
    assert.deepEqual(lookupKey('user:\n    name: "Name"\n    other.key: x\n', 'm.en.yaml', 'user.name'), { value: 'Name', line: 2, col: 5 });
    assert.equal(lookupKey('<file>\n<trans-unit id="1"><source>a.b</source><target>AB</target></trans-unit></file>', 'm.en.xlf', 'a.b').value, 'AB');
});
