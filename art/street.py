"""Everything that stands on the streets of the cities: writes public/models/street.glb.

    blender -b --factory-startup --python-exit-code 1 --python art/street.py                        all of it
    blender -b ... --python art/street.py -- jacket sedan bench                                     only these, the rest of the file stays
    blender -b ... --python art/street.py -- jacket sedan show DIR                                  pictures for the author, no file
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import street_kit as kit  # noqa: E402
import street_cars as cars  # noqa: E402
import street_people as people  # noqa: E402
import street_things as things  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / 'public/models/street.glb'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
GROUPS = [(people.FIGURES, people), (cars.FIGURES, cars), (things.FIGURES, things)]


def main():
    t0 = time.time()
    show = ARGS[ARGS.index('show') + 1] if 'show' in ARGS else None
    names = [a for a in (ARGS[:ARGS.index('show')] if show else ARGS)] or [n for g, _ in GROUPS for n in g]
    done = {}
    for n in names:
        mod = next(m for g, m in GROUPS if n in g)
        if show:
            mod.show(n, f'{show}/{n}.png')
        else:
            done |= mod.build(n)[0]
        print(n, round(time.time() - t0, 1), 's', flush=True)
    if show:
        return
    known = {f'{n}_{k}' for g, _ in GROUPS for n in g for k in range(3)}
    old = {k: v for k, v in kit.read(OUT).items() if k in known} if OUT.exists() else {}
    size = kit.write(OUT, dict(sorted((old | done).items())))
    print('street.glb', len(old | done), 'meshes', size // 1024, 'KB')


main()
