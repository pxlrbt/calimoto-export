// Calimoto: Export all tours from the "Gefahren" tab as GPX files
//
// Files are saved as "YYYY-MM-DD - {tour name}.gpx" in your Downloads folder.
//
// Usage:
//   1. Log in to https://calimoto.com/de/motorrad-routenplaner
//   2. Open the "Meine Touren" → "Gefahren" tab and wait for the tour list to load
//   3. Open DevTools → Console and paste this script
//   4. (Optional) Allow the site to download multiple files when prompted
//
// Options:
//   exportAllRides({ startIndex: 0, endIndex: null, format: 'gpx', switchDelayMs: 600, downloadDelayMs: 800 })

async function exportAllRides({
  startIndex = 0,
  endIndex = null,
  format = 'gpx',
  switchDelayMs = 600,
  downloadDelayMs = 800,
} = {}) {
  const findRideListFiber = () => {
    const items = document.querySelectorAll('.SidebarMyRidesLeftItem');
    if (!items[0]) throw new Error('No tour items found. Open the "Gefahren" tab first.');
    const fiberKey = Object.keys(items[0]).find((k) => k.startsWith('__reactFiber$'));
    let fiber = items[0][fiberKey];
    for (let i = 0; i < 24 && fiber; i++) fiber = fiber.return;
    if (!fiber?.memoizedProps?.tourOnClick) throw new Error('Could not find tourOnClick handler.');
    return fiber;
  };

  const findExportComponent = () => {
    const btn = Array.from(document.querySelectorAll('[role="button"]')).find(
      (b) => b.textContent?.trim().startsWith('Datei-Export') && b.textContent.length < 30,
    );
    if (!btn) throw new Error('Datei-Export button not visible. Select a tour first.');
    const fiberKey = Object.keys(btn).find((k) => k.startsWith('__reactFiber$'));
    let fiber = btn[fiberKey];
    while (fiber) {
      if (fiber.stateNode?.state && 'isDownloadOptionsDropdownOpen' in fiber.stateNode.state) {
        return fiber.stateNode;
      }
      fiber = fiber.return;
    }
    throw new Error('Could not find export dropdown component.');
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const formatDate = (raw) => {
    if (!raw) return null;
    const d = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // file-saver sets <a>.download via the IDL property, so we intercept the
  // prototype setter and prepend the current ride's date before the value is
  // passed through to the native setter.
  const downloadDesc = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'download');
  let datePrefix = null;
  Object.defineProperty(HTMLAnchorElement.prototype, 'download', {
    configurable: true,
    get() {
      return downloadDesc.get.call(this);
    },
    set(value) {
      if (datePrefix && value) value = `${datePrefix} - ${value}`;
      return downloadDesc.set.call(this, value);
    },
  });

  try {
    const listFiber = findRideListFiber();
    const tourOnClick = listFiber.memoizedProps.tourOnClick;
    const total = document.querySelectorAll('.SidebarMyRidesLeftItem').length;
    const stop = endIndex == null ? total : Math.min(endIndex, total);

    console.log(`Exporting tours ${startIndex}..${stop - 1} (of ${total}) as .${format}`);

    const results = [];
    for (let i = startIndex; i < stop; i++) {
      const items = document.querySelectorAll('.SidebarMyRidesLeftItem');
      const target = items[i];
      if (!target) {
        results.push({ i, ok: false, error: 'item not found' });
        continue;
      }

      const propsKey = Object.keys(target).find((k) => k.startsWith('__reactProps$'));
      target[propsKey].onMouseEnter();
      tourOnClick();

      await sleep(switchDelayMs);

      const node = findExportComponent();
      const tour = node.props.tour;
      const name = tour?.get?.('name');
      datePrefix = formatDate(tour?.get?.('timeCreated')) || formatDate(tour?.get?.('createdAt'));

      try {
        await node.createTourAsFileFromPoints(format);
        console.log(`[${i + 1}/${total}] ✓ ${datePrefix ?? '(no date)'} - ${name}`);
        results.push({ i, name, date: datePrefix, ok: true });
      } catch (e) {
        console.warn(`[${i + 1}/${total}] ✗ ${name}: ${e}`);
        results.push({ i, name, ok: false, error: String(e) });
      }

      datePrefix = null;
      await sleep(downloadDelayMs);
    }

    const ok = results.filter((r) => r.ok).length;
    console.log(`Done. ${ok}/${results.length} exported.`);
    return results;
  } finally {
    Object.defineProperty(HTMLAnchorElement.prototype, 'download', downloadDesc);
  }
}

// Run with defaults: exports every tour in the currently visible list
exportAllRides();
