"""
NIGHTFALL: trees of a map as pictures (two crossed cards per tree in the game), drawn once from Poly Haven models (CC0) by Cycles.

  python tools/nightfall/build_trees.py <models folder> <map id> assets/nightfall/maps/<map id>      (Python with bpy, numpy, scipy, pillow)

trees.jpg: left half the colours of four trees (2 x 2 cells, lit evenly from the sky), right half where they are (white) and are not.
Prints the height of the card of each cell in metres (used in render/dress<Map>.ts).
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy import ndimage

CELL = 512
# asset, object, turn around the trunk, snow on it
TREES = {
    'bazaar': [('quiver_tree_01', 'quiver_tree_01', 0, 0), ('quiver_tree_01', 'quiver_tree_01', 100, 0), ('potted_plant_01', 'potted_plant_01', 20, 0), ('searsia_lucida', 'searsia_lucida_a', 0, 0)],
    'glacier': [('fir_sapling_medium', 'fir_sapling_medium_a', 0, 1), ('fir_sapling_medium', 'fir_sapling_medium_b', 40, 1), ('fir_sapling_medium', 'fir_sapling_medium_a', 110, 1), ('fir_sapling_medium', 'fir_sapling_medium_c', 0, 1)],
}


def shot(models, asset, name, turn, snow, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{models}/{asset}/{asset}.gltf')
    pts = []
    keep = []
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if o.name.startswith(name):
            keep.append(o)
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
        else:
            bpy.data.objects.remove(o)
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    lo.z = max(lo.z, 0)
    size = (hi.z - lo.z) * 1.02
    if snow:
        for m in {s.material for o in keep for s in o.material_slots}:
            nt = m.node_tree
            b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            src = b.inputs['Base Color'].links[0].from_socket
            geo, sep, ramp, noise, add, mix = (nt.nodes.new(t) for t in ('ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB', 'ShaderNodeTexNoise', 'ShaderNodeMath', 'ShaderNodeMix'))
            nt.links.new(geo.outputs['True Normal'], sep.inputs[0])
            nt.links.new(geo.outputs['Position'], noise.inputs['Vector'])
            noise.inputs['Scale'].default_value = 3.2
            # Snow lies on about a third of the twigs, in patches.
            add.operation = 'MULTIPLY'
            ab = nt.nodes.new('ShaderNodeMath')
            ab.operation = 'ABSOLUTE'
            nt.links.new(sep.outputs['Z'], ab.inputs[0])
            nt.links.new(ab.outputs[0], add.inputs[0])
            nt.links.new(noise.outputs[0], add.inputs[1])
            ramp.color_ramp.elements[0].position = 0.4
            ramp.color_ramp.elements[1].position = 0.5
            nt.links.new(add.outputs[0], ramp.inputs[0])
            mix.data_type = 'RGBA'
            nt.links.new(ramp.outputs[0], mix.inputs[0])
            nt.links.new(src, mix.inputs[6])
            mix.inputs[7].default_value = (0.86, 0.9, 0.97, 1)
            nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = size
    c = bpy.data.objects.new('c', cam)
    mid = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z + size / 2))
    a = math.radians(turn)
    c.location = mid + Vector((math.sin(a) * 40, -math.cos(a) * 40, 0))
    c.rotation_euler = (math.radians(90), 0, a)
    sc.collection.objects.link(c)
    sc.camera = c
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    # A sky that is brighter above.
    nt = w.node_tree
    tc, sep, ramp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements[0].color = (0.55, 0.55, 0.55, 1)
    ramp.color_ramp.elements[1].color = (1.5, 1.5, 1.5, 1)
    nt.links.new(ramp.outputs[0], nt.nodes['Background'].inputs[0])
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = CELL
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return size


if __name__ == '__main__':
    models, map_id, out = sys.argv[1:4]
    sheet = np.zeros((CELL * 2, CELL * 4, 3), np.uint8)
    for i, (asset, name, turn, snow) in enumerate(TREES[map_id]):
        tmp = os.path.join(models, f'../tree_{map_id}_{i}.png')
        h = shot(models, asset, name, turn, snow, os.path.abspath(tmp))
        a = np.asarray(Image.open(tmp).convert('RGBA')).astype(np.float32)
        alpha = a[..., 3] / 255
        # The colours run on outside the leaves, so no pale rim shows at the edge.
        near = ndimage.distance_transform_edt(alpha < 0.6, return_distances=False, return_indices=True)
        rgb = a[..., :3][near[0], near[1]]
        y, x = i // 2 * CELL, i % 2 * CELL
        sheet[y:y + CELL, x:x + CELL] = rgb
        sheet[y:y + CELL, x + 2 * CELL:x + 3 * CELL] = (np.clip(alpha * 1.25, 0, 1) * 255)[..., None]
        print(f'cell {i} {name} card {h:.2f} m')
    Image.fromarray(sheet).save(f'{out}/trees.jpg', quality=86, optimize=True)
