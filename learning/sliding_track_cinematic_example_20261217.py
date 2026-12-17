"""Original illustrative 3D shot of a sliding door and its floor guide.

Run with Blender in background mode. Geometry is illustrative, not a surveyed
installation. No external assets are used.
"""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument("--output", required=True)
args.add_argument("--still", action="store_true")
args.add_argument("--frame", type=int, default=1)
args.add_argument("--frames", type=int, default=144)
args.add_argument("--width", type=int, default=640)
args.add_argument("--samples", type=int, default=16)
args.add_argument("--step", type=int, default=1)
args.add_argument("--engine", choices=("CYCLES", "EEVEE"), default="CYCLES")
a = args.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
random.seed(21)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, color, roughness=0.4, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    return m


def box(name, loc, dimensions, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    if bevel:
        m = o.modifiers.new("Machined edges", "BEVEL")
        m.width = bevel
        m.segments = 3
        o.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return o


def micro_surface(m, scale, strength, distance):
    n = m.node_tree.nodes
    l = m.node_tree.links
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 3
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    l.new(noise.outputs["Fac"], bump.inputs["Height"])
    l.new(bump.outputs["Normal"], n.get("Principled BSDF").inputs["Normal"])


wall = material("Warm plaster", (0.48, 0.40, 0.33), 0.76)
micro_surface(wall, 115, 0.14, 0.002)
floor = []
for i in range(5):
    c = 0.16 + 0.012 * i
    m = material("Stone slab %d" % i, (c * 1.08, c, c * 0.92), 0.31 + i * .018)
    micro_surface(m, 155, .17, .0015)
    floor.append(m)
dark = material("Shadow joints", (.035, .029, .026), .68)
metal = material("Champagne anodized aluminum", (.36, .27, .18), .27, .82)
steel = material("Brushed guide", (.34, .36, .37), .24, .86)
glass = material("Fluted translucent glass", (.37, .43, .42), .23)
nodes, links = glass.node_tree.nodes, glass.node_tree.links
shader = nodes.get("Principled BSDF")
shader.inputs["Transmission Weight"].default_value = .48
shader.inputs["IOR"].default_value = 1.46
wave = nodes.new("ShaderNodeTexWave")
wave.wave_type = "BANDS"
wave.bands_direction = "X"
wave.inputs["Scale"].default_value = 42
wave.inputs["Distortion"].default_value = .12
bump = nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = .28
bump.inputs["Distance"].default_value = .008
links.new(wave.outputs["Color"], bump.inputs["Height"])
links.new(bump.outputs["Normal"], shader.inputs["Normal"])

wood = material("Oiled oak", (.27, .13, .055), .38)
wn, wl = wood.node_tree.nodes, wood.node_tree.links
coord = wn.new("ShaderNodeTexCoord")
stretch = wn.new("ShaderNodeVectorMath")
stretch.operation = "MULTIPLY"
stretch.inputs[1].default_value = (22, 22, 1.5)
wl.new(coord.outputs["Generated"], stretch.inputs[0])
grain = wn.new("ShaderNodeTexNoise")
grain.inputs["Scale"].default_value = 3.5
grain.inputs["Detail"].default_value = 4
wl.new(stretch.outputs["Vector"], grain.inputs["Vector"])
ramp = wn.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (.075, .026, .009, 1)
ramp.color_ramp.elements[1].color = (.40, .20, .078, 1)
wl.new(grain.outputs["Fac"], ramp.inputs[0])
wl.new(ramp.outputs["Color"], wn.get("Principled BSDF").inputs["Base Color"])
wb = wn.new("ShaderNodeBump")
wb.inputs["Strength"].default_value = .18
wb.inputs["Distance"].default_value = .001
wl.new(grain.outputs["Fac"], wb.inputs["Height"])
wl.new(wb.outputs["Normal"], wn.get("Principled BSDF").inputs["Normal"])

box("Subfloor", (0, 0, -.065), (7, 6, .10), dark)
for ix in range(-4, 5):
    for iy in range(-4, 4):
        box("Stone tile", (ix * .72, iy * .72, -.014),
            (.717, .717, .028), random.choice(floor), .0015)
box("Rear plaster wall", (0, 1.4, 1.45), (7, .15, 2.9), wall, .008)
box("Left return wall", (-2.8, 0, 1.45), (.15, 2.9, 2.9), wall, .008)
box("Rear skirting", (0, 1.31, .055), (6, .022, .11), metal, .004)
# A wall opening and a slatted partition give the moving panel a real setting.
box("Partition left", (-2.35, .19, 1.45), (2.40, .16, 2.9), wall, .008)
box("Partition right", (1.65, .19, 1.45), (3.60, .16, 2.9), dark, .008)
box("Partition lintel", (-.64, .19, 2.55), (1.04, .16, .72), wall, .006)
for i in range(71):
    x = -.11 + i * .044
    box("Oak acoustic slat", (x, .091, 1.46), (.031, .040, 2.82), wood, .003)
box("Slat base", (1.43, .074, .055), (3.15, .025, .10), wood, .004)
box("Left skirting", (-2.33, .098, .055), (2.38, .028, .10), metal, .003)
box("Room bench", (-.65, .91, .38), (.88, .32, .07), wood, .022)
for x in (-1.0, -.3):
    box("Bench leg", (x, .91, .18), (.045, .25, .36), dark, .008)
ceramic = material("Matte ceramic", (.29, .20, .14), .54)
leaf = material("Olive foliage", (.11, .18, .075), .48)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=(-.85, .91, .50))
vase = bpy.context.object
vase.name = "Ceramic vessel"
vase.scale = (.074, .074, .095)
vase.data.materials.append(ceramic)
for i in range(8):
    angle = i * math.tau / 8
    direction = Vector((math.cos(angle) * .11, math.sin(angle) * .075, .19 + .018 * (i % 3)))
    start = Vector((-.85, .91, .55))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=start + direction)
    foliage = bpy.context.object
    foliage.name = "Leaf"
    foliage.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    foliage.scale = (.023, .010, .086)
    foliage.data.materials.append(leaf)
# Fixed jambs and upper rail create an architectural opening.
for x in (-1.13, -.15):
    box("Fixed jamb", (x, .11, 1.08), (.045, .10, 2.16), metal, .005)
box("Fixed header", (-.64, .11, 2.15), (1.04, .10, .05), metal, .005)
box("Track recess", (0, 0, .001), (2.9, .066, .004), dark, .002)
for y in (-.023, .023):
    box("Guide rail", (0, y, .007), (2.9, .008, .014), steel, .002)
box("Track center", (0, 0, .004), (2.9, .018, .008), steel, .001)

panel = bpy.data.objects.new("Sliding panel", None)
bpy.context.collection.objects.link(panel)
parts = []
for x in (-.45, .45):
    parts.append(box("Door stile", (x, -.045, 1.09), (.042, .056, 2.12), metal, .005))
for z in (.047, 2.135):
    parts.append(box("Door rail", (0, -.045, z), (.856, .056, .050), metal, .003))
parts.append(box("Fluted glass panel", (0, -.045, 1.09), (.868, .016, 2.045), glass, .003))
parts.append(box("Handle", (.38, -.095, 1.03), (.024, .045, .32), metal, .010))
for part in parts:
    part.parent = panel
for frame, x in ((1, -.64), (28, -.64), (100, .08), (114, .10), (144, .10)):
    panel.location.x = x
    panel.keyframe_insert(data_path="location", index=0, frame=frame)
for f in panel.animation_data.action.fcurves:
    for k in f.keyframe_points:
        k.interpolation = "BEZIER"
        k.handle_left_type = "AUTO_CLAMPED"
        k.handle_right_type = "AUTO_CLAMPED"

# A small, visibly illustrative obstruction inside the guide.
chip = material("Plaster fragment", (.58, .52, .42), .91)
micro_surface(chip, 90, .32, .004)
for i in range(5):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,
        radius=1, location=(.57 + i * .014, random.uniform(-.006, .006), .016))
    o = bpy.context.object
    o.name = "Guide debris"
    o.scale = (random.uniform(.008, .014), random.uniform(.005, .009), random.uniform(.008, .015))
    o.rotation_euler = (random.random(), random.random(), random.random())
    o.data.materials.append(chip)


def area(name, location, target, color, power, size, shape="DISK", size_y=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.color, data.shape, data.size = power, color, shape, size
    if size_y is not None:
        data.size_y = size_y
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


area("Warm daylight", (-2.2, -1.4, 3.6), (0, 0, .8), (1.0, .80, .60), 480, 3.0)
area("Cool edge light", (1.8, .8, 2.8), (0, 0, .8), (.65, .79, 1.0), 330, 2.0)
area("Long reflection", (0, -1.8, 2.5), (0, 0, .9), (1, .94, .84), 120, 2.2, "RECTANGLE", .25)
scene = bpy.context.scene
scene.world.color = (.15, .15, .15)
camera_data = bpy.data.cameras.new("Cinematic lens")
camera = bpy.data.objects.new("Cinematic camera", camera_data)
bpy.context.collection.objects.link(camera)
scene.camera = camera
camera_data.lens = 38
camera_data.dof.use_dof = True
camera_data.dof.aperture_fstop = 7.1
focus = bpy.data.objects.new("Focus target", None)
bpy.context.collection.objects.link(focus)
camera_data.dof.focus_object = focus
for frame, pos, target, lens in (
    (1, (-2.20, -3.55, 1.58), (-.64, 0, 1.08), 30),
    (48, (-1.25, -2.65, 1.25), (-.30, 0, .95), 36),
    (100, (.55, -1.35, .43), (.45, 0, .15), 47),
    (144, (.78, -.95, .22), (.56, 0, .025), 52),
):
    camera.location = pos
    camera.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    camera.keyframe_insert(data_path="location", frame=frame)
    camera.keyframe_insert(data_path="rotation_euler", frame=frame)
    camera_data.lens = lens
    camera_data.keyframe_insert(data_path="lens", frame=frame)
    focus.location = target
    focus.keyframe_insert(data_path="location", frame=frame)
for obj in (camera, camera_data, focus):
    for f in obj.animation_data.action.fcurves:
        for k in f.keyframe_points:
            k.handle_left_type = "AUTO_CLAMPED"
            k.handle_right_type = "AUTO_CLAMPED"

scene.render.engine = "CYCLES" if a.engine == "CYCLES" else "BLENDER_EEVEE_NEXT"
scene.cycles.samples = a.samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 4
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.render.resolution_x = a.width
scene.render.resolution_y = round(a.width * 9 / 16)
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.frame_end = a.frames
scene.frame_step = max(1, a.step)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
out = Path(a.output).resolve()
out.parent.mkdir(parents=True, exist_ok=True)
scene.render.image_settings.file_format = "PNG"
if a.still:
    scene.frame_set(a.frame)
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
else:
    scene.render.filepath = str(out / "frame_")
    bpy.ops.render.render(animation=True)
