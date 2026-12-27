/* Contract: the bundled languages: file name → lazily loaded highlighting plus keyword, snippet and buffer-word completion. */
import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language';
import { completeAnyWord, snippetCompletion as snip } from '@codemirror/autocomplete';

const legacy = (load, pick) => async () => new LanguageSupport(StreamLanguage.define(pick(await load())));

const c = 'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while NULL true false bool';
const cpp = `${c} class namespace template typename public private protected virtual override final new delete this using try catch throw nullptr constexpr auto std::string std::vector std::map include`;
const java = 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits yield true false null String System.out.println';

/** `languages[i].test(name)` picks a file's language; the order breaks ties. */
export const languages = [
    { id: 'javascript', name: 'JavaScript', ext: ['js', 'mjs', 'cjs', 'jsx'], load: async () => (await import('@codemirror/lang-javascript')).javascript({ jsx: true }),
        keywords: 'async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new return static super switch this throw try typeof var void while with yield null undefined true false console.log document window Promise JSON Object Array Map Set' },
    { id: 'typescript', name: 'TypeScript', ext: ['ts', 'mts', 'cts', 'tsx'], load: async () => (await import('@codemirror/lang-javascript')).javascript({ typescript: true, jsx: true }),
        keywords: 'abstract any as async await boolean break case catch class const constructor continue declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface keyof let namespace never new null number object private protected public readonly return set static string super switch this throw try type typeof undefined unknown var void while yield true false Promise Record Partial' },
    { id: 'python', name: 'Python', ext: ['py', 'pyw', 'pyi'], load: async () => (await import('@codemirror/lang-python')).python(),
        keywords: 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print len range self __init__ __name__ dict list str int float bool enumerate isinstance super' },
    { id: 'java', name: 'Java', ext: ['java'], load: async () => (await import('@codemirror/lang-java')).java(), keywords: java },
    { id: 'c', name: 'C', ext: ['c', 'h'], load: async () => (await import('@codemirror/lang-cpp')).cpp(), keywords: `${c} printf malloc free include define ifdef endif` },
    { id: 'cpp', name: 'C++', ext: ['cpp', 'cc', 'cxx', 'hpp', 'hh', 'hxx', 'ino'], load: async () => (await import('@codemirror/lang-cpp')).cpp(), keywords: cpp },
    { id: 'csharp', name: 'C#', ext: ['cs', 'csx'], load: legacy(() => import('@codemirror/legacy-modes/mode/clike'), (m) => m.csharp),
        keywords: 'abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly record ref return sbyte sealed short sizeof static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile while async await get set init Console.WriteLine' },
    { id: 'go', name: 'Go', ext: ['go'], load: async () => (await import('@codemirror/lang-go')).go(),
        keywords: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false error string int bool byte rune make len append fmt.Println' },
    { id: 'rust', name: 'Rust', ext: ['rs'], load: async () => (await import('@codemirror/lang-rust')).rust(),
        keywords: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while Option Some None Result Ok Err String Vec Box println! format! vec! impl derive' },
    { id: 'php', name: 'PHP', ext: ['php', 'phtml'], load: async () => (await import('@codemirror/lang-php')).php(),
        keywords: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield null true false $this' },
    { id: 'ruby', name: 'Ruby', ext: ['rb', 'rake', 'gemspec'], names: ['Gemfile', 'Rakefile'], load: legacy(() => import('@codemirror/legacy-modes/mode/ruby'), (m) => m.ruby),
        keywords: 'alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield puts require attr_accessor' },
    { id: 'kotlin', name: 'Kotlin', ext: ['kt', 'kts'], load: legacy(() => import('@codemirror/legacy-modes/mode/clike'), (m) => m.kotlin),
        keywords: 'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias val var when while by catch constructor data companion enum init internal lateinit open override private protected public sealed suspend println' },
    { id: 'swift', name: 'Swift', ext: ['swift'], load: legacy(() => import('@codemirror/legacy-modes/mode/swift'), (m) => m.swift),
        keywords: 'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil self Self super throw throws true try async await print' },
    { id: 'dart', name: 'Dart', ext: ['dart'], load: legacy(() => import('@codemirror/legacy-modes/mode/clike'), (m) => m.dart),
        keywords: 'abstract as assert async await break case catch class const continue default do dynamic else enum export extends extension external factory false final finally for get if implements import in is late library mixin new null on operator part required rethrow return set static super switch this throw true try typedef var void while with yield Widget' },
    { id: 'scala', name: 'Scala', ext: ['scala', 'sc'], load: legacy(() => import('@codemirror/legacy-modes/mode/clike'), (m) => m.scala), keywords: 'abstract case catch class def do else extends false final finally for if implicit import lazy match new null object override package private protected return sealed super this throw trait true try type val var while with yield' },
    { id: 'html', name: 'HTML', ext: ['html', 'htm', 'vue', 'svelte'], load: async () => (await import('@codemirror/lang-html')).html(), keywords: '' },
    { id: 'css', name: 'CSS', ext: ['css'], load: async () => (await import('@codemirror/lang-css')).css(), keywords: '' },
    { id: 'scss', name: 'SCSS', ext: ['scss'], load: legacy(() => import('@codemirror/legacy-modes/mode/css'), (m) => m.sCSS), keywords: '@mixin @include @extend @use @forward @if @else @each @for @function @return' },
    { id: 'less', name: 'Less', ext: ['less'], load: legacy(() => import('@codemirror/legacy-modes/mode/css'), (m) => m.less), keywords: '' },
    { id: 'sql', name: 'SQL', ext: ['sql'], load: async () => (await import('@codemirror/lang-sql')).sql(), keywords: '' },
    { id: 'shell', name: 'Shell', ext: ['sh', 'bash', 'zsh', 'ksh', 'env'], names: ['.bashrc', '.zshrc', '.profile', '.env'], load: legacy(() => import('@codemirror/legacy-modes/mode/shell'), (m) => m.shell),
        keywords: 'if then else elif fi for while until do done case esac function in select return local export readonly declare echo printf read set unset shift source exit cd test' },
    { id: 'powershell', name: 'PowerShell', ext: ['ps1', 'psm1', 'psd1'], load: legacy(() => import('@codemirror/legacy-modes/mode/powershell'), (m) => m.powerShell), keywords: 'begin break catch continue data do dynamicparam else elseif end exit filter finally for foreach from function if in param process return switch throw trap try until where while Write-Host Get-ChildItem' },
    { id: 'json', name: 'JSON', ext: ['json', 'jsonc', 'json5', 'webmanifest'], names: ['.prettierrc', '.babelrc', '.eslintrc'], load: async () => (await import('@codemirror/lang-json')).json(), keywords: 'true false null' },
    { id: 'yaml', name: 'YAML', ext: ['yaml', 'yml'], load: async () => (await import('@codemirror/lang-yaml')).yaml(), keywords: 'true false null' },
    { id: 'toml', name: 'TOML', ext: ['toml'], names: ['Cargo.lock'], load: legacy(() => import('@codemirror/legacy-modes/mode/toml'), (m) => m.toml), keywords: 'true false' },
    { id: 'markdown', name: 'Markdown', ext: ['md', 'markdown', 'mdx'], load: async () => {
        const { markdown, markdownLanguage } = await import('@codemirror/lang-markdown');
        return markdown({ base: markdownLanguage, codeLanguages: fenced });
    }, keywords: '' },
    { id: 'xml', name: 'XML', ext: ['xml', 'svg', 'xsd', 'xsl', 'plist', 'csproj', 'xaml'], load: async () => (await import('@codemirror/lang-xml')).xml(), keywords: '' },
    { id: 'lua', name: 'Lua', ext: ['lua'], load: legacy(() => import('@codemirror/legacy-modes/mode/lua'), (m) => m.lua), keywords: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while print require' },
    { id: 'r', name: 'R', ext: ['r', 'rmd'], load: legacy(() => import('@codemirror/legacy-modes/mode/r'), (m) => m.r), keywords: 'if else repeat while function for in next break TRUE FALSE NULL Inf NaN NA library' },
    { id: 'perl', name: 'Perl', ext: ['pl', 'pm'], load: legacy(() => import('@codemirror/legacy-modes/mode/perl'), (m) => m.perl), keywords: 'my our local sub if elsif else unless while until for foreach last next redo return use package print' },
    { id: 'dockerfile', name: 'Dockerfile', ext: ['dockerfile'], names: ['Dockerfile', 'Containerfile'], load: legacy(() => import('@codemirror/legacy-modes/mode/dockerfile'), (m) => m.dockerFile),
        keywords: 'FROM RUN CMD LABEL EXPOSE ENV ADD COPY ENTRYPOINT VOLUME USER WORKDIR ARG ONBUILD STOPSIGNAL HEALTHCHECK SHELL AS' },
    { id: 'nginx', name: 'Nginx', ext: ['conf', 'nginx'], names: ['nginx.conf'], load: legacy(() => import('@codemirror/legacy-modes/mode/nginx'), (m) => m.nginx), keywords: 'server listen server_name location root index proxy_pass return rewrite include try_files ssl_certificate ssl_certificate_key upstream' },
    { id: 'text', name: 'Plain text', ext: ['txt', 'log'], load: async () => [], keywords: '' },
];

// Lazily resolved code-block languages inside Markdown fences.
const fenced = [];

const snippets = {
    javascript: [snip('function ${name}(${params}) {\n\t${}\n}', { label: 'function', type: 'keyword' }), snip('for (let ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}', { label: 'for', type: 'keyword' }),
        snip('if (${condition}) {\n\t${}\n}', { label: 'if', type: 'keyword' }), snip('try {\n\t${}\n} catch (${error}) {\n\t\n}', { label: 'try', type: 'keyword' })],
    python: [snip('def ${name}(${params}):\n\t${pass}', { label: 'def', type: 'keyword' }), snip('class ${Name}:\n\tdef __init__(self${}):\n\t\t${pass}', { label: 'class', type: 'keyword' }),
        snip('for ${item} in ${items}:\n\t${pass}', { label: 'for', type: 'keyword' }), snip("if __name__ == '__main__':\n\t${main()}", { label: 'main', type: 'keyword' })],
    go: [snip('func ${name}(${params}) ${} {\n\t${}\n}', { label: 'func', type: 'keyword' }), snip('if err != nil {\n\treturn ${err}\n}', { label: 'iferr', type: 'keyword' })],
    rust: [snip('fn ${name}(${params}) ${} {\n\t${}\n}', { label: 'fn', type: 'keyword' }), snip('match ${value} {\n\t${} => ${},\n}', { label: 'match', type: 'keyword' })],
    java: [snip('public static void main(String[] args) {\n\t${}\n}', { label: 'psvm', type: 'keyword' }), snip('System.out.println(${});', { label: 'sout', type: 'keyword' })],
    php: [snip('function ${name}(${params}) {\n\t${}\n}', { label: 'function', type: 'keyword' }), snip('foreach (${items} as ${item}) {\n\t${}\n}', { label: 'foreach', type: 'keyword' })],
};
snippets.typescript = snippets.javascript;
snippets.kotlin = [snip('fun ${name}(${params}) {\n\t${}\n}', { label: 'fun', type: 'keyword' })];
snippets.csharp = [snip('Console.WriteLine(${});', { label: 'cw', type: 'keyword' })];

/** Keyword and snippet completions for one language, offered after a word character. */
export const keywordSource = (language) => {
    const options = [
        ...(snippets[language.id] ?? []),
        ...[...new Set(language.keywords.split(/\s+/).filter(Boolean))].map((label) => ({ label, type: 'keyword' })),
    ];
    return (context) => {
        const word = context.matchBefore(/[\w$@.!:?]+/);
        if (!word || (word.from === word.to && !context.explicit)) return null;
        return { from: word.from, options, validFor: /^[\w$@.!:?]*$/ };
    };
};
export { completeAnyWord };

export const languageFor = (path) => {
    const name = path.split(/[\\/]/).pop();
    const lower = name.toLowerCase();
    const ext = lower.includes('.') ? lower.split('.').pop() : '';
    return languages.find((language) => language.names?.includes(name)) ??
        languages.find((language) => language.ext.includes(ext)) ??
        (lower.startsWith('dockerfile') ? languages.find((language) => language.id === 'dockerfile') : null) ??
        languages.find((language) => language.id === 'text');
};

const cache = new Map();
export const loadLanguage = (language) => {
    if (!cache.has(language.id)) cache.set(language.id, language.load());
    return cache.get(language.id);
};

for (const language of languages) {
    if (language.id === 'markdown' || language.id === 'text') continue;
    fenced.push(LanguageDescription.of({ name: language.name, alias: [language.id, ...language.ext], extensions: language.ext, load: () => loadLanguage(language) }));
}
