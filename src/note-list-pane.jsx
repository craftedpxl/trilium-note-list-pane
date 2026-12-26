// Note list pane 1.3.0
// Shows the current folder's notes between the tree and the open note. MIT license, see the project's README.
//
// Settings are the fields on this note. Leave a field empty to use the default. No code changes needed.
//
// What it can change: the pin button adds or removes the #top label on one note, and the select button
// lets you add or remove one plain label on the notes you ticked, or move them with Trilium's own dialog.
// Everything else only reads. It never contacts other websites, and pictures linked from them are not loaded.
// Width, sorting and preview choices are kept on this device, not in your notes.
//
// Search: words match titles, plus #label, #label=value, @2026-12, @25.12.2026, @today, @last7d.
// Put a minus in front to exclude, and "quotes" around a phrase.
// To turn it off, use the switch beside this note's title. To remove it, delete this note.
import {
    defineWidget, useActiveNoteContext, useTriliumEvent,
    useEffect, useRef, useState
} from "trilium:preact";
import { currentNote, getNote, searchForNotes, showError, triggerCommand } from "trilium:api";

const MIN_WIDTH = 200;
const MAX_WIDTH = 520;
const STRIP_WIDTH = 30;
const ROOM_FOR_NOTE = 380; // below this, the pane folds itself away
const PREVIEW_CHARS = 500;
const DEFAULT_VIEW = { sort: "date", lines: 2, pictures: true, progress: true }; // tags: on unless most rows show details
const TREE_COUNT = "data-nlp-count";
const NO_PREVIEW = { text: "", done: 0, tasks: 0 };

// Trilium's own label names. They change how Trilium behaves, so they are not listed as tags and cannot be added here.
const SYSTEM_LABELS = new Set(`
    action aiQuickAction ancestorDepth appCss appTheme appThemeBase archived autoReadOnlyDisabled baseSize
    beta bookmarkFolder bookmarkOpenMode bottom builtinWidget calendarRoot clipType clipperInbox collection
    color command cssClass customFont customRequestHandler customResourceProvider dateNote datePattern debug
    desktopOnly disableInclusion disableVersioning displayMode displayRelations docName docUrl electronOnly
    enableQuarterNote enableWeekNote endDate endTime excludeFromExport excludeFromLlm excludeFromNoteMap
    executeButton executeDescription executeTitle expanded fastSearch fullContentWidth geoShape geolocation
    growthFactor hideChildrenOverview hidePromotedAttributes hideRelations iconClass iconPack inbox
    includeArchived includeArchivedNotes indentWithTabs internalBookmark isCompleted isHidden
    keepCurrentHoisting keyboardShortcut language launcherType limit llmChatHome mapExcludeRelation
    mapIncludeRelation mapPosition mapRootNoteId mapShape mapType markdownSymbol maxNestingDepth
    mediaNotesPlayMode meetingRecording modifiedDate monthNote monthPattern newNotesOnTop
    notInStandalone oneNoteImportFailed oneNotePageId oneNoteSectionId orderBy orderDirection originalFileName
    pageAuthor pageDescription pageSize pageUrl printLandscape printMargins printPageSize printScale
    publishedDate quarterNote quarterPattern readOnly recurrence run runAtHour runOnInstance
    scriptInLauncherContent searchHome searchString sentFromSender serverOnly shareAlias shareCredentials
    shareDescription shareDisallowRobotIndexing shareExternal shareExternalLink shareHiddenFromTree
    shareHtmlLocation shareIndex shareLogoHeight shareLogoWidth shareOmitDefaultCss shareOpenGraphColor
    shareOpenGraphDomain shareOpenGraphImage shareOpenGraphURL shareRaw shareRoot shareRootLink snippet
    snippetDescription sortDirection sortFoldersFirst sortLocale sortNatural sorted sqlConsoleHome startDate
    startTime stateId subtreeHidden tabWidth template textSnippet textSnippetDescription titleTemplate top
    versioningLimit viewType vimMode webViewSrc weekNote weekPattern widget workspace workspaceCalendarRoot
    workspaceIconClass workspaceInbox workspaceLlmChatHome workspaceSearchHome workspaceTabBackgroundColor
    workspaceTemplate wrapLines yearNote yearPattern
`.trim().split(/\s+/));
const LABEL_NAME = /^[\p{L}\p{N}_]+$/u;
const OWN_PICTURE = /^(?:\.?\/)?api\/(images|attachments)\/([A-Za-z0-9_]+)\//;

const MONTH_FOLDER = /^\d{4}-\d{2}$/;
const DOTTED_TITLE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)(?:\s*[-–—:]\s*|\s+|$)/;
const ISO_TITLE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)(?:\s*[-–—:]\s*|\s+|$)/;

const CSS = `
#center-pane:has(> .custom-widgets .nlp) { position: relative; padding-left: var(--nlp-width, 0px); }
.nlp { position: absolute; inset: 0 auto 0 0; width: var(--nlp-width); display: flex; flex-direction: column;
    border-inline-end: 1px solid var(--main-border-color); color: var(--main-text-color); overflow: hidden; z-index: 1; }
.nlp button.nlp-icon { background: none; border: 0; color: var(--muted-text-color); padding: 4px; border-radius: 6px; line-height: 1; font-size: 1.15em; }
.nlp button.nlp-icon:hover { color: var(--main-text-color); background: var(--hover-item-background-color, rgba(128,128,128,.18)); }
.nlp-head { display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 10px; flex: none; }
.nlp-head a { flex: 1; min-width: 0; font-weight: 600; color: inherit; text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nlp-count { color: var(--muted-text-color); font-size: .85em; }
.nlp-list { flex: 1; overflow-y: auto; padding: 0 6px 12px; }
.nlp-group { padding: 12px 6px 4px; font-size: .78em; color: var(--muted-text-color); }
.nlp-item { position: relative; margin-bottom: 2px; }
.nlp a.nlp-row { display: flex; gap: 8px; padding: 7px 8px; border-radius: 8px; color: inherit; text-decoration: none; }
.nlp a.nlp-row:hover { background: var(--hover-item-background-color, rgba(128,128,128,.12)); }
.nlp a.nlp-row.active { background: rgba(128,128,128,.25); }
.nlp a.nlp-row.active :is(.nlp-text, .nlp-date, .nlp-place, .nlp-more, .nlp-details span) { color: color-mix(in srgb, var(--main-text-color) 88%, transparent); }
.nlp a.nlp-row:focus-visible { outline: 2px solid var(--main-text-color); outline-offset: -2px; }
.nlp-body { flex: 1; min-width: 0; }
.nlp-picture { flex: none; width: 54px; height: 54px; object-fit: cover; border-radius: 6px; align-self: center; background: rgba(128,128,128,.15); }
.nlp-place { font-size: .78em; margin-top: 3px; color: var(--muted-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nlp button.nlp-label { display: flex; width: 100%; justify-content: space-between; gap: 8px; padding: 6px 8px; border: 0; border-radius: 8px; background: none; color: inherit; font-size: .92em; text-align: start; }
.nlp button.nlp-label:hover { background: var(--hover-item-background-color, rgba(128,128,128,.12)); }
.nlp button.nlp-label:focus-visible { outline: 2px solid var(--main-text-color); outline-offset: -2px; }
.nlp button.nlp-label span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nlp-heading { flex: 1; min-width: 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nlp-title { font-size: .92em; font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
.nlp-text { font-size: .82em; line-height: 1.35; margin-top: 2px; color: var(--muted-text-color); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--nlp-lines, 2); overflow: hidden; overflow-wrap: anywhere; }
.nlp-details { display: flex; justify-content: space-between; gap: 8px; font-size: .85em; margin-top: 2px; }
.nlp-details span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted-text-color); }
.nlp-details b { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.nlp-date { display: flex; align-items: center; font-size: .78em; margin-top: 3px; color: var(--muted-text-color); }
.nlp-progress { display: inline-flex; align-items: center; gap: 5px; }
.nlp-progress::after { content: "•"; margin-inline-end: 5px; }
.nlp-progress .bx { font-size: 1.2em; }
.nlp-meter { width: 48px; height: 5px; border-radius: 3px; overflow: hidden; background: rgba(128,128,128,.35); }
.nlp-meter span { display: block; height: 100%; border-radius: 3px; background: currentColor; }
.nlp-tags { display: flex; align-items: center; gap: 5px; margin-top: 5px; font-size: .75em; line-height: 1.3; }
.nlp-tags-line { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; height: calc(1.3em + 6px); overflow: hidden; }
.nlp-tag { --tag: oklch(.72 .16 var(--nlp-hue)); box-sizing: border-box; max-width: 100%; height: calc(1.3em + 6px); padding: 2px 8px; border-radius: 99px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    border: 1px solid color-mix(in srgb, var(--tag) 45%, transparent); background: color-mix(in srgb, var(--tag) 13%, transparent); color: color-mix(in srgb, var(--tag) 35%, var(--main-text-color)); }
.nlp-row.active .nlp-tag { background: none; }
.nlp-row:not([role]) .nlp-tag:hover { border-color: var(--tag); }
.nlp-more { flex: none; color: var(--muted-text-color); }
.nlp .nlp-pin { position: absolute; top: 4px; inset-inline-end: 4px; padding: 4px; font-size: .95em; line-height: 1; color: var(--muted-text-color); }
.nlp button.nlp-pin { opacity: 0; background: var(--main-background-color); }
.nlp-item:hover button.nlp-pin, .nlp button.nlp-pin:focus-visible, .nlp button.nlp-pin.on { opacity: 1; }
.nlp-item:not(.has-picture) button.nlp-pin.on:not(:hover) { background: none; }
.nlp-item.has-picture .nlp-pin { background: var(--main-background-color); border-radius: 6px; }
.nlp-item.has-pin:not(.has-picture) .nlp-title { padding-inline-end: 20px; }
.nlp-search { flex: none; position: relative; padding: 0 8px 6px; }
.nlp-search input { width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid var(--main-border-color); background: var(--input-background-color, transparent); color: var(--main-text-color); font-size: .88em; }
.nlp-menu { position: absolute; z-index: 5; top: 38px; inset-inline-end: 8px; width: 184px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--main-border-color); background: var(--menu-background-color-no-backdrop, var(--menu-background-color, var(--main-background-color))); color: var(--menu-text-color, var(--main-text-color)); font-size: .88em; box-shadow: 0 6px 20px rgba(0,0,0,.35); }
.nlp-menu fieldset { border: 0; padding: 0; margin: 0 0 10px; }
.nlp-menu legend { font-size: .92em; float: none; margin: 0 0 4px; padding: 0; color: var(--muted-text-color); }
.nlp-menu label { display: flex; align-items: center; gap: 8px; padding: 3px 0; margin: 0; }
.nlp-menu select { width: 100%; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--main-border-color); background: var(--main-background-color); color: var(--main-text-color); }
.nlp-search { display: flex; gap: 4px; align-items: center; }
.nlp button.nlp-icon.on { color: var(--main-text-color); background: rgba(128,128,128,.25); }
.nlp a.nlp-row.picked { box-shadow: inset 0 0 0 1px var(--main-text-color); }
.nlp-tick { font-size: 1.1em; vertical-align: -1px; }
.nlp-bar { flex: none; border-top: 1px solid var(--main-border-color); padding: 8px 10px; font-size: .88em; }
.nlp-bar-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 6px; }
.nlp-bar-row:first-child { margin-top: 0; }
.nlp button.nlp-button { padding: 4px 9px; border-radius: 6px; border: 1px solid var(--main-border-color); background: none; color: var(--main-text-color); font-size: 1em; line-height: 1.3; }
.nlp button.nlp-button:hover:not(:disabled) { background: var(--hover-item-background-color, rgba(128,128,128,.18)); }
.nlp button.nlp-button:disabled { opacity: .45; }
.nlp-bar input { flex: 1; min-width: 90px; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--main-border-color); background: var(--input-background-color, transparent); color: var(--main-text-color); }
.nlp-empty { padding: 16px 10px; color: var(--muted-text-color); font-size: .9em; }
.nlp-grip { position: absolute; inset: 0 0 0 auto; width: 6px; cursor: col-resize; touch-action: none; }
.nlp-grip:hover, .nlp-grip.dragging { background: var(--main-border-color); }
.nlp.strip { align-items: center; padding-top: 8px; }
.fancytree-node[data-nlp-count]::after { content: attr(data-nlp-count); flex: none; margin-inline: 6px; opacity: .8; font-size: .8em; font-weight: 400; font-variant-numeric: tabular-nums; }
body.zen .nlp { display: none; }
body.zen #center-pane { padding-left: 0 !important; }
@media print { .nlp { display: none; } #center-pane { padding-left: 0 !important; } }
`;

const store = {
    get(key, fallback) { try { return localStorage.getItem(`noteListPane.${key}`) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(`noteListPane.${key}`, value); } catch { /* not saved */ } }
};

const appLanguage = () => document.documentElement.lang || navigator.language;

function dateFormat(locale, options) {
    try { return new Intl.DateTimeFormat(locale, options); } catch { return new Intl.DateTimeFormat(undefined, options); }
}

/** Reads the fields on this script's own note. */
function readSettings() {
    const text = (name) => (currentNote.getOwnedLabelValue(name) ?? "").trim().replace(/^#/, "");
    const on = (name) => text(name) === "true";
    let format = text("paneFormat") || navigator.language;
    try { Intl.getCanonicalLocales(format); } catch { format = navigator.language; }
    return {
        dateLabel: text("paneDateLabel"),
        dateLabelFirst: on("paneDateLabelFirst"),
        useCreationDate: on("paneUseCreationDate"),
        keepTitleDates: on("paneKeepTitleDates"),
        mergeMonths: on("paneMergeMonths"),
        treeCounts: on("paneTreeCounts"),
        rowLeft: text("paneRowLeft"),
        rowRight: text("paneRowRight"),
        rowUnit: text("paneRowUnit"),
        format,
        day: dateFormat(format, { year: "numeric", month: "numeric", day: "numeric" }),
        month: dateFormat(appLanguage(), { year: "numeric", month: "long" })
    };
}
let settings = readSettings();

function readView(folderId) {
    try { return { ...DEFAULT_VIEW, ...JSON.parse(store.get(`view.${folderId}`, "{}")) }; } catch { return DEFAULT_VIEW; }
}

async function request(method, url, body) {
    const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "x-csrf-token": window.glob?.csrfToken ?? "" },
        body: body && JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`Trilium answered ${response.status}`);
    return method === "GET" ? response.json() : null;
}

// Asked from the server each time, because the copy in the window can be a moment behind
const ownLabels = async (note, name) => (await request("GET", `api/notes/${note.noteId}/attributes`))
    .filter((a) => a.noteId === note.noteId && a.type === "label" && a.name === name);

/** Adds a plain label. Returns false, and changes nothing, if the note already has a label with that name. */
async function addLabel(note, name) {
    if ((await ownLabels(note, name)).length) return false;
    await request("PUT", `api/notes/${note.noteId}/set-attribute`, { type: "label", name, value: "" });
    return true;
}

/** Removes a plain label. A label that holds a value is left alone. */
async function removeLabel(note, name) {
    const labels = (await ownLabels(note, name)).filter((a) => !a.value);
    for (const label of labels) await request("DELETE", `api/notes/${note.noteId}/attributes/${label.attributeId}`);
    return labels.length > 0;
}

const setPinned = (note, pin) => pin ? addLabel(note, "top") : removeLabel(note, "top");

// Lower case without accents, so "bicak" finds "Bıçak"
const fold = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ı/g, "i");

function dayString(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateTest(text) {
    const last = text.match(/^last(\d{1,4})d$/);
    if (last) return (date) => date > dayString(Number(last[1])) && date <= dayString(0);
    if (text === "today") return (date) => date === dayString(0);
    if (text === "yesterday") return (date) => date === dayString(1);
    if (text === "thismonth") return (date) => date.startsWith(dayString(0).slice(0, 7));
    const day = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    const wanted = day ? `${day[3]}-${day[2].padStart(2, "0")}-${day[1].padStart(2, "0")}` : text;
    return (date) => date.startsWith(wanted);
}

/** Turns the search text into a test for one row. Every part has to match. */
function makeFilter(query) {
    const tests = [];
    for (const [, minus, body] of query.matchAll(/(?:^|\s)(-?)((?:"[^"]*"?|[^\s"])+)/g)) {
        const text = fold(body.replace(/"/g, ""));
        if (!text || text === "#" || text === "@") continue;
        let test;
        if (body[0] === "#") {
            const [name, ...rest] = text.slice(1).split("=");
            const value = rest.join("=");
            test = ({ note }) => note.getLabels().some((l) => rest.length
                ? fold(l.name) === name && fold(l.value ?? "").includes(value)
                : fold(l.name).startsWith(name) && !l.name.includes(":"));
        } else if (body[0] === "@") {
            const matches = dateTest(text.slice(1));
            test = ({ date }) => !!date && matches(date);
        } else {
            test = ({ note }) => fold(note.title).includes(text);
        }
        tests.push(minus ? (row) => !test(row) : test);
    }
    return tests.length ? (row) => tests.every((t) => t(row)) : null;
}

// noteId -> promise; cleared for a note when its content changes
const previews = new Map();
const modified = new Map();

const isMonth = (note) => settings.mergeMonths && MONTH_FOLDER.test(note.title);
const isBookmarked = (note) => note.getParentNoteIds().includes("_lbBookmarks");
const isPinned = (note) => note.isLabelTruthy("top") || isBookmarked(note);
const visibleChildren = async (note) => (await note.getChildNotes()).filter((n) => n && !n.isArchived);

/** The folder to list for the open note, as a path of note IDs. */
async function findFolder(note, notePath) {
    if (!note || note.noteId.startsWith("_")) return null;
    let path = (notePath || "").split("/").filter(Boolean);
    if (path.length < 2 || path.some((id) => id.startsWith("_"))) path = note.getBestNotePath();
    if (path.some((id) => id.startsWith("_"))) return null;
    if (!isMonth(note) && (await visibleChildren(note)).length) return path;
    while (path.length > 1) {
        path = path.slice(0, -1);
        const parent = await getNote(path[path.length - 1]);
        if (parent && !isMonth(parent)) return path;
    }
    return path;
}

/** The date at the start of a title, and the title without it. */
function splitTitle(title) {
    const iso = title.match(ISO_TITLE);
    const dotted = iso ? null : title.match(DOTTED_TITLE);
    const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : dotted ? [dotted[3], dotted[2], dotted[1]] : [];
    if (!y || +m < 1 || +m > 12 || +d < 1 || +d > 31) return { date: null, rest: title };
    return { date: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, rest: title.slice((iso ?? dotted)[0].length) || title };
}

/** The date in one of a note's labels, or null if the label is missing or holds something else. */
function labelDate(note, name) {
    const value = name && note.getOwnedLabelValue(name);
    return /^\d{4}-\d{2}-\d{2}/.test(value || "") ? value.slice(0, 10) : null;
}

/** The date a note gives itself: in its title, in the label chosen in the settings, or as a Trilium day note. */
function ownDate(note) {
    const inTitle = splitTitle(note.title).date;
    const inLabel = labelDate(note, settings.dateLabel);
    return (settings.dateLabelFirst ? inLabel ?? inTitle : inTitle ?? inLabel) ?? labelDate(note, "dateNote");
}

/** When Trilium created or last changed the note. */
function savedDate(note, field) {
    if (!modified.has(note.noteId)) modified.set(note.noteId, note.getMetadata().catch(() => ({})));
    return modified.get(note.noteId).then((m) => (m[field] ?? "").slice(0, 10));
}

/** The notes a folder lists, each once. With merged months, the notes inside month folders take the folders' place. */
async function notesIn(folder) {
    const found = new Map();
    const add = (note, month) => { if (!found.has(note.noteId)) found.set(note.noteId, { note, month }); };
    for (const child of await visibleChildren(folder)) {
        if (!isMonth(child)) { add(child); continue; }
        for (const inner of await visibleChildren(child)) add(inner, child);
    }
    return [...found.values()];
}

/**
 * Shows each folder's note count in Trilium's tree and keeps it up to date until the returned function is called.
 * The number is an attribute drawn by the style sheet, so nothing is added inside the tree's own elements.
 */
function countTree() {
    const pane = document.querySelector("#left-pane");
    if (!pane) return undefined;
    const counts = new Map();
    const count = async (id) => {
        const note = await getNote(id);
        // Saved searches would run, and Trilium already shows a number on hidden subtrees
        if (!note?.hasChildren() || note.type === "search" || note.isLabelTruthy("subtreeHidden")) return 0;
        return (await notesIn(note)).length;
    };
    let stopped = false;
    let frame;
    const update = () => {
        for (const el of pane.querySelectorAll(".fancytree-node")) {
            const id = el.closest("li")?.ftnode?.data?.noteId;
            if (!id || id.startsWith("_")) continue;
            if (!counts.has(id)) counts.set(id, count(id).catch(() => 0));
            counts.get(id).then((n) => {
                if (stopped) return;
                if (n) el.setAttribute(TREE_COUNT, n);
                else el.removeAttribute(TREE_COUNT);
            });
        }
    };
    const watcher = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); });
    watcher.observe(pane, { childList: true, subtree: true });
    update();
    return () => { stopped = true; cancelAnimationFrame(frame); watcher.disconnect(); };
}

const clearTree = () => document.querySelectorAll(`[${TREE_COUNT}]`).forEach((el) => el.removeAttribute(TREE_COUNT));

async function loadRows(folderPath, sort) {
    const folder = await getNote(folderPath[folderPath.length - 1]);
    if (!folder) return null;
    const found = (await notesIn(folder)).map(({ note, month }) => ({ note, path: [...folderPath, ...(month ? [month.noteId] : []), note.noteId].join("/") }));
    return { key: folder.noteId, folder, folderPath, rows: await addDetails(found, sort), sort };
}

/** Adds the date, the pin and the folder mark to each row, a few requests at a time. */
async function addDetails(found, sort) {
    const rows = [];
    for (let i = 0; i < found.length; i += 10) {
        rows.push(...await Promise.all(found.slice(i, i + 10).map(async (row) => {
            const isFolder = row.note.hasChildren();
            const own = sort === "edited" ? null : ownDate(row.note);
            const field = sort !== "edited" && settings.useCreationDate ? "dateCreated" : "dateModified";
            const date = own ?? (isFolder ? "" : await savedDate(row.note, field));
            return { ...row, isFolder, pinned: isPinned(row.note), date };
        })));
    }
    return rows;
}

const plainLabels = (note) => note.getOwnedLabels()
    .filter((l) => !l.value && !l.name.includes(":") && !SYSTEM_LABELS.has(l.name)).map((l) => l.name);

async function labelledNotes() {
    const notes = await searchForNotes("note.labelCount > 0");
    return notes.filter((n) => n && !n.noteId.startsWith("_") && !n.isArchived && n.noteId !== currentNote.noteId);
}

async function loadLabels() {
    const counts = new Map();
    for (const note of await labelledNotes()) {
        for (const name of new Set(plainLabels(note))) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const labels = [...counts].map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { key: "labels", labels, rows: [] };
}

async function loadLabel(name, sort) {
    const found = [];
    for (const note of await labelledNotes()) {
        if (!plainLabels(note).includes(name)) continue;
        const path = note.getBestNotePath();
        if (path.some((id) => id.startsWith("_"))) continue;
        const parents = (await Promise.all(path.slice(1, -1).map((id) => getNote(id)))).filter((p) => p && !isMonth(p));
        found.push({ note, path: path.join("/"), place: parents.slice(-2).map((p) => p.title).join(" › ") });
    }
    return { key: `#${name}`, label: name, rows: await addDetails(found, sort), sort };
}

function groupRows(rows, sort) {
    const byTitle = (a, b) => shortTitle(a.note).localeCompare(shortTitle(b.note), undefined, { numeric: true });
    const notes = rows.filter((r) => !r.pinned && !r.isFolder)
        .sort(sort === "title" ? byTitle : (a, b) => b.date.localeCompare(a.date));
    const groups = [
        { name: "Pinned", rows: rows.filter((r) => r.pinned) },
        { name: "Folders", rows: rows.filter((r) => !r.pinned && r.isFolder) }
    ];
    for (const row of notes) {
        const name = sort === "title" ? "Notes" : monthName(row.date);
        if (groups[groups.length - 1].name !== name) groups.push({ name, rows: [] });
        groups[groups.length - 1].rows.push(row);
    }
    return groups.filter((g) => g.rows.length);
}

function monthName(date) {
    if (!date) return "No date";
    const [y, m] = date.split("-").map(Number);
    return settings.month.format(new Date(y, m - 1, 1));
}

function shortDate(date) {
    if (!date) return "";
    const [y, m, d] = date.split("-").map(Number);
    return settings.day.format(new Date(y, m - 1, d));
}

/** The title without its date. The date stays if the note's label gives a different one, so neither is hidden. */
function shortTitle(note) {
    const { date, rest } = splitTitle(note.title);
    return settings.keepTitleDates || (date && date !== ownDate(note)) ? note.title : rest;
}

/** The labels chosen in the settings for a row's left and right side, or null if the note has neither. */
function rowDetails(note) {
    const value = (name) => (name && note.getOwnedLabelValue(name)) || "";
    const left = value(settings.rowLeft);
    const right = value(settings.rowRight);
    return left || right ? { left, right: withUnit(right, value(settings.rowUnit)) } : null;
}

/** Numbers with a unit are formatted: a currency code such as EUR as money, anything else after the number. */
function withUnit(text, unit) {
    const amount = Number(text);
    if (!unit || !text.trim()) return text;
    if (!Number.isFinite(amount)) return `${text} ${unit}`;
    const whole = Number.isInteger(amount);
    if (/^[A-Z]{3}$/.test(unit)) {
        return amount.toLocaleString(settings.format, { style: "currency", currency: unit, ...(whole ? { minimumFractionDigits: 0 } : {}) });
    }
    return `${amount.toLocaleString(settings.format)} ${unit}`;
}

/** The address of a picture stored in Trilium. Only the kind and the ID come from the note, never the rest of the link. */
const pictureUrl = (kind, id) => kind === "images" ? `api/images/${id}/image` : `api/attachments/${id}/image/image`;

function findPicture(doc) {
    for (const img of doc.querySelectorAll("img")) {
        const match = img.getAttribute("src")?.match(OWN_PICTURE);
        if (match) return pictureUrl(match[1], match[2]);
    }
    return undefined;
}

function loadPreview(note) {
    if (!previews.has(note.noteId)) previews.set(note.noteId, readPreview(note).catch(() => NO_PREVIEW));
    return previews.get(note.noteId);
}

async function readPreview(note) {
    if (note.isProtected) return { ...NO_PREVIEW, text: "Protected note" };
    if (note.type === "image") return { ...NO_PREVIEW, picture: pictureUrl("images", note.noteId) };
    if (note.type !== "text" && note.type !== "code") return NO_PREVIEW;
    const content = (await note.getBlob())?.content ?? "";
    if (note.type === "code") return { ...NO_PREVIEW, text: content.slice(0, PREVIEW_CHARS) };
    const doc = new DOMParser().parseFromString(content, "text/html"); // inert: nothing in it runs or loads
    doc.querySelectorAll("script, style").forEach((el) => el.remove());
    let text = "";
    for (const el of doc.querySelectorAll("p, li")) {
        if (el.parentElement.closest("li, table")) continue;
        text += ` ${el.textContent}`;
        if (text.length > PREVIEW_CHARS) break;
    }
    const picture = findPicture(doc);
    const boxes = [...doc.querySelectorAll('.todo-list input[type="checkbox"]')];
    const done = boxes.filter((box) => box.hasAttribute("checked")).length;
    return { text: text.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS), done, tasks: boxes.length, picture };
}

/** A tag's colour comes from its name, so it is the same everywhere. */
function tagHue(name) {
    let hash = 2166136261;
    for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
    return ((hash >>> 0) % 24) * 15;
}

/** One line of tags. The ones that don't fit are cut off by the line's height and counted after it. */
function Tags({ names, onOpen }) {
    const line = useRef();
    const [cut, setCut] = useState(0);
    useEffect(() => {
        const el = line.current;
        const count = () => setCut([...el.children].filter((tag) => tag.offsetTop >= el.offsetTop + el.offsetHeight).length);
        const watcher = new ResizeObserver(count);
        watcher.observe(el);
        count();
        return () => watcher.disconnect();
    }, [names.join(" ")]);
    // Not buttons, because they sit inside the row's link. "Browse labels" does the same from the keyboard.
    const open = (name) => onOpen && ((e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        e.stopPropagation();
        onOpen(name);
    });
    return (
        <div className="nlp-tags">
            <div className="nlp-tags-line" ref={line}>
                {names.map((name) => <span key={name} className="nlp-tag" style={{ "--nlp-hue": tagHue(name) }} title={onOpen && `Show notes tagged ${name}`} onClick={open(name)}>{name}</span>)}
            </div>
            {cut > 0 && <span className="nlp-more" title={names.slice(-cut).join(", ")}>+{cut}</span>}
        </div>
    );
}

function Progress({ done, tasks }) {
    return (
        <span className="nlp-progress" role="img" aria-label={`${done} of ${tasks} tasks done`}>
            <span className={`bx ${done === tasks ? "bxs-checkbox-checked" : "bx-checkbox-checked"}`} />
            <span className="nlp-meter"><span style={{ width: `${100 * done / tasks}%` }} /></span>
            {done}/{tasks}
        </span>
    );
}

function Row({ row, active, version, view, tags, label, tabbable, onPin, picked, onPick, onTag }) {
    const ref = useRef();
    const [seen, setSeen] = useState(false);
    const [info, setInfo] = useState(NO_PREVIEW);
    const [broken, setBroken] = useState(null);
    const { note } = row;

    useEffect(() => {
        const watcher = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); watcher.disconnect(); } }, { rootMargin: "200px" });
        watcher.observe(ref.current);
        return () => watcher.disconnect();
    }, []);
    useEffect(() => {
        if (!seen) return;
        let current = true;
        loadPreview(note).then((t) => { if (current) setInfo(t); });
        return () => { current = false; };
    }, [seen, note.noteId, version]);
    useEffect(() => { if (active) ref.current.scrollIntoView({ block: "nearest" }); }, [active]);

    const color = note.getOwnedLabelValue("color");
    const count = row.isFolder ? note.getChildNoteIds().length : 0;
    const details = rowDetails(note);
    const names = tags ? [...new Set(plainLabels(note))].filter((name) => name !== label) : [];
    const ownPin = note.getOwnedLabel("top");
    const fixedPin = row.pinned && !(ownPin && note.isLabelTruthy("top"));
    const picture = view.pictures && info.picture && info.picture !== broken ? info.picture : null;
    const choosing = picked !== null;
    const click = choosing ? (e) => { e.preventDefault(); e.stopPropagation(); onPick(row, e.shiftKey); } : undefined;
    return (
        <div className={`nlp-item${row.pinned ? " has-pin" : ""}${picture ? " has-picture" : ""}`}>
            <a ref={ref} href={`#${row.path}`} tabIndex={tabbable ? 0 : -1} className={`nlp-row nlp-nav no-tooltip-preview${active ? " active" : ""}${picked ? " picked" : ""}`}
                onClick={click} onDblClick={click && ((e) => { e.preventDefault(); e.stopPropagation(); })} data-note={note.noteId}
                role={choosing ? "checkbox" : undefined} aria-checked={choosing ? String(picked) : undefined} aria-current={active ? "true" : undefined}>
                <div className="nlp-body">
                    <div className="nlp-title">{choosing && <span className={`nlp-tick bx ${picked ? "bxs-checkbox-checked" : "bx-checkbox"}`} />} <span className={`tn-icon ${note.getIcon()}`} style={color ? { color } : undefined} /> {shortTitle(note)}</div>
                    {details && <div className="nlp-details"><span>{details.left}</span>{details.right && <b>{details.right}</b>}</div>}
                    {!details && view.lines > 0 && info.text && <div className="nlp-text">{info.text}</div>}
                    {names.length > 0 && (seen ? <Tags names={names} onOpen={choosing ? undefined : onTag} /> : <div className="nlp-tags"><div className="nlp-tags-line" /></div>)}
                    <div className="nlp-date">
                        {view.progress && info.tasks > 0 && <Progress done={info.done} tasks={info.tasks} />}
                        {row.isFolder ? `${count} ${count === 1 ? "note" : "notes"}` : shortDate(row.date)}
                    </div>
                    {row.place && <div className="nlp-place">{row.place}</div>}
                </div>
                {picture && <img className="nlp-picture" src={picture} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(picture)} />}
            </a>
            {choosing ? null : fixedPin
                ? <span className="nlp-pin bx bx-bookmark" title={isBookmarked(note) ? "Pinned because it is bookmarked" : "Pinned by an inherited label"} />
                : <button className={`nlp-icon nlp-pin bx ${row.pinned ? "bxs-pin on" : "bx-pin"}`} tabIndex={tabbable ? 0 : -1}
                    title={row.pinned ? "Unpin" : "Pin to top"} aria-label={`${row.pinned ? "Unpin" : "Pin"} ${shortTitle(note)}`}
                    onClick={() => onPin(note, !row.pinned)} />}
        </div>
    );
}

function ViewMenu({ view, tags, onChange, onClose }) {
    const ref = useRef();
    useEffect(() => {
        ref.current.querySelector("input:checked")?.focus();
        const outside = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.(".nlp-menu-button")) onClose(); };
        document.addEventListener("pointerdown", outside, true);
        return () => document.removeEventListener("pointerdown", outside, true);
    }, []);
    return (
        <div ref={ref} className="nlp-menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(true); } }}>
            <fieldset>
                <legend>Sort by</legend>
                {[["date", "Date, newest first"], ["edited", "Last edited"], ["title", "Title"]].map(([value, name]) => (
                    <label key={value}><input type="radio" name="nlp-sort" checked={view.sort === value} onChange={() => onChange({ ...view, sort: value })} /> {name}</label>
                ))}
            </fieldset>
            <label style={{ display: "block" }}>Preview lines
                <select value={String(view.lines)} onChange={(e) => onChange({ ...view, lines: Number(e.currentTarget.value) })}>
                    {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={String(n)}>{n === 0 ? "None" : n}</option>)}
                </select>
            </label>
            <div style={{ marginTop: "8px" }}>
                {[["pictures", "Show pictures", view.pictures], ["tags", "Show tags", tags], ["progress", "Show progress", view.progress]].map(([key, name, on]) => (
                    <label key={key}><input type="checkbox" checked={on} onChange={(e) => onChange({ ...view, [key]: e.currentTarget.checked })} /> {name}</label>
                ))}
            </div>
        </div>
    );
}

/** The bar under the list while notes are being selected. */
function SelectionBar({ picked, hiddenCount, allShown, onAll, onMove, onDone }) {
    const [name, setName] = useState("");
    const [known, setKnown] = useState({ tags: [], valued: new Set() });
    const [working, setWorking] = useState(false);
    const [result, setResult] = useState(null);
    const count = picked.length;

    useEffect(() => {
        let current = true;
        labelledNotes().then((notes) => {
            const tags = new Set();
            const valued = new Set();
            for (const note of notes) {
                plainLabels(note).forEach((n) => tags.add(n));
                note.getOwnedLabels().forEach((l) => { if (l.value) valued.add(l.name); });
            }
            if (current) setKnown({ tags: [...tags].sort((a, b) => a.localeCompare(b)), valued });
        }).catch(() => {});
        return () => { current = false; };
    }, []);

    const label = name.trim().replace(/^#/, "");
    const problem = !label ? ""
        : !LABEL_NAME.test(label) ? "Use letters, numbers and _ only."
        : SYSTEM_LABELS.has(label) ? `Trilium uses #${label} itself, so it can't be used as a tag here.`
        : known.valued.has(label) ? `#${label} holds a value on some notes, so it can't be used as a tag here.` : "";

    const run = async (notes, labelName, add, undoing) => {
        setWorking(true);
        setResult(null);
        const changed = [];
        let failed = 0;
        for (const note of notes) {
            try { if (await (add ? addLabel : removeLabel)(note, labelName)) changed.push(note); } catch (e) { console.error("Note list pane:", e); failed++; }
        }
        const same = notes.length - changed.length - failed;
        const text = [
            `${undoing ? "Undone: " : ""}#${labelName} ${add ? "added to" : "removed from"} ${changed.length} ${changed.length === 1 ? "note" : "notes"}.`,
            same && !undoing ? `${same} ${add ? "already had" : "didn't have"} it.` : "",
            failed ? `${failed} failed.` : ""
        ].filter(Boolean).join(" ");
        setResult({ text, undo: !undoing && changed.length ? () => run(changed, labelName, !add, true) : null });
        setWorking(false);
    };
    const notes = picked.map((r) => r.note);
    const ready = count > 0 && label && !problem && !working;

    return (
        <div className="nlp-bar" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onDone(); } }}>
            <div className="nlp-bar-row">
                <span style={{ flex: 1 }} aria-live="polite">{count} selected{hiddenCount ? ` (${hiddenCount} not shown)` : ""}</span>
                <button className="nlp-button" onClick={onAll}>{allShown ? "Select none" : "Select all"}</button>
            </div>
            <div className="nlp-bar-row">
                <input type="text" value={name} list="nlp-known-labels" placeholder="Label" aria-label="Label" spellcheck={false} onInput={(e) => setName(e.currentTarget.value)} />
                <datalist id="nlp-known-labels">{known.tags.map((t) => <option key={t} value={t} />)}</datalist>
                <button className="nlp-button" disabled={!ready} onClick={() => run(notes, label, true)}>Add</button>
                <button className="nlp-button" disabled={!ready} onClick={() => run(notes, label, false)}>Remove</button>
            </div>
            {(problem || working || result) && <div className="nlp-bar-row" role="status">
                <span>{problem || (working ? "Working…" : result.text)}</span>
                {!problem && !working && result?.undo && <button className="nlp-button" onClick={result.undo}>Undo</button>}
            </div>}
            <div className="nlp-bar-row">
                <button className="nlp-button" disabled={!count || working} onClick={onMove}>Move to…</button>
                <span style={{ flex: 1 }} />
                <button className="nlp-button" onClick={onDone}>Done</button>
            </div>
        </div>
    );
}

function NoteListPane() {
    const { note, notePath } = useActiveNoteContext();
    const [data, setData] = useState(null);
    const [version, setVersion] = useState(0);
    const [width, setWidth] = useState(() => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Number(store.get("width", 290)) || 290)));
    const [hidden, setHidden] = useState(() => store.get("hidden", "false") === "true");
    const [narrow, setNarrow] = useState(false);
    const [forced, setForced] = useState(false);
    const [query, setQuery] = useState("");
    const [menu, setMenu] = useState(false);
    const [browse, setBrowse] = useState(null); // null: follow the open note, "": all labels, "name": one label
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [view, setView] = useState(DEFAULT_VIEW);
    const [picks, setPicks] = useState(null); // null: not selecting, otherwise a set of note IDs
    const lastPick = useRef();
    const root = useRef();
    const list = useRef();
    const search = useRef();
    const release = useRef();
    const folderId = useRef();
    const timer = useRef();

    useEffect(() => {
        let current = true;
        (async () => {
            let id, load;
            settings = readSettings();
            if (browse === null) {
                const path = await findFolder(note, notePath);
                id = path?.[path.length - 1];
                load = (sort) => path && loadRows(path, sort);
            } else {
                id = browse ? `#${browse}` : "labels";
                load = (sort) => browse ? loadLabel(browse, sort) : loadLabels();
            }
            if (!current) return;
            if (id !== folderId.current && browse !== null) setBusy(true);
            const nextView = id ? readView(id) : DEFAULT_VIEW;
            const next = await load(nextView.sort);
            if (!current) return;
            if (id !== folderId.current) { folderId.current = id; setQuery(""); setMenu(false); setPicks(null); }
            setView(nextView);
            setData(next || null);
            setBusy(false);
            setFailed(false);
        })().catch((e) => { console.error("Note list pane:", e); if (current) { setData(null); setBusy(false); setFailed(true); } });
        return () => { current = false; };
    }, [browse === null ? note?.noteId : null, browse === null ? notePath : null, browse, version]);

    useTriliumEvent("entitiesReloaded", ({ loadResults }) => {
        for (const id of new Set([...previews.keys(), ...modified.keys()])) {
            if (loadResults.isNoteReloaded(id) || loadResults.isNoteContentReloaded(id)) { previews.delete(id); modified.delete(id); }
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setVersion((v) => v + 1), 400);
    });
    useEffect(() => () => clearTimeout(timer.current), []);

    useEffect(() => {
        settings = readSettings();
        if (settings.treeCounts) return countTree();
        clearTree();
    }, [version]);
    useEffect(() => clearTree, []);

    const strip = hidden || (narrow && !forced);
    const center = () => root.current?.closest("#center-pane");
    useEffect(() => {
        const el = center();
        if (!el) return;
        let frame;
        const check = () => {
            const small = el.clientWidth > 0 && el.clientWidth < width + ROOM_FOR_NOTE;
            setNarrow(small);
            if (!small) setForced(false);
        };
        const watcher = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(check); });
        watcher.observe(el);
        check();
        return () => { cancelAnimationFrame(frame); watcher.disconnect(); };
    }, [width]);
    useEffect(() => {
        const el = center();
        el?.style.setProperty("--nlp-width", `${strip ? STRIP_WIDTH : width}px`);
        return () => el?.style.removeProperty("--nlp-width");
    }, [strip, width]);

    const hide = () => { setHidden(true); setForced(false); store.set("hidden", "true"); };
    const show = () => { setHidden(false); setForced(narrow); store.set("hidden", "false"); };

    const drag = (e) => {
        const grip = e.currentTarget;
        const start = e.clientX - width;
        let last = width;
        grip.setPointerCapture(e.pointerId);
        grip.classList.add("dragging");
        const move = (m) => { last = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, m.clientX - start)); setWidth(last); };
        const stop = () => {
            grip.classList.remove("dragging");
            grip.removeEventListener("pointermove", move);
            grip.removeEventListener("lostpointercapture", stop);
            store.set("width", Math.round(last));
        };
        grip.addEventListener("pointermove", move);
        grip.addEventListener("lostpointercapture", stop);
    };

    const changeView = (next) => {
        store.set(`view.${folderId.current}`, JSON.stringify(next));
        setView(next);
        if (next.sort !== view.sort) setVersion((v) => v + 1);
    };
    const pin = (target, on) => setPinned(target, on).catch((e) => showError(`Could not change the pin: ${e.message}`));

    const openLabels = (name) => { setBrowse(name); setQuery(""); setMenu(false); search.current?.focus(); };
    const labels = data?.labels?.filter((l) => fold(l.name).includes(fold(query.replace(/^#/, "").trim())));

    const filter = data?.labels ? null : makeFilter(query);
    const shown = data ? (filter ? data.rows.filter(filter) : data.rows) : [];
    const groups = data ? groupRows(shown, data.sort) : [];
    const ordered = groups.flatMap((g) => g.rows.map((r) => r.note.noteId));
    // Rows that already show details, such as store and price, get no tags until they are switched on
    const detailed = data?.rows.filter((r) => rowDetails(r.note)).length ?? 0;
    const tags = view.tags ?? detailed * 2 <= (data?.rows.length ?? 0);
    const tabStop = ordered.includes(note?.noteId) ? note.noteId : ordered[0];

    // Only notes that are still in this list count as selected
    const picked = picks ? (data?.rows ?? []).filter((r) => picks.has(r.note.noteId)) : [];
    const allShown = ordered.length > 0 && ordered.every((id) => picks?.has(id));
    const startPicking = () => { lastPick.current = null; setPicks(new Set()); setMenu(false); };
    const pick = (row, range) => {
        const id = row.note.noteId;
        const next = new Set(picks);
        const from = range ? ordered.indexOf(lastPick.current) : -1;
        const to = ordered.indexOf(id);
        if (from >= 0 && to >= 0) ordered.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((x) => next.add(x));
        else if (next.has(id)) next.delete(id);
        else next.add(id);
        lastPick.current = id;
        setPicks(next);
    };
    const pickAll = () => {
        const next = new Set(picks);
        ordered.forEach((id) => allShown ? next.delete(id) : next.add(id));
        setPicks(next);
    };
    const move = () => {
        // The branch is the note's place in this folder; copies of the note elsewhere stay where they are
        const branchIds = picked.map((r) => {
            const parentId = r.path.split("/").at(-2);
            return r.note.getParentBranches().find((b) => b.parentNoteId === parentId)?.branchId;
        });
        if (branchIds.some((b) => !b)) { showError("Could not find the place of every selected note. Reload Trilium and try again."); return; }
        triggerCommand("moveBranchIdsTo", { branchIds });
    };

    const links = () => [...(list.current?.querySelectorAll(".nlp-nav") ?? [])];
    // Opening a note moves the cursor into its editor, so the next arrow or Enter would be typed into the note.
    // Keep the focus on the row until the note has settled, unless the mouse or Tab is used.
    const holdFocus = (href) => {
        release.current?.();
        const back = () => {
            if (root.current?.contains(document.activeElement)) return;
            links().find((a) => a.getAttribute("href") === href)?.focus({ preventScroll: true });
        };
        const onFocus = (e) => { if (!root.current?.contains(e.target)) back(); };
        const onKey = (e) => {
            if (e.key === "Tab") release.current?.();
            else if (!root.current?.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); back(); }
        };
        const onPointer = () => release.current?.();
        const checks = setInterval(back, 50);
        const end = setTimeout(() => release.current?.(), 1500);
        document.addEventListener("focusin", onFocus, true);
        window.addEventListener("keydown", onKey, true);
        window.addEventListener("pointerdown", onPointer, true);
        release.current = () => {
            release.current = null;
            clearInterval(checks);
            clearTimeout(end);
            document.removeEventListener("focusin", onFocus, true);
            window.removeEventListener("keydown", onKey, true);
            window.removeEventListener("pointerdown", onPointer, true);
        };
    };
    useEffect(() => () => release.current?.(), []);
    const listKeys = (e) => {
        if (picks) {
            const row = shown.find((r) => r.note.noteId === e.target.closest("[data-note]")?.dataset.note);
            const toggle = e.key === " " || e.key === "Enter";
            if (toggle && row) { e.preventDefault(); e.stopPropagation(); pick(row, e.shiftKey); return; }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setPicks(null); return; }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); e.stopPropagation(); pickAll(); return; }
        }
        if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
        if (e.key === "Escape") { search.current.focus(); setQuery(""); e.preventDefault(); return; }
        if (e.key === "Enter" && e.target.matches("a.nlp-row")) {
            holdFocus(e.target.getAttribute("href"));
            return;
        }
        const all = links();
        const at = all.indexOf(e.target.closest(".nlp-nav") ?? e.target.closest(".nlp-item")?.querySelector(".nlp-nav"));
        const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        if (to < 0) search.current.focus();
        else all[Math.min(to, all.length - 1)]?.focus();
    };
    const searchKeys = (e) => {
        if (e.isComposing) return;
        if (e.key === "Escape") {
            e.stopPropagation();
            if (query) setQuery("");
            else if (browse !== null) openLabels(browse ? "" : null);
        }
        else if (e.key === "ArrowDown" || e.key === "Enter") { e.preventDefault(); links()[0]?.focus(); }
    };

    const up = data?.folderPath?.length > 1 ? data.folderPath.slice(0, -1).join("/") : null;
    return (
        <div ref={root} className={`nlp${strip ? " strip" : ""}`} style={{ "--nlp-lines": view.lines }} role="navigation" aria-label="Note list">
            <style>{CSS}</style>
            {strip
                ? <button className="nlp-icon bx bx-chevrons-right" title="Show note list" aria-label="Show note list" onClick={show} />
                : <>
                    <div className="nlp-head">
                        {browse !== null && <button className="nlp-icon bx bx-left-arrow-alt" title={browse ? "All labels" : "Back to the folder"}
                            aria-label={browse ? "All labels" : "Back to the folder"} onClick={() => openLabels(browse ? "" : null)} />}
                        {browse !== null
                            ? <span className="nlp-heading" title={browse}>{browse ? `#${browse}` : "Labels"}</span>
                            : data?.folderPath
                                ? <a href={`#${data.folderPath.join("/")}`} className="no-tooltip-preview" title={data.folder.title}>{data.folder.title}</a>
                                : <span className="nlp-heading" />}
                        {data && !busy && <span className="nlp-count" aria-live="polite">{labels ? labels.length : filter ? `${shown.length} of ${data.rows.length}` : data.rows.length}</span>}
                        {browse === null && up && <a className="no-tooltip-preview" style={{ flex: "none" }} href={`#${up}`} title="Up one folder" aria-label="Up one folder"><span className="bx bx-up-arrow-alt" /></a>}
                        {browse === null
                            ? <button className="nlp-icon bx bx-purchase-tag" title="Browse labels" aria-label="Browse labels" onClick={() => openLabels("")} />
                            : <button className="nlp-icon bx bx-x" title="Back to the folder" aria-label="Back to the folder" onClick={() => openLabels(null)} />}
                        {!labels && <button className="nlp-icon nlp-menu-button bx bx-sort-down" title="Sorting and preview" aria-label="Sorting and preview" aria-expanded={menu} onClick={() => setMenu(!menu)} />}
                        <button className="nlp-icon bx bx-chevrons-left" title="Hide note list" aria-label="Hide note list" onClick={hide} />
                    </div>
                    {menu && <ViewMenu view={view} tags={tags} onChange={changeView} onClose={(back) => { setMenu(false); if (back) root.current.querySelector(".nlp-menu-button")?.focus(); }} />}
                    <div className="nlp-search">
                        <input ref={search} type="text" value={query} placeholder={labels ? "Search labels" : "Search this list"} aria-label="Search this list" spellcheck={false}
                            title={labels ? undefined : 'Words match titles. Also: #label=value, @2026-12, @last7d, -word'}
                            onInput={(e) => setQuery(e.currentTarget.value)} onKeyDown={searchKeys} />
                        {!labels && <button className={`nlp-icon bx bx-select-multiple${picks ? " on" : ""}`} title="Select notes" aria-label="Select notes" aria-pressed={!!picks} onClick={() => picks ? setPicks(null) : startPicking()} />}
                    </div>
                    <div className="nlp-list" ref={list} key={data?.key} onKeyDown={listKeys}>
                        {!busy && labels?.map((l, i) => (
                            <button key={l.name} className="nlp-label nlp-nav" tabIndex={i ? -1 : 0} onClick={() => openLabels(l.name)}>
                                <span># {l.name}</span><span className="nlp-count">{l.count}</span>
                            </button>
                        ))}
                        {!busy && groups.map((g) => (
                            <div key={g.name}>
                                <div className="nlp-group">{g.name}</div>
                                {g.rows.map((r) => <Row key={r.note.noteId} row={r} version={version} view={view} tags={tags} label={data.label} onPin={pin} onTag={openLabels}
                                    picked={picks ? picks.has(r.note.noteId) : null} onPick={pick}
                                    active={r.note.noteId === note?.noteId} tabbable={r.note.noteId === tabStop} />)}
                            </div>
                        ))}
                        {(busy || !(labels ?? shown).length) && <div className="nlp-empty">{busy ? "Loading…" : failed ? "This list could not be loaded." : query ? "Nothing matches this search." : browse === "" ? "No labels yet." : "No notes to list here."}</div>}
                    </div>
                    {picks && !labels && <SelectionBar picked={picked} hiddenCount={picked.filter((r) => !ordered.includes(r.note.noteId)).length}
                        allShown={allShown} onAll={pickAll} onMove={move} onDone={() => setPicks(null)} />}
                    <div className="nlp-grip" onPointerDown={drag} />
                </>}
        </div>
    );
}

export default defineWidget({
    parent: "center-pane",
    position: 1,
    render: () => <NoteListPane />
});
