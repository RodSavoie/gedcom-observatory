/* Pre-rendered Web Mercator hillshade, drawn in the same coordinates as the D3 map. */
(function () {
  'use strict';
  const FO = window.FO;
  const SIZE = 256;
  // decoded tiles kept; raised to fit the screen, since a high-resolution screen shows about four times as many
  let cacheLimit = 96;
  const DATA = 'data/map/';
  const FOLDER = 'hillshade-v1/';
  const ROOT = DATA + FOLDER;
  const WORLD_CONFIG = DATA + 'hillshade-world.json';
  const PMTILES_CLIENT = DATA + 'pmtiles-4.5.0.js';
  const cache = new Map();
  let pendingWorld, pendingClient;

  function loadClient() {
    if (window.pmtiles?.PMTiles) return Promise.resolve();
    if (!pendingClient) pendingClient = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PMTILES_CLIENT;
      script.onload = resolve;
      script.onerror = error => { pendingClient = null; reject(error); };
      document.head.append(script);
    });
    return pendingClient;
  }
  FO.loadMapArchiveClient = loadClient;

  function loadWorld(globalMax) {
    if (pendingWorld) return pendingWorld;
    pendingWorld = fetch(WORLD_CONFIG, { cache: 'no-cache' }).then(response => {
      if (response.ok) return response.json();
      return null;
    }).then(async config => {
      if (!config) return null;
      await loadClient();
      const source = {};
      if (/^hillshade-world-v1-[\d-]+\.pmtiles$/.test(config.archive)) {
        const archive = new window.pmtiles.PMTiles(DATA + config.archive);
        const header = await archive.getHeader();
        // Only activate a published, complete WebP pyramid.
        if (header.tileType === 4 && header.minZoom === 0 && header.maxZoom === 8
            && header.numAddressedTiles === (4 ** (header.maxZoom + 1) - 1) / 3
            && header.maxZoom > globalMax) source.world = { archive, maxZoom: header.maxZoom };
      }
      // Finer relief (zoom 9 and 10) for the places listed in tools/build-detail-hillshade.py, in blocks of one
      // zoom-7 tile; used only where a block was built, and only if the archive holds every tile of every block.
      const d = config.detail;
      if (d && /^hillshade-detail-v1-[\d-]+\.pmtiles$/.test(d.archive) && Array.isArray(d.blocks)) {
        try {
          const archive = new window.pmtiles.PMTiles(DATA + d.archive);
          const header = await archive.getHeader();
          let perBlock = 0;
          for (let z = d.minZoom; z <= d.maxZoom; z++) perBlock += 4 ** (z - d.blockZoom);
          if (header.tileType === 4 && header.minZoom === d.minZoom && header.maxZoom === d.maxZoom
              && d.minZoom > globalMax && header.numAddressedTiles === perBlock * d.blocks.length) {
            source.detail = { archive, minZoom: d.minZoom, maxZoom: d.maxZoom, blockZoom: d.blockZoom,
              blocks: new Set(d.blocks.map(([x, y]) => x + '/' + y)) };
          }
        } catch (e) { /* the worldwide relief still works without it */ }
      }
      return source.world || source.detail ? source : null;
    }).catch(() => null);
    return pendingWorld;
  }

  function tile(z, x, y, ready, archive, loose, key) {
    const path = z + '/' + x + '/' + y;
    let entry = cache.get(key);
    if (entry && (!entry.failed || Date.now() < entry.failed)) {
      cache.delete(key);
      cache.set(key, entry);
      if (entry.waiting) entry.waiting.add(ready);
      return entry;
    }
    const image = new Image();
    entry = { image: null, waiting: new Set([ready]), failed: 0 };
    cache.set(key, entry);
    if (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
    image.decoding = 'async';
    let objectUrl;
    function release() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    image.onload = () => {
      release();
      entry.image = image;
      const listeners = entry.waiting;
      entry.waiting = null;
      listeners.forEach(notify => notify());
    };
    function failed() {
      release();
      entry.waiting = null;
      entry.failed = Date.now() + 30_000;
    }
    image.onerror = failed;
    if (archive) {
      archive.getZxy(z, x, y).then(result => {
        if (!result) throw new Error('Missing relief tile');
        objectUrl = URL.createObjectURL(new Blob([result.data], { type: 'image/webp' }));
        image.src = objectUrl;
      }).catch(() => {
        if (loose) image.src = ROOT + path + '.webp';
        else failed();
      });
    } else image.src = ROOT + path + '.webp';
    return entry;
  }

  FO.hillshadeManifest = FOLDER + 'tiles.json';
  FO.hillshadeTiles = function (manifest, worldWidth, north, ready) {
    const { globalMax, regional } = manifest;
    const pilotMax = Math.max(globalMax, ...Object.keys(regional).map(Number));
    let world, detail, requested = false;
    function covered(z, x, y) {
      if (z <= globalMax) return true;
      const bounds = regional[z];
      return bounds && x >= bounds[0] && y >= bounds[1] && x < bounds[2] && y < bounds[3];
    }
    // where tile z/x/y comes from: the detail archive, the worldwide archive (with the site's own tiles as a
    // fallback), or the site's own tiles alone; null when nothing has it
    function source(z, x, y) {
      if (detail && z >= detail.minZoom && z <= detail.maxZoom) {
        const shift = z - detail.blockZoom;
        return detail.blocks.has((x >> shift) + '/' + (y >> shift)) ? { archive: detail.archive, prefix: 'detail/', loose: false } : null;
      }
      const loose = covered(z, x, y);
      const archive = z > globalMax && world && z <= world.maxZoom ? world.archive : null;
      return loose || archive ? { archive, prefix: archive ? 'world/' : '', loose } : null;
    }

    // density: canvas pixels per screen pixel (the map's capped devicePixelRatio), so tiles are chosen for the pixels
    // actually drawn and stay sharp on high-resolution screens
    return function paint(ctx, west, width, height, transform, density = 1) {
      const zoom = Math.round(Math.log2(worldWidth * transform.k * density / SIZE));
      if (zoom > globalMax && !requested) {
        requested = true;
        loadWorld(globalMax).then(found => { if (found) { world = found.world; detail = found.detail; ready(); } });
      }
      const deepest = Math.max(world?.maxZoom ?? pilotMax, detail?.maxZoom ?? 0);
      const target = Math.max(0, Math.min(deepest, zoom));
      const count = 2 ** target, edge = worldWidth / count;
      const left = Math.max(0, Math.floor((transform.invertX(0) - west) / edge));
      const right = Math.min(count, Math.ceil((transform.invertX(width) - west) / edge));
      const top = Math.max(0, Math.floor((transform.invertY(0) - north) / edge));
      const bottom = Math.min(count, Math.ceil((transform.invertY(height) - north) / edge));
      // room for every visible tile, a coarser one behind each while it loads, and the copies either side
      cacheLimit = Math.max(cacheLimit, 2 * (right - left) * (bottom - top) + 32);
      ctx.globalAlpha = 1;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          let haveRequested = false;
          for (let z = target; z >= 0; z--) {
            const factor = 2 ** (target - z);
            const tx = Math.floor(x / factor), ty = Math.floor(y / factor);
            const from = source(z, tx, ty);
            if (!from) continue;
            const { archive, loose } = from;
            // Request the sharp tile and, if needed, a coarser visible tile. Draw
            // only one image per cell so transparent shadows never stack.
            const path = z + '/' + tx + '/' + ty, key = from.prefix + path;
            const previous = cache.get(key);
            const entry = previous?.image || !haveRequested || z === Math.min(target - 1, globalMax)
              ? tile(z, tx, ty, ready, archive, loose, key) : previous;
            haveRequested = true;
            const image = entry?.image || (archive && loose && cache.get(path)?.image);
            if (!image) continue;
            const crop = SIZE / factor;
            ctx.drawImage(image, (x - tx * factor) * crop, (y - ty * factor) * crop,
              crop, crop, west + x * edge, north + y * edge, edge, edge);
            break;
          }
        }
      }
    };
  };
})();
