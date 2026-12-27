/* Contract: pure definition finder: `parseSymbols(text, languageId)` for one file, `definitionPattern` (POSIX ERE, `git grep -E`) for the lines it can match. */

const MOD = '(?:(?:export|default|declare|public|private|protected|internal|abstract|final|static|sealed|readonly|partial|async|unsafe|open|override|inline|extern|const|data|virtual|suspend|local|inner|value|pub(?:\\([^)]*\\))?)\\s+)*';
const NAME = '([A-Za-z_$][\\w$]*)';
const rule = (source, kind, flags = '') => ({ pattern: new RegExp(source, flags), kind });
// `keywords` introduce a type; the keyword itself is the symbol's kind.
const types = (keywords, tail = '') => rule(`^\\s*${MOD}(${keywords})\\s+${NAME}${tail}`, null);
const keyword = (words, prefix = '(?:[\\w$]+[.:])*') => rule(`^\\s*${MOD}(?:${words})\\s*&?\\s*(?:<[^>]*>\\s*)?${prefix}([A-Za-z_$][\\w$]*[?!]?)`, 'function');

const js = [
    keyword('function\\b\\s*\\*?'),
    rule(`^\\s*(?:export\\s+)?(?:const|let|var)\\s+${NAME}\\s*(?::[^=]+)?=\\s*(?:async\\s*)?(?:function\\b|\\((?:[^()]|\\([^()]*\\))*\\)\\s*(?::[^=]+)?=>|[A-Za-z_$][\\w$]*\\s*=>|\\($)`, 'function'),
    rule(`^(?:export\\s+)?(?:declare\\s+)?const\\s+${NAME}`, 'const'),
    rule('^\\s+(?:(?:static|async|public|private|protected|readonly|get|set|override|abstract)\\s+)*\\*?\\s*(#?[A-Za-z_$][\\w$]*)\\s*(?:<[^()]*>)?\\((?:(?!function)[^;])*\\)\\s*(?::\\s*[^={;]+)?\\{\\s*\\}?\\s*$', 'method'),
];
// C-family: "Type name(…)" at the start of a line.
const typed = rule('^\\s*(?:@\\w+\\s+)*(?:[A-Za-z_][\\w<>\\[\\],.:?]*(?:\\s*[*&]+\\s*|\\s+))+[*&]?(?:\\w+::)*(~?[A-Za-z_]\\w*)\\s*\\([^;]*(?:\\)|\\{|,)\\s*(?:(?:const|override|noexcept|throws\\s[\\w.,\\s]+)\\s*)*\\{?\\s*\\}?\\s*$', 'method');
const cType = (keywords) => types(keywords, '(?=\\s*(?:final\\s*)?(?:[:{]|$))');

const rules = {
    javascript: [types('class'), ...js],
    typescript: [types('class|interface|enum|namespace'), rule(`^\\s*${MOD}(type)\\s+${NAME}\\s*(?:<[^=]*>)?\\s*=`, null), ...js],
    python: [types('class'), keyword('def\\s')],
    java: [types('class|interface|enum|record|@interface'), typed],
    csharp: [types('class|interface|enum|struct|record'), typed],
    dart: [types('class|mixin|enum|typedef'), typed, rule(`^\\s*(${'[A-Za-z_]\\w*'})\\s*\\([^;]*\\)\\s*(?:async\\s*)?\\{`, 'function')],
    c: [cType('struct|enum|union'), typed, rule('^\\s*#\\s*define\\s+([A-Za-z_]\\w*)', 'const')],
    cpp: [cType('class|struct|enum class|enum|union'), typed, rule('^\\s*#\\s*define\\s+([A-Za-z_]\\w*)', 'const')],
    go: [keyword('func\\s', '(?:\\([^)]*\\)\\s*)?'), rule('^\\s*type\\s+([A-Za-z_]\\w*)(?:\\[[^\\]]*\\])?\\s+(struct|interface)?', 'type'), rule('^\\s*const\\s+([A-Za-z_]\\w*)', 'const')],
    rust: [types('struct|enum|trait|union|type|mod'), keyword('fn\\s'), rule(`^\\s*${MOD}(?:const|static)\\s+([A-Za-z_]\\w*)\\s*:`, 'const'), rule('^\\s*macro_rules!\\s*(\\w+)', 'function')],
    php: [types('class|interface|trait|enum'), keyword('function\\b\\s*'), rule(`^\\s*${MOD}const\\s+(?:[\\w?\\\\]+\\s+)?${NAME}\\s*=`, 'const')],
    ruby: [types('class|module'), keyword('def\\s', '(?:self\\.)?')],
    kotlin: [types('enum class|class|interface|object|typealias'), keyword('fun\\s'), rule(`^\\s*${MOD}(?:val)\\s+([A-Z_][A-Z0-9_]*)\\b`, 'const')],
    swift: [types('class|struct|enum|protocol|actor|typealias'), keyword('func\\s')],
    scala: [types('case class|class|trait|object|type'), keyword('def\\s')],
    shell: [rule('^\\s*function\\s+([A-Za-z_][\\w-]*)', 'function'), rule('^\\s*([A-Za-z_][\\w-]*)\\s*\\(\\s*\\)', 'function')],
    powershell: [types('class|enum'), rule('^\\s*(?:function|filter)\\s+([A-Za-z_][\\w-]*)', 'function', 'i')],
    lua: [keyword('function\\s'), rule('^\\s*(?:local\\s+)?([A-Za-z_]\\w*)\\s*=\\s*function\\b', 'function')],
    r: [rule('^\\s*([A-Za-z_.][\\w.]*)\\s*(?:<-|=)\\s*function\\b', 'function')],
    perl: [keyword('sub\\s')],
    sql: [rule('^\\s*create\\s+(?:or\\s+replace\\s+)?(?:temporary\\s+)?(table|view|function|procedure|type|trigger)\\s+(?:if\\s+not\\s+exists\\s+)?[`"\\[]?([\\w.]+)', null, 'i')],
};

const notNames = new Set(['if', 'for', 'foreach', 'while', 'switch', 'catch', 'function', 'return', 'sizeof', 'with', 'elseif', 'synchronized', 'using', 'lock', 'fixed']);
const notTypes = /^\s*(?:return|new|else|if|for|while|switch|case|throw|await|echo|print|yield|delete)\b/;
const kinds = { 'enum class': 'enum', 'enum struct': 'enum', 'case class': 'class', '@interface': 'interface', record: 'class', object: 'class', actor: 'class', mixin: 'trait', protocol: 'interface', typedef: 'type', typealias: 'type', union: 'struct', namespace: 'type', mod: 'type', module: 'class', table: 'struct', view: 'struct', procedure: 'function', trigger: 'function' };

/** True when every bracket opened in `text` is closed again. */
export const balanced = (text) => {
    let depth = 0;
    for (const char of text) {
        if ('([{'.includes(char)) depth++;
        else if (')]}'.includes(char) && --depth < 0) return false;
    }
    return depth === 0;
};

const signatureAt = (lines, index, col) => {
    let text = lines[index].trim();
    // Join a wrapped parameter list.
    for (let next = index + 1; text.indexOf('(', col) >= 0 && next < lines.length && next < index + 20 && !balanced(text.replace(/\s*\{$/, '')); next++) text += ` ${lines[next].trim()}`;
    return text.replace(/\s*(?:\{\s*\}?|:)\s*$/, '').slice(0, 300);
};

/** [{ name, kind, line, col, signature }]; line and col are 1-based, col is the name's. */
export const parseSymbols = (text, languageId) => {
    const list = rules[languageId];
    if (!list) return [];
    const out = [];
    const lines = text.split('\n');
    let comment = false;
    lines.forEach((raw, index) => {
        const line = raw.replace(/\r$/, '');
        if (comment) { comment = !line.includes('*/'); return; }
        if (/^\s*\/\*/.test(line)) { comment = !line.includes('*/'); return; }
        if (line.length > 500 || /^\s*(?:\/\/|\*|--)/.test(line) || (line.trimStart().startsWith('#') && !/^c(pp)?$/.test(languageId))) return;
        for (const { pattern, kind } of list) {
            const match = pattern.exec(line);
            if (!match) continue;
            let name;
            let type = kind;
            if (kind === null) [, type, name] = match;
            else name = match[1];
            if (languageId === 'go' && kind === 'type') type = match[2] === 'interface' ? 'interface' : match[2] === 'struct' ? 'struct' : 'type';
            type = type.toLowerCase();
            type = kinds[type] ?? type;
            if (notNames.has(name) || (kind === 'method' && notTypes.test(line))) continue;
            if (type === 'function' && /^\s/.test(line)) type = 'method';
            const col = line.indexOf(name, match.index + match[0].indexOf(name)) + 1;
            out.push({ name, kind: type, line: index + 1, col, signature: signatureAt(lines, index, col) });
            break;
        }
    });
    return out;
};

const S = '[[:space:]]';
const ID = '[A-Za-z_$#~][A-Za-z0-9_$:]*';
/** A superset of the lines `parseSymbols` accepts, for one project-wide `git grep -E`. */
export const definitionPattern = [
    // keyword definitions, behind any modifiers
    `^${S}*([a-z]+(\\([a-z:]*\\))?${S}+)*(class|@?interface|trait|enum|struct|record|object|protocol|actor|mixin|typedef|typealias|union|type|namespace|module|mod|function|def|fn|func|fun|sub|filter|macro_rules!|const|static|val)(${S}|[*&(<])`,
    // functions assigned to a variable
    `^${S}*(export${S}+)?(let|var|local)${S}+[A-Za-z_$][A-Za-z0-9_$]*${S}*[=:]`,
    `^${S}*[A-Za-z_.][A-Za-z0-9_.]*${S}*(<-|=)${S}*function`,
    // "name(…) {" and "Type name(…)", the line ending in ")", "{", "}" or ","
    `^${S}*([^()=;[:space:]]+${S}+)*[*&]*${ID}${S}*(<[^()]*>)?\\([^;]*(\\)|\\{|\\}|,)[^;(]*$`,
    `^${S}*#${S}*define${S}`,
    `^${S}*(CREATE|create|Create)${S}`,
    `^${S}*(Function|FUNCTION|Filter)${S}`,
].join('|');
