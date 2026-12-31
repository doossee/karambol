"""Downloads open relief and aerial photos around the Matterhorn (2 m per pixel).

    python3 art/fetch_alps.py

Source: Federal Office of Topography swisstopo (swissALTI3D, SWISSIMAGE), open data,
free to use, change and sell with the source named. Files go to art/geo and are not part of the game.
"""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).parent / 'geo'
API = 'https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.%s/items?bbox=7.61,45.93,7.81,46.07&limit=100'
CENTRE, REACH = (2621.2, 1094.5), 7.2  # Furi above Zermatt, km


def near(e, n):
    return (e + .5 - CENTRE[0]) ** 2 + (n + .5 - CENTRE[1]) ** 2 < REACH ** 2


def get(url):
    return subprocess.run(['curl', '-sSfL', '--retry', '3', '-m', '120', '-A', 'game-build/1.0', url], check=True, capture_output=True).stdout


def newest(name):
    url, best = API % name, {}
    while url:
        page = json.loads(get(url))
        for f in page['features']:
            _, year, tile = f['id'].rsplit('_', 2)
            e, n = map(int, tile.split('-'))
            href = [a['href'] for k, a in f['assets'].items() if k.endswith('.tif') and '_2_2056' in k]
            if near(e, n) and href and year > best.get(tile, ('', ''))[0]:
                best[tile] = (year, href[0])
        url = next((l['href'] for l in page['links'] if l['rel'] == 'next'), None)
    return best


def save(job):
    path, url = job
    if not path.exists():
        path.write_bytes(get(url))
    return path.stat().st_size


OUT.mkdir(exist_ok=True)
jobs = [(OUT / f'{kind}_{tile}.tif', url) for kind, name in (('h', 'swissalti3d'), ('c', 'swissimage-dop10')) for tile, (_, url) in newest(name).items()]
with ThreadPoolExecutor(8) as pool:
    sizes = list(pool.map(save, jobs))
print(len(jobs), 'files', sum(sizes) // 2**20, 'MB')
