/* Contract: JetBrains (IntelliJ) editor shortcuts on CodeMirror, plus ControlNow's line commands. */
import { EditorSelection, Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
    copyLineDown, cursorMatchingBracket, deleteLine, indentLess, indentMore, indentSelection,
    moveLineDown, moveLineUp, redo, toggleBlockComment, toggleComment, cursorLineBoundaryForward,
    insertNewlineAndIndent, deleteGroupBackward, deleteGroupForward, selectAll,
} from '@codemirror/commands';
import { foldCode, unfoldAll, unfoldCode } from '@codemirror/language';
import { gotoLine, openSearchPanel, selectNextOccurrence, selectSelectionMatches, findNext, findPrevious } from '@codemirror/search';
import { startCompletion } from '@codemirror/autocomplete';
import { gotoDefinition } from './goto.js';
import { showParameterInfo, symbolHost } from './hints.js';
import { collapseAll, foldBlock, foldSelection } from './fold.js';
import { expandRange } from './select.js';

// Ctrl+W history, so Ctrl+Shift+W shrinks back the way it grew.
const pushGrow = StateEffect.define();
const resetGrow = StateEffect.define();
export const growHistory = StateField.define({
    create: () => [],
    update(value, tr) {
        for (const effect of tr.effects) {
            if (effect.is(pushGrow)) return [...value, effect.value];
            if (effect.is(resetGrow)) return effect.value;
        }
        return tr.docChanged || (tr.selection && !tr.effects.length) ? [] : value;
    },
});

export const extendSelection = (view) => {
    const { state } = view;
    const language = state.facet(symbolHost).language();
    let grown = false;
    const ranges = state.selection.ranges.map((range) => {
        const next = expandRange(state, range, language);
        grown ||= Boolean(next);
        return next ?? range;
    });
    if (grown) view.dispatch({ selection: EditorSelection.create(ranges, state.selection.mainIndex), effects: pushGrow.of(state.selection), scrollIntoView: true });
    return true;
};

const shrinkSelection = (view) => {
    const history = view.state.field(growHistory);
    if (!history.length) return false;
    view.dispatch({ selection: history.at(-1), effects: resetGrow.of(history.slice(0, -1)) });
    return true;
};

// Where `key` stays lowercase under Shift, CodeMirror would match Ctrl+W first: take Ctrl+Shift+W by its physical key.
export const shrinkKey = Prec.high(EditorView.domEventHandlers({ keydown: (event, view) => {
    if (event.code !== 'KeyW' || !event.shiftKey || !(event.ctrlKey || event.metaKey) || event.altKey) return false;
    event.preventDefault();
    shrinkSelection(view);
    return true;
} }));

/** Ctrl+D: duplicate the selection, or the line when nothing is selected. */
export const duplicate = (view) => {
    const { state } = view;
    if (state.readOnly) return false;
    if (state.selection.ranges.every((range) => range.empty)) return copyLineDown(view);
    view.dispatch(state.changeByRange((range) => {
        if (range.empty) return { range };
        const text = state.sliceDoc(range.from, range.to);
        return { changes: { from: range.to, insert: text }, range: EditorSelection.range(range.to, range.to + text.length) };
    }), { userEvent: 'input.copyline' });
    return true;
};

/** Ctrl+Shift+J: join the next line onto this one. */
export const joinLines = (view) => {
    const { state } = view;
    if (state.readOnly) return false;
    const changes = [];
    for (const range of state.selection.ranges) {
        const first = state.doc.lineAt(range.from);
        const last = state.doc.lineAt(range.to);
        for (let number = first.number; number <= Math.max(first.number, last.number - (range.empty ? 0 : 1)) && number < state.doc.lines; number++) {
            const line = state.doc.line(number);
            const next = state.doc.line(number + 1);
            const indent = /^\s*/.exec(next.text)[0].length;
            changes.push({ from: line.to - (/\s*$/.exec(line.text)[0].length), to: next.from + indent, insert: line.text.trim() && next.text.trim() ? ' ' : '' });
        }
    }
    if (!changes.length) return false;
    view.dispatch({ changes, userEvent: 'input' });
    return true;
};

/** Ctrl+Shift+U: toggle the case of the selection or the word at the cursor. */
export const toggleCase = (view) => {
    if (view.state.readOnly) return false;
    view.dispatch(view.state.changeByRange((range) => {
        const target = range.empty ? view.state.wordAt(range.head) ?? range : range;
        const text = view.state.sliceDoc(target.from, target.to);
        const insert = text === text.toUpperCase() ? text.toLowerCase() : text.toUpperCase();
        return { changes: { from: target.from, to: target.to, insert }, range: EditorSelection.range(target.from, target.to) };
    }), { userEvent: 'input' });
    return true;
};

/** Shift+Enter / Ctrl+Alt+Enter: start a new line below or above without splitting this one. */
const lineBelow = (view) => cursorLineBoundaryForward(view) && insertNewlineAndIndent(view);
const lineAbove = (view) => {
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    view.dispatch({ changes: { from: line.from, insert: '\n' }, selection: { anchor: line.from } });
    return indentSelection(view);
};

/** Ctrl+Shift+Enter: complete the statement: a `;` where the language uses one, then a new line. */
const completeStatement = (view) => {
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    const text = line.text.trimEnd();
    const semi = /\.(js|ts|jsx|tsx|java|c|cpp|cs|php|rs|go|kt|swift|dart|scala)$/i.test(view.dom.dataset.path ?? '') &&
        text && !/[;{}:,(]$/.test(text) && !/^\s*(\/\/|#|\*)/.test(text);
    if (semi) view.dispatch({ changes: { from: line.from + text.length, to: line.to, insert: ';' } });
    return lineBelow(view);
};

/** Alt+Shift+J: drop the last added occurrence. */
const unselectOccurrence = (view) => {
    const { ranges } = view.state.selection;
    if (ranges.length < 2) return false;
    view.dispatch({ selection: EditorSelection.create(ranges.slice(0, -1), ranges.length - 2) });
    return true;
};

const reformat = (view) => {
    const { state } = view;
    if (state.selection.ranges.every((range) => range.empty)) view.dispatch({ selection: { anchor: 0, head: state.doc.length } });
    indentSelection(view);
    view.dispatch({ selection: state.selection });
    return true;
};

const openReplace = (view) => {
    openSearchPanel(view);
    queueMicrotask(() => view.dom.querySelector('.cm-search [name=replace]')?.focus());
    return true;
};

export const jetbrainsKeymap = [
    { key: 'Mod-b', run: gotoDefinition, preventDefault: true },
    { key: 'Mod-p', run: showParameterInfo, preventDefault: true },
    { key: 'Mod-y', run: deleteLine, preventDefault: true },
    { key: 'Shift-Delete', run: deleteLine },
    { key: 'Mod-d', run: duplicate, preventDefault: true },
    { key: 'Mod-w', run: extendSelection, preventDefault: true },
    { key: 'Mod-Shift-w', run: shrinkSelection, preventDefault: true },
    { key: 'Alt-Shift-ArrowUp', run: moveLineUp },
    { key: 'Alt-Shift-ArrowDown', run: moveLineDown },
    { key: 'Mod-Shift-ArrowUp', run: moveLineUp },
    { key: 'Mod-Shift-ArrowDown', run: moveLineDown },
    { key: 'Ctrl-Alt-ArrowUp', run: moveLineUp },
    { key: 'Ctrl-Alt-ArrowDown', run: moveLineDown },
    { key: 'Mod-/', run: toggleComment },
    { key: 'Mod-Shift-/', run: toggleBlockComment },
    { key: 'Mod-f', run: openSearchPanel, scope: 'editor search-panel', preventDefault: true },
    { key: 'Mod-r', run: openReplace, scope: 'editor search-panel', preventDefault: true },
    { key: 'F3', run: findNext, shift: findPrevious, scope: 'editor search-panel', preventDefault: true },
    { key: 'Mod-g', run: gotoLine, preventDefault: true },
    { key: 'Alt-j', run: selectNextOccurrence, preventDefault: true },
    { key: 'Alt-Shift-j', run: unselectOccurrence, preventDefault: true },
    { key: 'Mod-Alt-Shift-j', run: selectSelectionMatches, preventDefault: true },
    { key: 'Mod-Shift-u', run: toggleCase, preventDefault: true },
    { key: 'Mod-Shift-j', run: joinLines, preventDefault: true },
    { key: 'Mod-Space', run: startCompletion },
    { key: 'Ctrl-Space', run: startCompletion },
    { key: 'Shift-Enter', run: lineBelow },
    { key: 'Mod-Alt-Enter', run: lineAbove },
    { key: 'Mod-Shift-Enter', run: completeStatement },
    { key: 'Mod-Shift-m', run: cursorMatchingBracket, preventDefault: true },
    { key: 'Mod-=', run: unfoldCode, preventDefault: true },
    { key: 'Mod--', run: foldCode, preventDefault: true },
    { key: 'Mod-Shift-=', run: unfoldAll, preventDefault: true },
    { key: 'Mod-Shift--', run: collapseAll, preventDefault: true },
    { key: 'Mod-.', run: foldSelection, preventDefault: true },
    { key: 'Mod-Shift-.', run: foldBlock, preventDefault: true },
    { key: 'Mod-Alt-l', run: reformat, preventDefault: true },
    { key: 'Ctrl-Alt-i', run: indentSelection, preventDefault: true },
    { key: 'Mod-Shift-z', run: redo, preventDefault: true },
    { key: 'Mod-Backspace', run: deleteGroupBackward },
    { key: 'Mod-Delete', run: deleteGroupForward },
    { key: 'Tab', run: indentMore, shift: indentLess },
    { key: 'Mod-a', run: selectAll },
];

/** Global (IDE) shortcuts, shown in the keymap reference and the action list. */
export const ideShortcuts = {
    searchEverywhere: 'Shift Shift',
    gotoFile: 'Ctrl+Shift+N',
    recentFiles: 'Ctrl+E',
    findAction: 'Ctrl+Shift+A',
    findInFiles: 'Ctrl+Shift+F',
    replaceInFiles: 'Ctrl+Shift+R',
    saveAll: 'Ctrl+S',
    closeTab: 'Ctrl+F4',
    previousTab: 'Alt+Left',
    nextTab: 'Alt+Right',
    project: 'Alt+1',
    commit: 'Ctrl+K',
    push: 'Ctrl+Shift+K',
    update: 'Ctrl+T',
    git: 'Alt+9',
    terminal: 'Alt+F12',
    settings: 'Ctrl+Alt+S',
    splitRight: 'Ctrl+\\',
    hideTools: 'Ctrl+Shift+F12',
    reload: 'Ctrl+Alt+Y',
    back: 'Ctrl+Alt+Left',
    forward: 'Ctrl+Alt+Right',
    newFile: 'Alt+Insert',
    branches: 'Ctrl+Shift+`',
};
