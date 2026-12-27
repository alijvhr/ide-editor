/* Contract: JetBrains-style folding: block comments and import blocks everywhere, bracket and indentation blocks for stream languages and plain text; fold selection / block, collapse all / doc comments; hover fold markers. */
import { StreamLanguage, codeFolding, ensureSyntaxTree, foldEffect, foldGutter, foldService, foldable, foldedRanges, language, unfoldEffect } from '@codemirror/language';
import { eachBracket } from './rainbow.js';

const closers = { '(': ')', '[': ']', '{': '}' };
const importLine = /^\s*(?:import\b|use\s|using\s+(?!\()|#include\b|from\s+\S+\s+import\b|(?:const|let|var)\s.*=\s*require\()/;

/** The range inside the innermost bracket left open on `line`, up to its closer on a later line. */
const bracketRange = (state, line) => {
    const open = [];
    eachBracket(state, line.from, line.to, (pos, char) => {
        if (closers[char]) open.push({ pos, char });
        else if (open.length && closers[open.at(-1).char] === char) open.pop();
    });
    const start = open.at(-1);
    if (!start) return null;
    let depth = 0;
    let end = null;
    eachBracket(state, start.pos, state.doc.length, (pos, char) => {
        if (char === start.char) depth++;
        else if (char === closers[start.char] && !--depth) end = pos;
        return end !== null;
    });
    return end !== null && end > line.to ? { from: start.pos + 1, to: end } : null;
};

/** The more deeply indented lines that follow `line`. */
const indentRange = (state, line) => {
    const width = (text) => /^[ \t]*/.exec(text)[0].replace(/\t/g, ' '.repeat(state.tabSize)).length;
    if (!line.text.trim()) return null;
    const base = width(line.text);
    let last = null;
    for (let number = line.number + 1; number <= state.doc.lines; number++) {
        const next = state.doc.line(number);
        if (!next.text.trim()) continue;
        if (width(next.text) <= base) break;
        last = next;
    }
    return last && { from: line.to, to: last.to };
};

const commentRange = (state, line) => {
    const open = /^\s*\/\*/.exec(line.text);
    if (!open || line.text.includes('*/', open[0].length)) return null;
    for (let number = line.number + 1; number <= state.doc.lines; number++) {
        const next = state.doc.line(number);
        const end = next.text.indexOf('*/');
        if (end >= 0) return { from: line.to, to: next.from + end };
    }
    return null;
};

/** A run of two or more import lines, folded from its first line; open brackets continue a statement. */
const importRange = (state, line) => {
    const match = importLine.exec(line.text);
    if (!match) return null;
    for (let number = line.number - 1; number > 0; number--) {
        const text = state.doc.line(number).text;
        if (!text.trim()) continue;
        if (importLine.test(text) || /^\s*[)\]}].*\bfrom\b/.test(text)) return null;
        break;
    }
    let depth = 0;
    let last = line;
    for (let number = line.number; number <= state.doc.lines; number++) {
        const next = state.doc.line(number);
        if (!depth && next.text.trim() && !importLine.test(next.text)) break;
        depth += (next.text.match(/[([{]/g)?.length ?? 0) - (next.text.match(/[)\]}]/g)?.length ?? 0);
        if (next.text.trim()) last = next;
    }
    const from = line.from + /^\s*\S+/.exec(line.text)[0].length;
    return last.number > line.number ? { from, to: last.to } : null;
};

/** The fold this module adds for the line at `from`; lezer languages keep their own block folding. */
export const foldRange = (state, from) => {
    const line = state.doc.lineAt(from);
    const found = commentRange(state, line) ?? importRange(state, line);
    if (found) return found;
    const used = state.facet(language);
    return !used || used instanceof StreamLanguage ? bracketRange(state, line) ?? indentRange(state, line) : null;
};

// Parse the whole document first, so far-away blocks fold too.
const parsed = (view) => ensureSyntaxTree(view.state, view.state.doc.length, 500);

const foldLines = (view, accept = () => true) => {
    parsed(view);
    const { state } = view;
    const effects = [];
    for (let number = 1; number <= state.doc.lines; number++) {
        const line = state.doc.line(number);
        const range = accept(line) && foldable(state, line.from, line.to);
        if (range) effects.push(foldEffect.of(range));
    }
    if (effects.length) view.dispatch({ effects });
    return effects.length > 0;
};

/** Collapses every block, nested ones included. */
export const collapseAll = (view) => foldLines(view);
export const collapseDocs = (view) => foldLines(view, (line) => /^\s*\/\*\*/.test(line.text));

const toggle = (view, range) => {
    let folded = false;
    foldedRanges(view.state).between(range.from, range.to, (from, to) => { folded ||= from === range.from && to === range.to; });
    view.dispatch({ effects: (folded ? unfoldEffect : foldEffect).of(range), selection: { anchor: range.from } });
    return true;
};

/** Ctrl+Shift+.: fold or unfold the innermost block around the cursor. */
export const foldBlock = (view) => {
    parsed(view);
    const { state } = view;
    const head = state.selection.main.head;
    for (let number = state.doc.lineAt(head).number; number > 0; number--) {
        const line = state.doc.line(number);
        const range = foldable(state, line.from, line.to);
        if (range && range.to >= head) return toggle(view, range);
    }
    return false;
};

/** Ctrl+.: fold the selected text, or the block around the cursor. */
export const foldSelection = (view) => {
    const { from, to, empty } = view.state.selection.main;
    return empty ? foldBlock(view) : toggle(view, { from, to });
};

const marker = (open) => {
    const span = document.createElement('span');
    span.className = open ? 'cm-fold-open' : 'cm-fold-closed';
    span.title = open ? 'Collapse' : 'Expand';
    span.textContent = open ? '⌄' : '›';
    return span;
};

export const foldMarkers = () => foldGutter({ markerDOM: marker });
export const folding = [codeFolding(), foldService.of((state, from) => foldRange(state, from))];
