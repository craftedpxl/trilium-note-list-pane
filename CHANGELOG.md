# Changelog

## 1.3.0

- New setting: show each folder's note count in Trilium's tree. It's off by default. If you update by replacing the code, the setting's checkbox won't appear, so add the label `#paneTreeCounts=true` to the **Note list pane** note instead.

## 1.2.0

- Tags: each row shows the note's plain labels in colour. Click one to list every note that has it.
- Checklist progress: a bar and a count such as `8/28` replace the number of open tasks.
- The sorting menu can switch tags and progress on or off for each folder. Tags start off in lists where most rows show details.

## 1.1.1

- The open note's row is readable in Trilium's dark theme, where it was light grey text on mid grey. Its preview text is also stronger in light themes.
- The sorting menu has a solid background, so the list no longer shows through it.

## 1.1.0

- New setting: the date label can win over a date in the title. A title keeps its own date in the list when the label gives a different one.

## 1.0.1

- Security: a crafted picture link in a note could make the pane request another address on the same Trilium server. Picture addresses are now rebuilt from the picture's ID alone.

## 1.0.0

First public version.

- Lists the current folder's notes between the tree and the open note, with previews, dates, pictures and open task counts.
- Search by title, label, label value and date.
- Sorting, preview lines and pictures, remembered for each folder.
- Pinned notes at the top.
- Browsing by label across all folders.
- Selecting several notes to add a label, remove a label, or move them.
- Settings as fields on the note.
