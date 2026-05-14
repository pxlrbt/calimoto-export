# calimoto-export

Bulk-export your completed tours ("Gefahren") from [calimoto.com](https://calimoto.com) as GPX files. The site only supports exporting one tour at a time through the UI — this script automates the whole list.

Files land in your browser's Downloads folder, named `YYYY-MM-DD - {tour name}.gpx` using the date the tour was recorded.

## Usage

1. Log in at <https://calimoto.com/de/motorrad-routenplaner>.
2. Open **Meine Touren → Gefahren** and let the full list load.
3. Open **DevTools → Console** (⌥⌘J in Chrome).
4. Paste the contents of [`export-all-tours.js`](./export-all-tours.js) and press Enter.
5. When Chrome prompts to "Download multiple files", click **Allow**.

The console logs progress as each tour exports. With the default delays a full list of ~100 tours takes a couple of minutes.

## Options

The bottom of the script calls `exportAllRides()`. You can edit that line, or call it again from the console with options:

```js
exportAllRides({
  startIndex: 0,        // first tour index (0-based) — useful to resume
  endIndex: null,       // exclusive end; null = all
  format: 'gpx',        // 'gpx' | 'kml' | 'itn'
  switchDelayMs: 600,   // wait after switching tour before exporting
  downloadDelayMs: 800, // wait after each download before the next switch
});
```

If a few downloads fail (e.g. the server returns 429), bump the delays and rerun with `startIndex` set to the first missing tour.

## How it works

The script piggybacks on calimoto's own export code rather than calling the API directly:

- It walks the React fiber under each `.SidebarMyRidesLeftItem` to grab the internal `tourOnClick` handler and triggers it programmatically (synthetic DOM clicks don't propagate through React's delegation here).
- It finds the React component behind the **Datei-Export** dropdown and invokes its `createTourAsFileFromPoints('gpx')` method directly, which POSTs to `graphhopper.calimoto.com/v2Gpx` and hands the result to `file-saver`.
- To insert the date into the filename, it temporarily replaces the `download` IDL setter on `HTMLAnchorElement.prototype`. `file-saver` assigns `a.download = name` before dispatching the click, so the setter prepends the current ride's `timeCreated` date. The original descriptor is restored in a `finally` block.

## Caveats

- Built against the calimoto web app as of 2026-05; if they ship a major React refactor the fiber-walking offsets (`for (let i = 0; i < 24 && fiber; i++)`) may need to be re-found.
- Only tested in Chrome. The download interception relies on `file-saver`'s "assign `.download` then click an anchor" path — other browsers shouldn't behave differently, but it's untested.
- The script doesn't deduplicate against files already in Downloads; Chrome will append ` (1)`, ` (2)` etc. as usual.
