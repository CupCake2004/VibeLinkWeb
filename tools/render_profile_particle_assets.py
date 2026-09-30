"""Render static transparent Profile particle-wave assets with Blender.

This file is an offline asset-generation tool. It is never imported by the
VibeLink frontend and deliberately contains no animation loop.
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import bpy


OUTPUT_DIRECTORY = Path(sys.argv[-1]).resolve()


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    for collection in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.node_groups,
    ):
        for block in list(collection):
            if block.users == 0:
                collection.remove(block)


def make_emission_material(
    name: str,
    color: tuple[float, float, float],
    strength: float,
    opacity: float,
) -> bpy.types.Material:
    material = bpy.data.materials.new(name)
    material.use_nodes = True

    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*color, 1.0)
    emission.inputs["Strength"].default_value = strength
    mix = nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = opacity

    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], output.inputs[0])
    return material


def add_point_cloud(
    name: str,
    points: list[tuple[float, float, float]],
    radius: float,
    material: bpy.types.Material,
) -> None:
    mesh = bpy.data.meshes.new(f"{name}Mesh")
    mesh.from_pydata(points, [], [])
    mesh.update()

    object_ = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(object_)

    modifier = object_.modifiers.new(name=f"{name}Particles", type="NODES")
    node_group = bpy.data.node_groups.new(f"{name}Geometry", "GeometryNodeTree")
    modifier.node_group = node_group

    node_group.interface.new_socket(
        name="Geometry",
        in_out="INPUT",
        socket_type="NodeSocketGeometry",
    )
    node_group.interface.new_socket(
        name="Geometry",
        in_out="OUTPUT",
        socket_type="NodeSocketGeometry",
    )

    nodes = node_group.nodes
    links = node_group.links
    group_input = nodes.new("NodeGroupInput")
    group_output = nodes.new("NodeGroupOutput")
    mesh_to_points = nodes.new("GeometryNodeMeshToPoints")
    mesh_to_points.mode = "VERTICES"
    mesh_to_points.inputs["Radius"].default_value = radius

    sphere = nodes.new("GeometryNodeMeshIcoSphere")
    sphere.inputs["Radius"].default_value = radius
    sphere.inputs["Subdivisions"].default_value = 1

    set_material = nodes.new("GeometryNodeSetMaterial")
    set_material.inputs["Material"].default_value = material
    instances = nodes.new("GeometryNodeInstanceOnPoints")

    links.new(group_input.outputs["Geometry"], mesh_to_points.inputs["Mesh"])
    links.new(mesh_to_points.outputs["Points"], instances.inputs["Points"])
    links.new(sphere.outputs["Mesh"], set_material.inputs["Geometry"])
    links.new(set_material.outputs["Geometry"], instances.inputs["Instance"])
    links.new(instances.outputs["Instances"], group_output.inputs["Geometry"])


def add_filaments(
    name: str,
    paths: list[list[tuple[float, float, float]]],
    material: bpy.types.Material,
    width: float,
) -> None:
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = width
    curve.bevel_resolution = 0
    curve.resolution_u = 1
    curve.materials.append(material)

    for coordinates in paths:
        spline = curve.splines.new("POLY")
        spline.points.add(len(coordinates) - 1)
        for point, coordinate in zip(spline.points, coordinates):
            point.co = (*coordinate, 1.0)

    object_ = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(object_)


def configure_scene(width: int, height: int, view_height: float = 6.0) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.film_transparent = True
    scene.render.use_file_extension = True
    scene.render.image_settings.compression = 35

    scene.view_settings.look = "None"
    scene.view_settings.view_transform = "Standard"

    camera_data = bpy.data.cameras.new("ProfileParticleCamera")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = view_height
    camera = bpy.data.objects.new("ProfileParticleCamera", camera_data)
    camera.location = (0.0, 0.0, 10.0)
    camera.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.scene.collection.objects.link(camera)
    scene.camera = camera


def edge_weight(x: float, left: float, right: float, softness: float) -> float:
    left_fade = min(1.0, max(0.0, (x - left) / softness))
    right_fade = min(1.0, max(0.0, (right - x) / softness))
    return left_fade * right_fade


def hero_center(x: float) -> float:
    valley = -0.82 * math.exp(-((x - 0.1) / 2.5) ** 2)
    crest = 1.22 * math.exp(-((x - 6.2) / 2.35) ** 2)
    return 0.72 + valley + crest + 0.18 * math.sin(x * 0.82)


def build_hero() -> None:
    random.seed(42071)
    point_material = make_emission_material(
        "HeroMagentaPoints",
        (1.0, 0.015, 0.36),
        1.25,
        0.52,
    )
    dust_material = make_emission_material(
        "HeroVioletDust",
        (0.48, 0.03, 1.0),
        0.82,
        0.24,
    )
    line_material = make_emission_material(
        "HeroFineFilaments",
        (1.0, 0.04, 0.48),
        1.1,
        0.08,
    )

    points: list[tuple[float, float, float]] = []
    dust: list[tuple[float, float, float]] = []
    left, right = -9.8, 11.2

    while len(points) < 22_000:
        x = random.uniform(left, right)
        right_density = 0.24 + 0.76 / (1.0 + math.exp(-(x - 0.8) * 0.62))
        if random.random() > right_density * edge_weight(x, left, right, 1.4):
            continue
        crest_density = math.exp(-((x - 5.8) / 3.5) ** 2)
        band = 0.055 + 0.22 * crest_density + 0.08 * math.exp(-((x - 0.2) / 3.0) ** 2)
        layer = random.choice((-1.0, -0.45, 0.0, 0.48, 1.0))
        layered_offset = layer * band * (0.72 + 0.28 * math.sin(x * 1.5 + layer))
        y = hero_center(x) + layered_offset + random.gauss(0.0, band * 0.48)
        points.append((x, y, random.uniform(-0.08, 0.08)))

    while len(dust) < 34_000:
        x = random.uniform(left - 0.8, right + 0.3)
        if random.random() > edge_weight(x, left - 0.8, right + 0.3, 1.8):
            continue
        envelope = 0.13 + 0.46 * math.exp(-((x - 5.4) / 4.1) ** 2)
        y = hero_center(x) + random.gauss(0.0, envelope)
        dust.append((x, y, random.uniform(-0.16, 0.04)))

    paths: list[list[tuple[float, float, float]]] = []
    for path_index in range(5):
        phase = random.uniform(-math.pi, math.pi)
        offset = random.uniform(-0.2, 0.2)
        path = []
        for step in range(170):
            x = left + (right - left) * step / 169
            y = (
                hero_center(x)
                + offset * (0.65 + 0.35 * math.sin(x * 0.42 + phase))
                + 0.025 * math.sin(x * (1.2 + path_index * 0.012) + phase)
            )
            path.append((x, y, 0.11 + path_index * 0.0004))
        paths.append(path)

    add_point_cloud("HeroCorePoints", points, 0.0038, point_material)
    add_point_cloud("HeroDustPoints", dust, 0.0019, dust_material)
    add_filaments("HeroFilaments", paths, line_material, 0.00065)


def impression_centers(x: float) -> tuple[float, float, float]:
    base = -2.16 + 0.12 * (x + 6.0) + 0.30 * math.sin((x + 3.6) * 0.9)
    middle = base + 0.76 * math.exp(-((x - 0.7) / 2.5) ** 2)
    rising = base + 2.25 * math.exp(-((x - 5.1) / 1.72) ** 2)
    return base, middle, rising


def build_impression() -> None:
    random.seed(88419)
    point_material = make_emission_material(
        "ImpressionMagentaPoints",
        (1.0, 0.012, 0.42),
        1.25,
        0.50,
    )
    dust_material = make_emission_material(
        "ImpressionVioletDust",
        (0.43, 0.035, 1.0),
        0.86,
        0.22,
    )
    line_material = make_emission_material(
        "ImpressionFineFilaments",
        (1.0, 0.025, 0.50),
        1.08,
        0.08,
    )

    points: list[tuple[float, float, float]] = []
    dust: list[tuple[float, float, float]] = []
    left, right = -5.9, 6.35

    while len(points) < 23_000:
        x = random.uniform(left, right)
        density = 0.16 + 0.84 / (1.0 + math.exp(-(x + 1.8) * 0.82))
        if random.random() > density * edge_weight(x, left, right, 1.15):
            continue
        centers = impression_centers(x)
        layer_index = random.choices((0, 1, 2), weights=(0.29, 0.34, 0.37))[0]
        center = centers[layer_index]
        band = 0.07 + 0.10 * layer_index + 0.13 * math.exp(-((x - 4.7) / 2.2) ** 2)
        y = center + random.gauss(0.0, band)
        points.append((x, y, random.uniform(-0.08, 0.08)))

    while len(dust) < 35_000:
        x = random.uniform(left - 0.25, right)
        if random.random() > edge_weight(x, left - 0.25, right, 1.35):
            continue
        center = random.choice(impression_centers(x))
        y = center + random.gauss(0.0, 0.24 + 0.12 * max(0.0, x / right))
        dust.append((x, y, random.uniform(-0.16, 0.03)))

    paths: list[list[tuple[float, float, float]]] = []
    for layer_index in range(3):
        for path_index in range(3):
            offset = (path_index - 1.0) * (0.042 + layer_index * 0.01)
            phase = random.uniform(-math.pi, math.pi)
            path = []
            for step in range(145):
                x = left + (right - left) * step / 144
                center = impression_centers(x)[layer_index]
                y = center + offset + 0.018 * math.sin(x * 1.35 + phase)
                path.append((x, y, 0.1 + layer_index * 0.01))
            paths.append(path)

    add_point_cloud("ImpressionCorePoints", points, 0.0037, point_material)
    add_point_cloud("ImpressionDustPoints", dust, 0.0020, dust_material)
    add_filaments("ImpressionFilaments", paths, line_material, 0.0007)


def render_asset(name: str, width: int, height: int, builder) -> None:
    clear_scene()
    configure_scene(width, height)
    builder()
    output_path = OUTPUT_DIRECTORY / name
    bpy.context.scene.render.filepath = str(output_path)
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {output_path}")


def main() -> None:
    OUTPUT_DIRECTORY.mkdir(parents=True, exist_ok=True)
    render_asset("profile-hero-particle-wave-v2.png", 2880, 720, build_hero)
    render_asset(
        "profile-first-impression-wave-v2.png",
        1920,
        900,
        build_impression,
    )


if __name__ == "__main__":
    main()
