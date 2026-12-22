# Bookmark Switcher

A Chrome extension that keeps separate bookmark rows, such as Personal and Work, and switches the bookmarks bar between them.

![The popup before and after switching from Personal to Work. The yellow ribbon moves to the profile that is on the bookmarks bar.](screenshots/switch.png)

Click a profile and its bookmarks replace the ones on your bar. The yellow ribbon marks the one that is showing.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder (`bookmark-switcher`).
3. Pin Bookmark Switcher from the puzzle-piece menu.

If the bookmarks bar is hidden, show it with ⌘⇧B (Ctrl+Shift+B on Windows and Linux).

## Use

- Your current row becomes a profile called **Personal**.
- Click the toolbar icon, then a profile, to put its row on the bar. Changes you make to the bar belong to the profile that is showing.
- Alt+Shift+K (⌥⇧K on a Mac) moves to the next profile. Change it at `chrome://extensions/shortcuts`.
- To delete a profile and its bookmarks, click its trash icon in the popup. If it is showing, the first profile left in the list takes its place. Your last profile can't be deleted.
- To import, open the popup and click **Import bookmarks or manage profiles**, then choose a bookmarks HTML file. It can fill a new profile, or add to or replace an existing one.

![The import page, previewing the bookmarks in Work.html before adding them to a new profile called Work.](screenshots/import.png)

## Where bookmarks are kept

Rows that are not showing are ordinary bookmarks in **Other bookmarks / Bookmark Switcher profiles**, one folder per profile. Don't rename that folder or remove `(showing)` from a profile's folder; the extension finds profiles by those names.

- If Chrome syncs your bookmarks, switching changes the row on every synced computer.
- **Before uninstalling**, nothing needs exporting: hidden rows stay in that folder.
- Imported bookmarks show a generic icon until you first visit the site.

## Privacy

Everything stays in your browser. See the [privacy policy](PRIVACY.md).

## License

[MIT](LICENSE)
