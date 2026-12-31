"""Packs the two pictures of arch_relief.py as WebP. blender -b --factory-startup --python pack_arch.py -- FROM TO"""
import bpy, sys
src, to = sys.argv[sys.argv.index('--') + 1:]
scene = bpy.context.scene
scene.view_settings.view_transform = 'Raw'
how = scene.render.image_settings
how.file_format, how.color_mode = 'WEBP', 'RGB'
for name, quality in (('n', 80), ('c', 72)):
    i = bpy.data.images.load(f'{src}/arch-{name}.png')
    i.colorspace_settings.name = 'Non-Color'
    how.quality = quality
    i.save_render(f'{to}/arch-{name}.webp', scene=scene)
