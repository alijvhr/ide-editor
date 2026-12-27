/* Contract: editor colours: Darcula / IntelliJ Light syntax styles and chrome; other schemes override the --syn-* and --editor-* custom properties. */
import { HighlightStyle, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

const darcula = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], color: 'var(--syn-keyword, #cc7832)' },
    { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syn-string, #6a8759)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syn-number, #6897bb)' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-comment, #808080)', fontStyle: 'italic' },
    { tag: t.docComment, color: 'var(--syn-doc, #629755)', fontStyle: 'italic' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syn-function, #ffc66d)' },
    { tag: [t.propertyName, t.attributeName], color: 'var(--syn-property, #9876aa)' },
    { tag: [t.typeName, t.className, t.namespace], color: 'var(--syn-type, #a9b7c6)' },
    { tag: [t.tagName, t.angleBracket], color: 'var(--syn-tag, #e8bf6a)' },
    { tag: t.meta, color: 'var(--syn-meta, #bbb529)' },
    { tag: [t.heading], color: 'var(--syn-keyword, #cc7832)', fontWeight: 'bold' },
    { tag: t.link, color: 'var(--syn-link, #287bde)', textDecoration: 'underline' },
    { tag: t.emphasis, fontStyle: 'italic' },
    { tag: t.strong, fontWeight: 'bold' },
    { tag: t.invalid, color: 'var(--syn-invalid, #bc3f3c)' },
    { tag: [t.variableName, t.self], color: 'var(--syn-variable, #a9b7c6)' },
]);
const intellij = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.bool, t.null], color: 'var(--syn-keyword, #0033b3)' },
    { tag: [t.string, t.special(t.string)], color: 'var(--syn-string, #067d17)' },
    { tag: t.regexp, color: 'var(--syn-regexp, #264eff)' },
    { tag: [t.number], color: 'var(--syn-number, #1750eb)' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-comment, #8c8c8c)', fontStyle: 'italic' },
    { tag: t.docComment, color: 'var(--syn-doc, #8c8c8c)', fontStyle: 'italic' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syn-function, #00627a)' },
    { tag: [t.propertyName, t.attributeName], color: 'var(--syn-property, #871094)' },
    { tag: [t.tagName, t.angleBracket], color: 'var(--syn-tag, #0033b3)' },
    { tag: [t.typeName, t.namespace], color: 'var(--syn-type, #008855)' },
    { tag: t.className, color: 'var(--syn-type, #116677)' },
    { tag: t.meta, color: 'var(--syn-meta, #9e880d)' },
    { tag: t.heading, color: 'var(--syn-keyword, #0033b3)', fontWeight: 'bold' },
    { tag: t.link, color: 'var(--syn-link, #006dcc)', textDecoration: 'underline' },
    { tag: t.emphasis, fontStyle: 'italic' },
    { tag: t.strong, fontWeight: 'bold' },
    { tag: t.invalid, color: 'var(--syn-invalid, #f50000)' },
]);

const chrome = (dark) => {
    const color = (name, night, day) => `var(--${name}, ${dark ? night : day})`;
    return EditorView.theme({
        '&': { height: '100%', backgroundColor: color('editor-bg', '#1e1f22', '#ffffff'), color: color('editor-fg', '#bcbec4', '#080808') },
        '.cm-content': { caretColor: color('accent', '#3574f0', '#3574f0') },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: color('accent', '#3574f0', '#3574f0'), borderLeftWidth: '2px' },
        '.cm-gutters': { backgroundColor: color('editor-gutter', '#1e1f22', '#ffffff'), color: color('muted', '#6f737a', '#818594'), border: 'none' },
        '.cm-activeLine': { backgroundColor: color('editor-active-line', '#26282e', '#f5f8fe') },
        '.cm-activeLineGutter': { backgroundColor: color('editor-active-line', '#26282e', '#f5f8fe'), color: color('fg', '#dfe1e5', '#27282e') },
        '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: `${color('editor-selection', '#214283', '#a6d2ff')} !important` },
        '.cm-selectionMatch': { backgroundColor: color('editor-match', '#32593d', '#e6e6fa') },
        '.cm-tooltip': { backgroundColor: color('panel', '#2b2d30', '#f7f8fa'), color: color('fg', '#dfe1e5', '#27282e'), border: `1px solid ${color('border', '#393b40', '#ebecf0')}` },
        '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: color('accent', '#3574f0', '#3574f0'), color: color('accent-fg', '#ffffff', '#ffffff') },
        '.cm-panels': { backgroundColor: color('panel', '#2b2d30', '#f7f8fa'), color: color('fg', '#dfe1e5', '#27282e') },
    }, { dark });
};

export const themeFor = (dark) => [
    chrome(dark), syntaxHighlighting(dark ? darcula : intellij), syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    EditorView.editorAttributes.of({ class: dark ? 'cm-dark-theme' : 'cm-light-theme' }),
];
