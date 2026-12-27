/* Contract: translation keys: which call the cursor is in, which language files may hold the key, and where inside them. Laravel, JS i18n and Symfony. */
import { hoverTooltip } from '@codemirror/view';

const calls = [
    ['laravel', /(?:(?<![\w$>:])(?:__|trans|trans_choice)|@lang|\bLang::(?:get|choice))\s*\(\s*(['"])((?:\\.|(?!\1).)*)\1/g],
    ['symfony', /(?:->|\.)\s*trans\s*\(\s*(['"])((?:\\.|(?!\1).)*)\1/g],
    ['js', /(?:(?<![\w$.])(?:\$?t|i18n(?:\.global)?\.t|i18next\.t)|\.\$t)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g],
];

/** { key, kind, from, to } when column `col` (0-based) of `line` is inside a translation key string. */
export const translationKeyAt = (line, col) => {
    for (const [kind, pattern] of calls) {
        for (const match of line.matchAll(pattern)) {
            const from = match.index + match[0].length - 1 - match[2].length;
            const to = from + match[2].length;
            if (col >= from && col <= to && match[2] && !match[2].includes('${')) return { kind, key: match[2].replace(/\\(.)/g, '$1'), from, to };
        }
    }
    return null;
};

/** The files of `paths` (project-relative) that may define `key`: [{ path, locale, key }], `key` being what to look up inside. */
export const translationFiles = (kind, key, paths) => {
    const out = [];
    const add = (path, locale, inner) => out.push({ path, locale, key: inner });
    for (const path of paths) {
        if (kind === 'laravel') {
            const json = /(?:^|\/)lang\/([\w-]+)\.json$/.exec(path);
            if (json) { add(path, json[1], key); continue; }
            const php = /(?:^|\/)lang\/([\w-]+)\/(.+)\.php$/.exec(path);
            if (php && key.startsWith(`${php[2]}.`)) add(path, php[1], key.slice(php[2].length + 1));
        } else if (kind === 'symfony') {
            const file = /(?:^|\/)translations\/[\w-]+(?:\+intl-icu)?\.([\w-]+)\.(?:ya?ml|xlf|xliff)$/.exec(path);
            if (file) add(path, file[1], key);
        } else {
            const file = /(?:^|\/)(?:locales|i18n|lang|locale)\/(.+)\.json$/.exec(path);
            if (!file) continue;
            const [first, ...rest] = file[1].split('/');
            const namespace = rest.join('/');
            const colon = key.indexOf(':');
            if (colon < 0) add(path, first, key);
            else if (namespace === key.slice(0, colon)) add(path, first, key.slice(colon + 1));
        }
    }
    return out;
};

const position = (text, offset) => {
    const before = text.slice(0, offset).split('\n');
    return { line: before.length, col: before.at(-1).length + 1 };
};
const unquote = (token) => token.slice(1, -1).replace(/\\(.)/g, '$1');

// Nested JSON objects and PHP arrays share this walk: a string before `:` or `=>` is a key, a bracket after it nests.
const walk = (text, tokens, separator, key) => {
    const path = [];
    let pending = null;
    let found = null;
    let previous = null;
    for (const match of text.matchAll(tokens)) {
        const token = match[0];
        if (token === 'array' || /^(\/\/|#|\/\*)/.test(token)) continue;
        if (token === separator) {
            if (previous && /^['"]/.test(previous[0])) pending = { name: unquote(previous[0]), at: previous.index };
        } else if (token === '{' || token === '[' || token === '(') {
            path.push(pending);
            pending = null;
        } else if (token === '}' || token === ']' || token === ')') {
            path.pop();
            pending = null;
        } else if (pending && previous?.[0] === separator) {
            if ([...path.filter(Boolean), pending].map((part) => part.name).join('.') === key) {
                found = { value: /^['"]/.test(token) ? unquote(token) : token, ...position(text, pending.at) };
                break;
            }
            pending = null;
        }
        previous = match;
    }
    return found;
};

const yaml = (text, key) => {
    const stack = [];
    const lines = text.split('\n');
    for (let index = 0; index < lines.length; index++) {
        const match = /^(\s*)(?:"((?:\\.|[^"])*)"|'((?:''|[^'])*)'|([^\s'"#-][^:]*?))\s*:(?:\s+(.*?))?\s*$/.exec(lines[index].replace(/\r$/, ''));
        if (!match) continue;
        const [, indent, double, single, plain, value = ''] = match;
        while (stack.length && stack.at(-1).indent >= indent.length) stack.pop();
        stack.push({ indent: indent.length, name: double ?? single ?? plain });
        if (stack.map((part) => part.name).join('.') === key) return { value: value.replace(/^(['"])(.*)\1$/, '$2'), line: index + 1, col: indent.length + 1 };
    }
    return null;
};

const xliff = (text, key) => {
    for (const match of text.matchAll(/<(trans-unit|unit)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
        const [, , attributes, body] = match;
        const source = /<source[^>]*>([\s\S]*?)<\/source>/.exec(body)?.[1];
        if (source !== key && !new RegExp(`\\b(?:resname|name|id)="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(attributes)) continue;
        return { value: /<target[^>]*>([\s\S]*?)<\/target>/.exec(body)?.[1] ?? source ?? '', ...position(text, match.index) };
    }
    return null;
};

/** { value, line, col } of dotted or literal `key` in the file's text, or null; the format follows the extension of `path`. */
export const lookupKey = (text, path, key) => {
    if (path.endsWith('.php')) return walk(text, /\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|=>|[[\]()]|[^\s[\](),'"=/#]+|\S/g, '=>', key);
    if (path.endsWith('.json')) return walk(text, /"(?:\\.|[^"\\])*"|[{}[\]:]|[^\s{}[\]:,"]+/g, ':', key);
    if (/\.ya?ml$/.test(path)) return yaml(text, key);
    return xliff(text, key);
};

/** Hover over a translation key shows `resolve(kind, key)` → { value, locale } | null. */
export const translationHover = (resolve) => hoverTooltip(async (view, pos) => {
    const line = view.state.doc.lineAt(pos);
    const found = translationKeyAt(line.text, pos - line.from);
    const hit = found && await resolve(found.kind, found.key);
    if (!hit) return null;
    return { pos: line.from + found.from, end: line.from + found.to, above: true, create: () => {
        const dom = document.createElement('div');
        dom.className = 'cm-param-hint';
        dom.textContent = `${hit.locale}: ${hit.value}`;
        dom.dir = 'auto';
        return { dom };
    } };
});
