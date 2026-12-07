"""Builds site/data/map/rivers-world.json and rivers-world-small.json: the world's rivers for the map in "Where They
Lived", finer than Natural Earth's, which they replace once fetched. Nothing here runs on the website.
  rivers-world.json        rivers of 100 m3/s or more (HydroRIVERS flow classes 1 to 4), fetched with the finer map
  rivers-world-small.json  rivers of 10 to 100 m3/s (class 5), fetched only once someone zooms in further
Inside the detailed areas (BOXES, the same as in build-map-rivers.py) rivers-detail.json has them all, down to 1 m3/s,
so a river lying wholly inside one is left out here.

Source: HydroRIVERS v1.0 (HydroSHEDS, Lehner & Grill 2013), CC BY 4.0, https://www.hydrosheds.org/products/hydrorivers
  one file per region: HydroRIVERS_v10_af_shp.zip, _ar_, _as_, _au_, _eu_, _gr_, _na_, _sa_, _si_, into tools/map-sources/
Run from this folder (it finds every HydroRIVERS_v10_*_shp.zip in map-sources by itself):
  pip install pyshp shapely
  python build-map-rivers-world.py ../site/data/map          (or add the folder of the zips as a second argument)

Each river gets a rank like Natural Earth's (r, 0 the greatest) from its flow class. Reaches are joined into whole river
lines, simplified, rounded to 1/Q degree and delta-encoded, as in rivers-detail.json:
  {"q": q, "lines": [[r, x0, y0, dx1, dy1, ...], ...]}  (x, y in 1/q degree)
"""
import json, sys, tempfile, zipfile
from pathlib import Path
import shapefile
from shapely.geometry import LineString

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '../site/data/map')
SRCS = sorted(Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).with_name('map-sources')).glob('HydroRIVERS_v10_*_shp.zip'))
BOXES = [(-80, 40, -52, 53.5),        # the same as in build-map-rivers.py: rivers-detail.json covers these
         (-94.5, 28.8, -88.5, 33.2)]
FILES = {'rivers-world.json': (1, 2, 3, 4), 'rivers-world-small.json': (5,)}   # flow classes in each file
RANK = {1: 0, 2: 1, 3: 3, 4: 6, 5: 9}
TOLERANCE = {1: 0.002, 2: 0.002, 3: 0.003, 4: 0.004, 5: 0.006}   # degrees (0.002 is about 200 m)
Q = 2000   # positions rounded to 1/2000 degree (about 50 m)
MAX_CLASS = max(c for cs in FILES.values() for c in cs)

def inside(pts):
    return all(any(a <= x <= c and b <= y <= d for a, b, c, d in BOXES) for x, y in pts)

reach = {}
for src in SRCS:
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(src) as z:
        base = next(n for n in z.namelist() if n.endswith('.shp'))[:-4]
        for ext in ('.shp', '.shx', '.dbf'): z.extract(base + ext, tmp)
        r = shapefile.Reader(str(Path(tmp) / base))
        fields = ['HYRIV_ID', 'NEXT_DOWN', 'ORD_FLOW', 'UPLAND_SKM']
        n = 0
        for i, rec in enumerate(r.iterRecords(fields=fields)):
            if rec['ORD_FLOW'] > MAX_CLASS: continue   # read the shape only for the rivers kept
            reach[rec['HYRIV_ID']] = dict(down=rec['NEXT_DOWN'], cls=rec['ORD_FLOW'], up=rec['UPLAND_SKM'], pts=r.shape(i).points)
            n += 1
        r.close()
    print(src.name, n, 'reaches', flush=True)

# join reaches into rivers: each reach continues into its downstream reach when it is that reach's largest tributary of
# the same class
main_up = {}
for rid, r in reach.items():
    d = reach.get(r['down'])
    if d and d['cls'] == r['cls'] and (r['down'] not in main_up or reach[main_up[r['down']]]['up'] < r['up']):
        main_up[r['down']] = rid
lines = []
for rid, r in reach.items():
    if rid in main_up: continue   # not a river's first reach: it is reached by walking down from further upstream
    cur_id, chain = rid, []
    while True:
        cur = reach[cur_id]
        chain.extend(cur['pts'] if not chain else cur['pts'][1:])
        nxt = cur['down']
        if main_up.get(nxt) != cur_id: break
        cur_id = nxt
    lines.append((r['cls'], chain))

OUT.mkdir(parents=True, exist_ok=True)
for name, classes in FILES.items():
    out, npts = [], 0
    for cls, pts in lines:
        if cls not in classes or len(pts) < 2 or inside(pts): continue
        g = LineString(pts).simplify(TOLERANCE[cls], preserve_topology=False)
        coords = [(round(x * Q), round(y * Q)) for x, y in g.coords]
        dedup = [coords[0]] + [c for i, c in enumerate(coords[1:], 1) if c != coords[i - 1]]
        if len(dedup) < 2: continue
        flat = [RANK[cls], dedup[0][0], dedup[0][1]]
        for (ax, ay), (bx, by) in zip(dedup, dedup[1:]): flat += [bx - ax, by - ay]
        out.append(flat); npts += len(dedup)
    (OUT / name).write_text(json.dumps({'q': Q, 'lines': out}, separators=(',', ':')))
    print(f'{name}: {len(out)} river lines, {npts} points, {(OUT / name).stat().st_size / 1e6:.2f} MB')
