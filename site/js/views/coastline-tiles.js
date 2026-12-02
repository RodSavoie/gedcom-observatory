/* Projected shoreline tiles for regional and close-up views. */
(function () {
  'use strict';
  const FO = window.FO;
  const BASE = 'data/map/';
  const EXTENT = 4096;
  const MIN_ZOOM = 6, MAX_ZOOM = 10, LEGACY_MIN_ZOOM = 9;
  const cache = new Map();
  let manifest;

  function tileCount(bounds, zoom) {
    if (!Array.isArray(bounds) || bounds.length !== 4
        || bounds.some(n => !Number.isInteger(n) || n < 0 || n >= 2 ** zoom)) return 0;
    const [left, top, right, bottom] = bounds;
    return left <= right && top <= bottom ? (right - left + 1) * (bottom - top + 1) : 0;
  }

  function load() {
    if (!manifest) manifest = fetch(BASE + 'coastline.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)
      .then(async config => {
        if (!config || !/^coastline-v1-\d+-\d+\.pmtiles$/.test(config.archive)) return null;
        // Keep using a zoom 9-10 archive until the expanded one is published.
        const minZoom = config.tiles?.[MIN_ZOOM] ? MIN_ZOOM : LEGACY_MIN_ZOOM;
        const counts = [];
        for (let z = minZoom; z <= MAX_ZOOM; z++) counts.push(tileCount(config.tiles?.[z], z));
        if (counts.some(n => n === 0)) return null;
        await FO.loadMapArchiveClient();
        const url = BASE + config.archive;
        const archive = new window.pmtiles.PMTiles(url);
        const header = await archive.getHeader();
        const expected = counts.reduce((sum, count) => sum + count, 0);
        if (header.tileType !== 0 || header.minZoom !== minZoom || header.maxZoom !== MAX_ZOOM
            || header.numAddressedTiles !== expected) return null;
        return { archive, url, minZoom, coverage: config.tiles, lakes: config.lakes === true };
      }).catch(() => null);
    return manifest;
  }

  function getTile(archive, z, x, y, key, ready) {
    let tile = cache.get(key);
    if (tile && (!tile.retry || tile.retry > Date.now())) {
      cache.delete(key); cache.set(key, tile);
      tile.listeners?.add(ready);
      return tile;
    }
    tile = { listeners: new Set([ready]) };
    cache.set(key, tile);
    if (cache.size > 192) cache.delete(cache.keys().next().value);
    archive.getZxy(z, x, y).then(result => {
      if (!result) throw new Error('Missing coastline tile');
      const paths = JSON.parse(new TextDecoder().decode(result.data));
      if (!Array.isArray(paths) || paths.length !== 2 || paths.some(path => typeof path !== 'string')) throw new Error('Invalid coastline tile');
      tile.paths = paths.map(path => new Path2D(path));
      tile.listeners.forEach(notify => notify());
    }).catch(() => { tile.retry = Date.now() + 30000; }).finally(() => { tile.listeners = null; });
    return tile;
  }

  FO.coastlineTiles = function (west, north, worldWidth, width, height, ready) {
    let source, requested = false, previous;
    return function visible(copy) {
      const zoom = Math.min(MAX_ZOOM, Math.round(Math.log2(worldWidth * copy.k / 256)));
      if (zoom < MIN_ZOOM) return null;
      if (!requested) {
        requested = true;
        load().then(config => { if (config) { source = config; ready(); } });
      }
      if (!source || zoom < source.minZoom) return null;
      const size = worldWidth / 2 ** zoom;
      const [tileLeft, tileTop, tileRight, tileBottom] = source.coverage[zoom];
      const left = Math.max(tileLeft, Math.floor((copy.invertX(0) - west) / size));
      const right = Math.min(tileRight + 1, Math.ceil((copy.invertX(width) - west) / size));
      const top = Math.max(tileTop, Math.floor((copy.invertY(0) - north) / size));
      const bottom = Math.min(tileBottom + 1, Math.ceil((copy.invertY(height) - north) / size));
      const visibleTiles = [];
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const key = zoom + '/' + x + '/' + y;
        const tile = getTile(source.archive, zoom, x, y, key, ready);
        if (tile.paths) visibleTiles.push({ x, y, key, paths: tile.paths });
      }
      if (!visibleTiles.length) return null;
      const key = visibleTiles.map(t => t.key).join(',');
      if (previous?.key === key) return previous;
      const outside = new Path2D(), land = new Path2D(), coast = new Path2D();
      outside.rect(west, north, worldWidth, worldWidth);
      for (const { x, y, paths } of visibleTiles) {
        const dx = west + x * size, dy = north + y * size;
        const scale = size / EXTENT, tileTransform = new DOMMatrix([scale, 0, 0, scale, dx, dy]);
        outside.rect(dx, dy, size, size);
        land.addPath(paths[0], tileTransform);
        coast.addPath(paths[1], tileTransform);
      }
      previous = { key, outside, land, coast, url: source.url, lakes: source.lakes };
      return previous;
    };
  };
})();
