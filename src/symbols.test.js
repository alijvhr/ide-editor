import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { definitionPattern, parseSymbols } from './symbols.js';

// [language, source, ['name:kind', …]]
const samples = [
    ['javascript', "export class UserService {\n    async find(id, x = 1) {\n        if (id) {\n        }\n    }\n}\nexport default async function main() {}\nconst add = (a, b) => a + b;\nexport const LIMIT = 10;\nit('x', () => {\n});", ['UserService:class', 'find:method', 'main:function', 'add:function', 'LIMIT:const']],
    ['typescript', 'export interface Shape {}\nexport type Id = string | number;\nenum Color {}\nimport type { A } from "a";\nexport abstract class Base<T> {\n    private static make<T>(value: T): Base<T> {\n    }\n}', ['Shape:interface', 'Id:type', 'Color:enum', 'Base:class', 'make:method']],
    ['python', 'class Repo:\n    def get(self, key):\n        pass\nasync def main():\n    pass', ['Repo:class', 'get:method', 'main:function']],
    ['php', "<?php\nnamespace App;\nfinal class Order extends Model\n{\n    public const STATUS = 'x';\n    protected static function &boot(array $a = []): void\n    {\n    }\n}\ntrait Sluggable {}\ninterface Payable {}\nenum State: int {}", ['Order:class', 'STATUS:const', 'boot:method', 'Sluggable:trait', 'Payable:interface', 'State:enum']],
    ['java', 'public class App {\n    private List<Map<String, Integer>> load(int a) throws IOException {\n        return run(a);\n    }\n    public App() {\n    }\n}\nrecord Point(int x) {}', ['App:class', 'load:method', 'App:method', 'Point:class']],
    ['c', '#define MAX 3\nstruct node {\n    struct node *next;\n};\nstatic int *make(int n)\n{\n    return malloc(n);\n}', ['MAX:const', 'node:struct', 'make:method']],
    ['cpp', 'class Widget final : public Base {\n    void Widget::draw() const override;\n};\nvoid Widget::draw() const {\n}', ['Widget:class', 'draw:method']],
    ['csharp', 'public sealed class Cart\n{\n    public async Task<int> Total(int tax)\n    {\n    }\n}', ['Cart:class', 'Total:method']],
    ['go', 'type Server struct {\n}\ntype Store interface {\n}\nfunc (s *Server) Start(port int) error {\n}\nfunc New() *Server {\n}\nconst Version = "1"', ['Server:struct', 'Store:interface', 'Start:function', 'New:function', 'Version:const']],
    ['rust', 'pub(crate) struct Pool {}\npub trait Run {}\npub async fn start<T>(x: T) {}\nconst MAX: usize = 1;\nmacro_rules! check {', ['Pool:struct', 'Run:trait', 'start:function', 'MAX:const', 'check:function']],
    ['ruby', 'module Api\n  class User\n    def self.find!(id)\n    end\n  end\nend', ['Api:class', 'User:class', 'find!:method']],
    ['kotlin', 'data class User(val id: Int)\nobject Registry\nfun String.shout(): String = this', ['User:class', 'Registry:class', 'shout:function']],
    ['swift', 'struct Point {}\nprotocol Drawable {}\nfunc draw(in rect: CGRect) {}', ['Point:struct', 'Drawable:interface', 'draw:function']],
    ['dart', 'mixin Swim {}\nvoid main() {\n}\nFuture<int> load(String id) async {\n}', ['Swim:trait', 'main:method', 'load:method']],
    ['scala', 'case class Item(id: Int)\ndef run(x: Int): Int = x', ['Item:class', 'run:function']],
    ['shell', 'deploy() {\n}\nfunction roll-back {\n}', ['deploy:function', 'roll-back:function']],
    ['powershell', 'function Get-Thing {\n}', ['Get-Thing:function']],
    ['lua', 'local function greet(name)\nend\nfunction M.stop()\nend\nlocal go = function() end', ['greet:function', 'stop:function', 'go:function']],
    ['r', 'square <- function(x) x * x', ['square:function']],
    ['perl', 'sub trim {\n}', ['trim:function']],
    ['sql', 'CREATE TABLE users (\ncreate or replace function add_user(x int)', ['users:struct', 'add_user:function']],
];

for (const [language, source, expected] of samples) {
    test(`symbols: ${language}`, () => {
        const found = parseSymbols(source, language);
        assert.deepEqual(found.map((symbol) => `${symbol.name}:${symbol.kind}`), expected);
        const lines = source.split('\n');
        for (const symbol of found) assert.equal(lines[symbol.line - 1].slice(symbol.col - 1, symbol.col - 1 + symbol.name.length), symbol.name);
    });
}

test('symbols: comments are skipped and wrapped parameters joined into the signature', () => {
    const source = '/*\nclass Hidden {}\n*/\n// function no() {}\nfunction yes(a,\n    b) {\n}';
    assert.deepEqual(parseSymbols(source, 'javascript').map((s) => s.signature), ['function yes(a, b)']);
    assert.deepEqual(parseSymbols(source, 'nope'), []);
});

test('definitionPattern: grep -E matches every line parseSymbols accepts', () => {
    for (const [language, source] of samples) {
        const lines = source.split('\n');
        const matched = new Set(execFileSync('grep', ['-n', '-E', '-e', definitionPattern], { input: `${source}\n`, encoding: 'utf8' }).split('\n').map((row) => Number(row.split(':')[0])));
        for (const symbol of parseSymbols(source, language)) assert.ok(matched.has(symbol.line), `${language}: ${lines[symbol.line - 1]}`);
    }
});
