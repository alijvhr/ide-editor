/* Contract: the host-agnostic editor: settings come from `config()`, project knowledge from `symbols()` and `onDefinition`. */
import { Compartment, EditorState } from '@codemirror/state';
import {
    Decoration, EditorView, ViewPlugin, crosshairCursor, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter,
    highlightSpecialChars, highlightWhitespace, keymap, lineNumbers, rectangularSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyField, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldKeymap, indentOnInput, indentUnit } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { docBlocks } from './docblock.js';
import { foldMarkers, folding } from './fold.js';
import { rainbowBrackets } from './rainbow.js';
import { definitionHandler, goToDefinition } from './goto.js';
import { hintEscape, parameterHints, symbolHost, symbolSource, wordSource } from './hints.js';
import { growHistory, jetbrainsKeymap, shrinkKey } from './keymap.js';
import { keywordSource, languageFor, loadLanguage } from './languages.js';
import { themeFor } from './theme.js';

const defaults = { dark: false, wordWrap: false, tabSize: 4, indentWithTabs: false, lineNumbers: true, whitespace: false, keymap: 'jetbrains', assist: true, rainbowBrackets: false };

const configured = {
    theme: (s) => themeFor(s.dark),
    wrap: (s) => s.wordWrap ? EditorView.lineWrapping : [],
    indent: (s) => [EditorState.tabSize.of(s.tabSize), indentUnit.of(s.indentWithTabs ? '\t' : ' '.repeat(s.indentSize ?? s.tabSize))],
    numbers: (s) => s.lineNumbers ? [lineNumbers(), highlightActiveLineGutter(), foldMarkers()] : [foldMarkers()],
    rainbow: (s) => s.rainbowBrackets ? rainbowBrackets : [],
    whitespace: (s) => s.whitespace ? highlightWhitespace() : [],
    assist: (s) => s.assist ? [closeBrackets(), hintEscape, autocompletion({ activateOnTyping: true, maxRenderedOptions: 80 }), parameterHints] : [],
    keys: (s) => [s.keymap === 'jetbrains' ? shrinkKey : [], keymap.of([...(s.keymap === 'jetbrains' ? jetbrainsKeymap : [indentWithTab]), ...closeBracketsKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, ...defaultKeymap])],
};

// Each line takes its own base direction, so right-to-left lines read right-to-left.
const autoLine = Decoration.line({ attributes: { dir: 'auto' } });
const lineDirections = (view) => {
    const lines = [];
    for (const { from, to } of view.visibleRanges) {
        for (let pos = from; pos <= to;) {
            const line = view.state.doc.lineAt(pos);
            lines.push(autoLine.range(line.from));
            pos = line.to + 1;
        }
    }
    return Decoration.set(lines);
};
const perLineDirection = [EditorView.perLineTextDirection.of(true), ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = lineDirections(view); }
    update(update) { if (update.docChanged || update.viewportChanged) this.decorations = lineDirections(update.view); }
}, { decorations: (plugin) => plugin.decorations })];

/**
 * Creates an editor in `parent`; `path` picks the language.
 * config(): settings (see `defaults`; `assist: false` drops completion, bracket closing and hints; `indentSize` differs from `tabSize`); extensions: extra CodeMirror extensions; symbols(): async [{ name, kind, signature }] of the project;
 * onDefinition(name, { view, pos, local }); lineSeparator: e.g. '\r\n', then read text with `view.state.sliceDoc()`.
 * load({ doc, path, lineSeparator }) swaps the document with a fresh history; snapshot() is JSON that load({ path, snapshot }) restores
 * (text, line separator, undo history, selections, scroll), e.g. in another window.
 */
export const createEditor = ({ parent, doc = '', path = '', readOnly = false, onChange, config = () => ({}), extensions = [], symbols, onDefinition, lineSeparator }) => {
    const slots = Object.fromEntries([...Object.keys(configured), 'language', 'readOnly'].map((name) => [name, new Compartment()]));
    const current = () => ({ ...defaults, ...config() });
    let language = languageFor(path);
    let locked = Boolean(readOnly);
    const setup = (separator) => [
        ...Object.entries(configured).map(([name, build]) => slots[name].of(build(current()))),
        slots.language.of([]),
        slots.readOnly.of(EditorState.readOnly.of(locked)),
        separator ? EditorState.lineSeparator.of(separator) : [],
        symbolHost.of({ language: () => language.id, symbols }),
        onDefinition ? definitionHandler.of(onDefinition) : [],
        highlightSpecialChars(), history(), drawSelection(), dropCursor(), EditorState.allowMultipleSelections.of(true),
        indentOnInput(), bracketMatching(), rectangularSelection(), crosshairCursor(),
        highlightActiveLine(), highlightSelectionMatches(), search({ top: true }), growHistory,
        folding, docBlocks, goToDefinition, perLineDirection, extensions,
        EditorView.contentAttributes.of({ 'aria-label': `Editor: ${path}`, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
        EditorView.updateListener.of((update) => { if (update.docChanged || update.selectionSet) onChange?.(update); }),
    ];
    const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: setup(lineSeparator) }) });
    let destroyed = false;
    const handle = {
        view,
        get language() { return language; },
        setReadOnly: (value) => {
            locked = Boolean(value);
            view.dispatch({ effects: slots.readOnly.reconfigure(EditorState.readOnly.of(locked)) });
        },
        load: ({ doc: text = '', path: next = '', lineSeparator: separator, snapshot }) => {
            language = languageFor(next);
            const extensions = setup(snapshot ? snapshot.lineSeparator : separator);
            view.setState(snapshot ? EditorState.fromJSON(snapshot.state, { extensions }, { history: historyField })
                : EditorState.create({ doc: text, extensions }));
            if (snapshot) view.requestMeasure({ read: () => null, write: () => view.scrollDOM.scrollTo(snapshot.scroll.left, snapshot.scroll.top) });
            return handle.setLanguage(next);
        },
        snapshot: () => ({
            lineSeparator: view.state.facet(EditorState.lineSeparator),
            state: view.state.toJSON({ history: historyField }),
            scroll: { left: view.scrollDOM.scrollLeft, top: view.scrollDOM.scrollTop },
        }),
        reconfigure: () => view.dispatch({ effects: Object.entries(configured).map(([name, build]) => slots[name].reconfigure(build(current()))) }),
        setLanguage: (next) => {
            const chosen = languageFor(next);
            language = chosen;
            view.dom.dataset.path = next;
            return loadLanguage(chosen).then((support) => {
                if (destroyed || language !== chosen) return;
                const sources = [keywordSource(chosen), symbolSource, wordSource].map((autocomplete) => ({ autocomplete }));
                view.dispatch({ effects: slots.language.reconfigure([support, EditorState.languageData.of(() => sources)]) });
            }).catch(() => {});
        },
        destroy: () => { destroyed = true; view.destroy(); },
    };
    handle.setLanguage(path);
    return handle;
};
