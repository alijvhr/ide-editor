/* Contract: line bookmarks with an optional mnemonic (0-9, A-Z): a field that follows edits, its gutter and the toggle command; the host restores them with `initial` and persists through `onChange([{ line, mnemonic, text }])`. */
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView, GutterMarker, gutter } from '@codemirror/view';

const toggle = StateEffect.define();
const replace = StateEffect.define();

/** Positions (line starts, sorted, one per line) for [{ line, mnemonic }]. */
const place = (doc, list) => [...new Map(list.map(({ line, mnemonic = '' }) => {
    const pos = doc.line(Math.min(Math.max(1, line), doc.lines)).from;
    return [pos, { pos, mnemonic }];
})).values()].sort((a, b) => a.pos - b.pos);

const mapped = (value, tr) => {
    const before = tr.startState.doc;
    const removed = [];
    let rewritten = false;
    tr.changes.iterChanges((from, to) => {
        removed.push([from, to]);
        rewritten ||= from === 0 && to === before.length;
    });
    // A whole-document rewrite (reload, conflict resolution) keeps the line numbers.
    if (rewritten) return place(tr.newDoc, value.map(({ pos, mnemonic }) => ({ line: before.lineAt(pos).number, mnemonic })));
    const kept = value.filter(({ pos }) => {
        const line = before.lineAt(pos);
        return !removed.some(([from, to]) => to > from && ((from <= line.from && to > line.to) || (from < line.from && to >= line.to)));
    });
    return place(tr.newDoc, kept.map(({ pos, mnemonic }) => ({ line: tr.newDoc.lineAt(tr.changes.mapPos(pos, 1)).number, mnemonic })));
};

export const bookmarkField = StateField.define({
    create: () => [],
    update(value, tr) {
        let next = tr.docChanged ? mapped(value, tr) : value;
        for (const effect of tr.effects) {
            if (effect.is(replace)) next = place(tr.state.doc, effect.value);
            if (effect.is(toggle)) {
                const { line, mnemonic } = effect.value;
                const pos = tr.state.doc.line(line).from;
                const found = next.find((mark) => mark.pos === pos);
                const add = !found || (mnemonic && found.mnemonic !== mnemonic);
                next = next.filter((mark) => mark.pos !== pos && (!mnemonic || mark.mnemonic !== mnemonic));
                if (add) next = [...next, { pos, mnemonic }].sort((a, b) => a.pos - b.pos);
            }
        }
        return next;
    },
});

export const bookmarkList = (state) => (state.field(bookmarkField, false) ?? []).map(({ pos, mnemonic }) => {
    const line = state.doc.lineAt(pos);
    return { line: line.number, mnemonic, text: line.text.trim().slice(0, 200) };
});

/** Adds or removes the bookmark of the cursor's line (or of `line`); a mnemonic moves to that line. */
export const toggleBookmark = (view, mnemonic = '', line = view.state.doc.lineAt(view.state.selection.main.head).number) => {
    view.dispatch({ effects: toggle.of({ line, mnemonic }) });
    return true;
};

export const setBookmarks = (view, list) => view.dispatch({ effects: replace.of(list) });

class Flag extends GutterMarker {
    constructor(mnemonic) { super(); this.mnemonic = mnemonic; }
    eq(other) { return other.mnemonic === this.mnemonic; }
    toDOM() {
        const flag = document.createElement('span');
        flag.className = 'cm-bookmark';
        flag.title = this.mnemonic ? `Bookmark ${this.mnemonic}` : 'Bookmark';
        flag.textContent = this.mnemonic;
        return flag;
    }
}

const signature = (state) => bookmarkList(state).map((mark) => `${mark.line}:${mark.mnemonic}:${mark.text}`).join('\n');

export const bookmarks = ({ initial = [], onChange } = {}) => [
    bookmarkField.init((state) => place(state.doc, initial)),
    // Before the line numbers, as in JetBrains.
    Prec.high(gutter({
        class: 'cm-bookmarks',
        lineMarker: (view, block) => {
            const found = view.state.field(bookmarkField).find((mark) => mark.pos === block.from);
            return found ? new Flag(found.mnemonic) : null;
        },
        lineMarkerChange: (update) => update.startState.field(bookmarkField) !== update.state.field(bookmarkField),
        initialSpacer: () => new Flag(''),
        domEventHandlers: { mousedown: (view, block) => toggleBookmark(view, '', view.state.doc.lineAt(block.from).number) },
    })),
    EditorView.updateListener.of((update) => {
        // Restores are not reported back.
        if (update.transactions.some((tr) => tr.effects.some((effect) => effect.is(replace)))) return;
        if (update.startState.field(bookmarkField) === update.state.field(bookmarkField) && !update.docChanged) return;
        if (signature(update.startState) !== signature(update.state)) onChange?.(bookmarkList(update.state));
    }),
];
