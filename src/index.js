/* Contract: the public API of @alijvhr/ide-editor. Import `@alijvhr/ide-editor/style.css` with it. */
export { createEditor } from './editor.js';
export { themeFor } from './theme.js';
export { jetbrainsKeymap, ideShortcuts, growHistory, duplicate, joinLines, toggleCase, extendSelection } from './keymap.js';
export { languages, languageFor, loadLanguage, keywordSource, completeAnyWord } from './languages.js';
export { parseSymbols, definitionPattern } from './symbols.js';
export { gotoDefinition } from './goto.js';
export { showParameterInfo } from './hints.js';
export { identifierAt, findUsages, renameTarget, usagesInText, replaceInText } from './refactor.js';
export { codePath } from './breadcrumbs.js';
export { translationKeyAt, translationFiles, lookupKey, translationHover } from './i18n.js';
export { collapseAll, collapseDocs, foldBlock, foldSelection } from './fold.js';
export { bookmarks, bookmarkField, bookmarkList, toggleBookmark, setBookmarks } from './bookmarks.js';
