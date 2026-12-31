"""Everything that grows, lies and grazes beside the roads.

    blender -b --factory-startup --python art/nature.py -- [leaves] [plants] [ground [track or material]] [life] ...      without names: everything

leaves: nature_leaves.py, the atlas of twigs, grass, fronds and barks (models/leaves.webp).
plants: nature_trees.py, trees and bushes made of that atlas (models/nature.glb).
ground: nature_ground.py, turf, scree, sand and rock of the wild tracks (models/ground-<track>-c.webp and -n.webp).
life: nature_life.py, chalets, cows, poles, a filling station, sails (models/life.glb and life.webp).
"""
import sys
import tempfile
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nature_leaves as leaves  # noqa: E402
from nature_kit import MODELS  # noqa: E402

T0 = time.time()
WANT = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
TMP = Path(tempfile.mkdtemp())


def say(*a):
    print('NATURE', round(time.time() - T0, 1), *a, flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
if not WANT or 'leaves' in WANT:
    leaves.make(TMP, MODELS / 'leaves.webp')
    say('leaves')
if not WANT or 'plants' in WANT:
    import nature_trees as trees  # noqa: E402
    from nature_kit import write_glb  # noqa: E402
    parts = {}
    for name, (near, far) in {**trees.trees(), **trees.undergrowth()}.items():
        parts[name] = (near, 'plant')
        parts[name + '-far'] = (far, 'plant')
        say(name, 'near', near.tris, 'far', far.tris, 'height', round(float(near.arrays()[0][:, 1].max()), 1))
    write_glb(MODELS / 'nature.glb', parts)
    say('plants', (MODELS / 'nature.glb').stat().st_size >> 10, 'KB')
if not WANT or 'ground' in WANT:
    import nature_ground as ground  # noqa: E402
    ground.make(TMP, MODELS, [n for t, names in ground.SHEETS.items() for n in (t, *names) if n in WANT])
    say('ground')
if not WANT or 'life' in WANT:
    import nature_life as life  # noqa: E402
    life.make(MODELS, say)
    say('life')
