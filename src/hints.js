/* Contract: parameter hints (Ctrl+P, and after `(` or `,`) and symbol-name completion, from the file's symbols and the host's `symbols()` provider. */
import { completeAnyWord } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { Facet, Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView, keymap, showTooltip, ViewPlugin } from '@codemirror/view';
import { parseSymbols } from './symbols.js';

/** Host input: { language: () => id, symbols: async () => [{ name, kind, signature }] }. */
export const symbolHost = Facet.define({ combine: (values) => values[0] ?? { language: () => '', symbols: null } });

const notCalls = new Set(['if', 'for', 'foreach', 'while', 'switch', 'catch', 'function', 'return', 'elseif', 'array', 'list']);

/** The call around `pos`: { name, open, index } (index = the current argument, 0-based), or null. */
export const callAt = (state, pos) => {
    const tree = syntaxTree(state);
    const from = Math.max(0, pos - 3000);
    const text = state.sliceDoc(from, pos);
    let depth = 0;
    let index = 0;
    for (let at = text.length - 1; at >= 0; at--) {
        const char = text[at];
        if (!'()[]{},;"\''.includes(char)) continue;
        const node = tree.resolveInner(from + at, 1);
        if (/string|comment/i.test(node.name) && node.from < from + at) { at = Math.max(0, node.from - from); continue; }
        if (char === '"' || char === "'") {
            // An unparsed string: jump to its opening quote.
            const open = text.lastIndexOf(char, at - 1);
            if (open >= 0) at = open;
        } else if (')]}'.includes(char)) depth++;
        else if (depth && '([{'.includes(char)) depth--;
        else if (depth) continue;
        else if (char === ',') index++;
        else if (char === ';') return null;
        else if (char === '[' || char === '{') index = 0;
        else if (char === '(') {
            const before = text.slice(0, at);
            const name = /([A-Za-z_$][\w$]*)\s*(?:::)?(?:<[\w\s,<>]*>)?\s*$/.exec(before);
            if (!name || notCalls.has(name[1]) || /\b(?:function|def|fn|func|fun)\s+$/.test(before.slice(0, name.index))) return null;
            return { name: name[1], open: from + at, index };
        }
    }
    return null;
};

/** Splits a signature around its parameter list: { head, params, tail }, or null. */
export const signatureParts = (signature, name = '') => {
    const open = signature.indexOf('(', Math.max(0, signature.indexOf(name)));
    if (open < 0) return null;
    const params = [];
    let depth = 0;
    let start = open + 1;
    let at = open + 1;
    for (; at < signature.length; at++) {
        const char = signature[at];
        if ('([{<'.includes(char)) depth++;
        else if (')]}'.includes(char) || (char === '>' && !'=-'.includes(signature[at - 1]))) {
            if (char === ')' && depth <= 0) break;
            depth--;
        } else if (char === ',' && !depth) { params.push(signature.slice(start, at).trim()); start = at + 1; }
    }
    const last = signature.slice(start, at).trim();
    if (last) params.push(last);
    return { head: signature.slice(0, open + 1), params, tail: signature.slice(at) };
};

const all = async (state) => {
    const { language, symbols } = state.facet(symbolHost);
    const local = parseSymbols(state.sliceDoc(0, state.doc.length), language());
    let remote = [];
    try { remote = (await symbols?.()) ?? []; } catch { /* the file's own symbols still work */ }
    return [...local, ...remote];
};

const setHint = StateEffect.define();

const hintDom = (call, signatures) => (view) => {
    const dom = document.createElement('div');
    dom.className = 'cm-param-hint';
    for (const signature of signatures) {
        const row = dom.appendChild(document.createElement('div'));
        const parts = signatureParts(signature, call.name);
        if (!parts) { row.textContent = signature; continue; }
        const params = parts.params.filter((param, i) => i || !/^&?(self|cls|mut self|&self)$/.test(param));
        const current = call.index < params.length ? call.index : params.findIndex((param) => /^\*|\.\.\./.test(param));
        row.append(parts.head);
        params.forEach((param, i) => {
            const node = document.createElement(i === current ? 'strong' : 'span');
            node.textContent = param;
            row.append(i ? ', ' : '', node);
        });
        row.append(parts.tail);
    }
    return { dom };
};

const tooltipFor = (call, signatures) => ({ pos: call.open, above: true, create: hintDom(call, signatures) });

const hint = StateField.define({
    create: () => null,
    update(value, tr) {
        for (const effect of tr.effects) if (effect.is(setHint)) return effect.value;
        if (!value || (!tr.docChanged && !tr.selection)) return value;
        const call = callAt(tr.state, tr.state.selection.main.head);
        if (!call || call.open !== tr.changes.mapPos(value.call.open)) return null;
        if (call.index === value.call.index && !tr.docChanged) return value;
        return { ...value, call, tooltip: tooltipFor(call, value.signatures) };
    },
    provide: (field) => showTooltip.from(field, (value) => value?.tooltip ?? null),
});

/** Ctrl+P: show the signatures of the call around the cursor. */
export const showParameterInfo = (view) => {
    const call = callAt(view.state, view.state.selection.main.head);
    if (!call) return false;
    all(view.state).then((symbols) => {
        if (!view.dom.isConnected) return;
        const now = callAt(view.state, view.state.selection.main.head);
        if (!now || now.name !== call.name) return;
        const signatures = [...new Set(symbols.filter((symbol) => symbol.name === now.name && /function|method/.test(symbol.kind)).map((symbol) => symbol.signature))].slice(0, 8);
        view.dispatch({ effects: setHint.of(signatures.length ? { call: now, signatures, tooltip: tooltipFor(now, signatures) } : null) });
    });
    return true;
};

const autoHint = ViewPlugin.fromClass(class {
    update(update) {
        if (!update.docChanged || !update.transactions.some((tr) => tr.isUserEvent('input'))) return;
        const head = update.state.selection.main.head;
        if (!/[(,]\s?$/.test(update.state.sliceDoc(Math.max(0, head - 2), head))) return;
        const { view } = update;
        queueMicrotask(() => showParameterInfo(view));
    }
});

// Ahead of the completion keymap, which would otherwise spend Escape on a query that shows nothing yet.
export const hintEscape = Prec.highest(keymap.of([{ key: 'Escape', run: (view) => {
    if (!view.state.field(hint, false) || view.dom.querySelector('.cm-tooltip-autocomplete')) return false;
    view.dispatch({ effects: setHint.of(null) });
    return true;
} }]));

export const parameterHints = [hint, autoHint, EditorView.domEventHandlers({ blur: (event, view) => { if (view.state.field(hint)) view.dispatch({ effects: setHint.of(null) }); } })];

const completionType = { class: 'class', interface: 'interface', trait: 'interface', enum: 'enum', struct: 'class', type: 'type', function: 'function', method: 'method', const: 'constant' };

// Both sources answer `null` synchronously when there is no word: a pending source would swallow Escape.
export const symbolSource = (context) => {
    const word = context.matchBefore(/[\w$]+/);
    return word || context.explicit ? symbolOptions(context, word) : null;
};

const symbolOptions = async (context, word) => {
    const seen = new Set();
    const options = [];
    for (const { name, kind, signature = '' } of await all(context.state)) {
        const key = `${name}\n${signature}`;
        if (seen.has(key)) continue;
        seen.add(key);
        options.push({ label: name, type: completionType[kind] ?? 'variable', detail: signature.length > 70 ? `${signature.slice(0, 70)}…` : signature, boost: 1 });
    }
    return { from: word?.from ?? context.pos, options, validFor: /^[\w$]*$/ };
};

/** Buffer words, without the ones the symbol list already offers. */
export const wordSource = (context) => {
    const result = completeAnyWord(context);
    return result && withoutSymbols(context, result);
};

const withoutSymbols = async (context, result) => {
    const names = new Set((await all(context.state)).map((symbol) => symbol.name));
    return { ...result, options: result.options.filter((option) => !names.has(option.label)) };
};
