"""Downloads open data for the other tracks: real buildings, relief and photos from space.

    python3 art/fetch_places.py [samarkand paris dubai tokyo newyork rio monument]

Buildings: OpenStreetMap contributors, ODbL 1.0 (Overpass API).
Monument Valley: USGS 3DEP heights and NAIP photos, public domain.
Rio: Copernicus DEM GLO-30 and Sentinel-2 (modified Copernicus data), free use with the source named.
Files go to art/geo and are not part of the game.
"""
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode

OUT = Path(__file__).parent / 'geo'
# latitude, longitude of the point that the game puts at its landmark, reach in metres
CITIES = {
    'samarkand': (39.6547, 66.9758, 1500), 'paris': (48.85837, 2.29448, 1700), 'dubai': (25.19716, 55.27411, 1900),
    'tokyo': (35.65858, 139.74543, 1300), 'newyork': (40.74844, -73.98566, 1300), 'rio': (-22.9490, -43.1835, 1700),
}
MONUMENT = (36.9830, -110.0700)  # the valley floor below the Mittens
RIO = (-22.9490, -43.1835)       # Botafogo bay
SIDE, T = 16000, 5


def curl(url, *more):
    return subprocess.run(['curl', '-sSfL', '--retry', '3', '-m', '170', '-A', 'game-build/1.0', *more, url], check=True, capture_output=True).stdout


def city(name):
    f = OUT / 'osm' / f'{name}.json'
    if f.exists():
        return name, 'kept'
    lat, lon, r = CITIES[name]
    at = f'(around:{r},{lat},{lon})'
    q = f'[out:json][timeout:160];(way["building"]{at};way["building:part"]{at};relation["building"]{at};);out geom tags;'
    err = None
    for host in ('https://overpass-api.de', 'https://overpass.kumi.systems', 'https://overpass.private.coffee'):
        try:
            d = curl(host + '/api/interpreter', '--data-urlencode', 'data=' + q)
            n = len(json.loads(d)['elements'])
            f.write_bytes(d)
            return name, n, len(d) // 1024
        except Exception as e:
            err = str(e)[-160:]
    return name, 'FAILED', err


def mercator(lat, lon):
    return math.radians(lon) * 6378137, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137


def monument(job):
    """One tile of a T x T mosaic; the services refuse large pictures. Row 0 is the north."""
    kind, i, j = job
    f = OUT / 'monument' / f'{kind}_{i}_{j}.tif'
    if f.exists():
        return
    x, y = mercator(*MONUMENT)
    h = SIDE / 2 / math.cos(math.radians(MONUMENT[0]))
    x0, y1, w, n = x - h + 2 * h * i / T, y + h - 2 * h * j / T, 2 * h / T, {'h': 400, 'c': 1000}[kind]
    host = {'h': 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer', 'c': 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer'}[kind]
    f.write_bytes(curl(host + '/exportImage?' + urlencode({'bbox': f'{x0},{y1-w},{x0+w},{y1}', 'bboxSR': 3857, 'imageSR': 3857, 'size': f'{n},{n}', 'format': 'tiff', 'pixelType': {'h': 'F32', 'c': 'U8'}[kind], 'interpolation': 'RSP_BilinearInterpolation', 'f': 'image'}), '-m', '50'))


def rio_dem():
    f = OUT / 'rio' / 'h.tif'
    if not f.exists():
        n = 'Copernicus_DSM_COG_10_S23_00_W044_00_DEM'
        f.write_bytes(curl(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif'))
    return 'rio dem', f.stat().st_size // 1024


def rio_photo():
    """The clearest recent Sentinel-2 scene; its address is written down and read in parts by relief."""
    f = OUT / 'rio' / 'scene.json'
    if not f.exists():
        lat, lon = RIO
        q = {'collections': ['sentinel-2-l2a'], 'intersects': {'type': 'Point', 'coordinates': [lon, lat]}, 'limit': 60, 'datetime': '2023-01-01T00:00:00Z/2025-12-31T00:00:00Z', 'query': {'eo:cloud_cover': {'lt': 2}}}
        d = json.loads(curl('https://earth-search.aws.element84.com/v1/search', '-H', 'content-type: application/json', '-d', json.dumps(q)))
        s = sorted(d['features'], key=lambda s: s['properties']['eo:cloud_cover'])[0]
        f.write_text(json.dumps({'id': s['id'], 'epsg': s['properties'].get('proj:epsg') or s['properties'].get('proj:code'), 'url': s['assets']['visual']['href'], 'transform': s['assets']['visual'].get('proj:transform')}))
    return f.read_text()[:300]


if __name__ == '__main__':
    want = sys.argv[1:] or [*CITIES, 'monument']
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(city, n) for n in want if n in CITIES]
        if 'monument' in want:
            jobs += [pool.submit(monument, (k, i, j)) for k in 'hc' for i in range(T) for j in range(T)]
        if 'rio' in want:
            jobs += [pool.submit(rio_dem), pool.submit(rio_photo)]
        for j in jobs:
            try:
                r = j.result()
                if r:
                    print(r, flush=True)
            except subprocess.CalledProcessError as e:
                print('ERR', e.stderr[-200:], flush=True)
