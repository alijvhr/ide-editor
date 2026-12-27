/* Contract: JetBrains go to definition: Ctrl+hover underlines an identifier, Ctrl+click and Ctrl+B hand it to the host's `onDefinition`. */
import { Facet, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view';
import { symbolHost } from './hints.js';
import { parseSymbols } from './symbols.js';

export const definitionHandler = Facet.define({ combine: (values) => values[0] ?? null });

const identifierAt = (state, pos) => {
    const word = state.wordAt(pos);
    return word && /^[A-Za-z_$]/.test(state.sliceDoc(word.from, word.to)) ? word : null;
};

const lookup = (view, word) => {
    const handler = view.state.facet(definitionHandler);
    if (!handler || !word) return false;
    const name = view.state.sliceDoc(word.from, word.to);
    const local = parseSymbols(view.state.sliceDoc(0, view.state.doc.length), view.state.facet(symbolHost).language()).filter((symbol) => symbol.name === name);
    handler(name, { view, pos: word.from, local });
    return true;
};

/** Ctrl+B. */
export const gotoDefinition = (view) => lookup(view, identifierAt(view.state, view.state.selection.main.head));

// The identifier under the pointer itself, not merely the nearest one on the line.
const hovered = (view, event) => {
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    const word = pos === null ? null : identifierAt(view.state, pos);
    if (!word) return null;
    const a = view.coordsAtPos(word.from, 1);
    const b = view.coordsAtPos(word.to, -1);
    return a && b && event.clientX >= Math.min(a.left, b.left) - 1 && event.clientX <= Math.max(a.right, b.right) + 1 ? word : null;
};

const setLink = StateEffect.define();
const link = StateField.define({
    create: () => Decoration.none,
    update(value, tr) {
        for (const effect of tr.effects) {
            if (effect.is(setLink)) return effect.value ? Decoration.set(Decoration.mark({ class: 'cm-goto-link' }).range(effect.value.from, effect.value.to)) : Decoration.none;
        }
        return tr.docChanged ? Decoration.none : value;
    },
    provide: (field) => EditorView.decorations.from(field),
});

const show = (view, word) => {
    if (!word && !view.state.field(link).size) return;
    view.dispatch({ effects: setLink.of(word) });
};

const keys = ViewPlugin.fromClass(class {
    constructor(view) {
        this.release = (event) => { if (event.type === 'blur' || event.key === 'Control' || event.key === 'Meta') show(view, null); };
        addEventListener('keyup', this.release);
        addEventListener('blur', this.release);
    }
    destroy() {
        removeEventListener('keyup', this.release);
        removeEventListener('blur', this.release);
    }
});

const mouse = EditorView.domEventHandlers({
    mousemove: (event, view) => { show(view, view.state.facet(definitionHandler) && (event.ctrlKey || event.metaKey) ? hovered(view, event) : null); },
    mouseleave: (event, view) => { show(view, null); },
    mousedown: (event, view) => {
        if (event.button !== 0 || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || !view.state.facet(definitionHandler)) return false;
        const word = hovered(view, event);
        if (!word) return false;
        event.preventDefault();
        show(view, null);
        view.dispatch({ selection: { anchor: view.posAtCoords({ x: event.clientX, y: event.clientY }) } });
        return lookup(view, word);
    },
});

export const goToDefinition = [link, keys, mouse];
