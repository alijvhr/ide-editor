# @alijvhr/ide-editor

The CodeMirror 6 code editor shared by [CodeNow](https://github.com/alijvhr/CodeNow) and [ControlNow](https://github.com/alijvhr/ControlNow). Plain ES modules, no framework; the host passes in its settings and project knowledge.

- 32 lazily loaded languages with keyword, snippet, buffer-word and project-symbol completion, parameter hints (`Ctrl+P`, or after `(` and `,`).
- JetBrains keys: `Ctrl+W` / `Ctrl+Shift+W` grow and shrink the selection from the word, `Ctrl+D`, `Ctrl+Y`, line moves, folding, bookmarks (`F11`, `Ctrl+F11`), and more.
- Doc block highlighting (PHPDoc, PHPStan/Psalm tags, JSDoc types), rainbow brackets, indent and bracket folding for stream languages, per-line right-to-left text.
- Go to definition (`Ctrl+click`, `Ctrl+B`) and translation keys (Laravel, JS i18n, Symfony) through host callbacks; pure helpers for symbols, code path, usages and rename.

## Use

Mount it as a git submodule at `packages/editor` and depend on it with `"@alijvhr/ide-editor": "file:packages/editor"`; install the CodeMirror packages listed in `peerDependencies`.

```js
import { createEditor } from '@alijvhr/ide-editor';
import '@alijvhr/ide-editor/style.css';

const editor = createEditor({
    parent, doc, path,                    // the path picks the language
    config: () => ({ dark, wordWrap, tabSize, indentWithTabs, lineNumbers, whitespace, keymap: 'jetbrains', assist: true, rainbowBrackets: true }),
    onChange: (update) => {},
    symbols: async () => [],              // [{ name, kind, signature }] of the project
    onDefinition: (name, { view, pos, local }) => {},
});
editor.reconfigure();                     // after a settings change
// editor: { view, language, setReadOnly, reconfigure, setLanguage, load, snapshot, destroy }
```

Colours come from CSS custom properties with fallbacks (`--editor-bg`, `--editor-fg`, `--doc-tag`, `--rainbow-1`…); see `src/editor.css`. The full option list is the comment on `createEditor` in `src/editor.js`.

## Test

`npm test` here, or the host's test run (`node --test "packages/*/src/*.test.js"`).
