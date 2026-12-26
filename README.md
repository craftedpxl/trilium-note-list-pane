# Note list pane for Trilium Notes

A pane between the tree and the open note that lists the notes in the current folder, with a preview, tags, a date, checklist progress and a picture for each one.

![The pane listing a folder of garden notes](docs/list.png)

It's a single script note. It needs no backend scripting and never contacts other websites. The idea comes from the Notebook Navigator plugin for Obsidian; this is separate code and isn't connected to that project.

## Install

1. Download `note-list-pane-1.3.0.zip` from the [latest release](https://github.com/craftedpxl/trilium-note-list-pane/releases/latest). Don't unzip it.
2. In Trilium, right-click the note you want to keep the script under, choose **Import into note**, and pick the zip.
3. Open the imported note, **Note list pane**. With safe import on, Trilium imports scripts switched off, so turn on the switch beside the title. Read the code first if you want to know what you're running.
4. Press Ctrl+R (Cmd+R on a Mac) to reload Trilium.

To turn the pane off, use the same switch and reload. To remove it, delete the note.

## Use

**Browsing.** Open a folder and its notes appear in the pane. Open a note and its folder stays listed. The arrow in the header goes up one folder. Drag the pane's right edge to resize it, or use the double arrow to fold it away. It also folds itself when the window is narrow.

**Sorting and previews.** The sort button sets the order, the number of preview lines, and whether pictures, tags and progress show. Each folder remembers its own choice on that device.

**Tags.** Each row shows the note's plain labels on one line, and `+2` stands for the ones that don't fit. Click a tag to list every note that has it. A tag's colour comes from its name, so it's the same everywhere. In lists where most rows show details, such as author and pages, tags start switched off.

**Checklist progress.** A note with to-do items shows a bar and a count, such as `8/28` for 8 finished tasks out of 28.

**Pinning.** Point at a row and click the pin to keep it at the top. This adds the `#top` label. Notes in Trilium's bookmarks are pinned too.

**Browsing labels.** The tag button lists every plain label with a count. Pick one to see its notes from all folders. Labels that hold a value, and names Trilium uses itself, are left out.

![The label list](docs/labels.png)

**Selecting several notes.** The button beside the search box turns on selection. Click rows to tick them, or Shift+click for a range. You can then add a label, remove a label, or move the notes with Trilium's own dialog. Label changes have an Undo button until your next change. Moves don't.

![Two selected notes and the actions under the list](docs/select.png)

### Search

| Type | To find |
| --- | --- |
| `beans wall` | titles with both words, ignoring accents |
| `"south wall"` | titles with that phrase |
| `#spring` | notes with a label that starts with `spring` |
| `#author=calvino` | notes whose `author` label contains `calvino` |
| `@2026-05` or `@14.05.2026` | notes from that month or day |
| `@today`, `@yesterday`, `@thismonth`, `@last7d` | recent notes |
| `-word`, `-#label` | everything except those |

### Keyboard

From the search box, ↓ moves into the list. ↑, ↓, Home and End move between rows, Enter opens a note, and Esc goes back to the search box. While selecting, Space or Enter ticks a row, Ctrl+A ticks everything shown, and Esc stops selecting.

## Settings

The settings are fields under **Promoted attributes** on the **Note list pane** note. They apply straight away, and an empty field uses the default.

| Field | What it does | Default |
| --- | --- | --- |
| Date label | The label that holds a note's date as `YYYY-MM-DD`, such as `finished` | none |
| Date label wins over a date in the title | Uses the date label first. If the title holds a different date, the list shows that title in full | off |
| Use creation date instead of last change | Used when a note has no date of its own | off |
| Keep dates in titles | Shows `2026-05-14 - Rain barrel` in full instead of `Rain barrel` | off |
| Merge folders named like 2026-12 | Lists the notes inside month folders as if they were in the parent folder | off |
| Show note counts in the tree | Puts a number beside each folder in Trilium's tree: the notes directly inside it, the same as at the top of the pane | off |
| Row detail left (label) | A label to show in each row, such as `author` | none |
| Row detail right (label) | A second label, on the right, such as `pages` | none |
| Unit for the right detail (label) | A label that holds the unit. A currency code such as `EUR` is shown as money | none |
| Date and number format | A language tag such as `de-DE` or `en-GB` | the app's |

A note's date comes from its title first (`2026-05-14` or `14.05.2026` at the start), then your date label (or the other way round, with the setting above), then Trilium's day-note label, then the date Trilium saved.

If a note has a row detail, it replaces the preview text. With `author`, `pages` and a unit label set, a list of books looks like this:

![Books with author and page count in each row](docs/row-details.png)

## What it changes

The pane only writes when you ask it to: pinning, adding or removing a label, and moving notes. It never edits a note's text. The width, sorting and preview choices are stored in the app on that device.

## Compatibility

Tested on the Trilium 0.108.1 desktop app for Windows, in light and dark themes and in split view. Listing, tags, checklist progress, note counts, search, sorting, label browsing and selecting have also been checked in Chrome against a Trilium 0.108.1 server. Moving, labelling and pinning notes from a browser haven't been tested, and neither have macOS, Linux or the mobile layout. The pane's text is in English only.

The note counts read Trilium's tree directly, because Trilium has no official way for a script to add to it. A Trilium update could make the counts disappear until this add-on is updated. The rest of the pane doesn't depend on them.

It depends on parts of Trilium that aren't a fixed interface, such as the page layout and the move dialog, so a Trilium update can break it. If that happens, turn the pane off with its switch.

## Update

Replace the code in your **Note list pane** note with `src/note-list-pane.jsx` from the new version, then reload. Your settings stay. If you import the new zip instead, delete the old note first, because two copies would draw two panes.

## Build

```
python scripts/build.py
```

This writes `dist/note-list-pane-<version>.zip` and needs only Python 3.9 or later. The version comes from the first line of the source and must have a section in `CHANGELOG.md`.

## License

[MIT](LICENSE)
