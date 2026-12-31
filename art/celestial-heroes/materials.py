"""Blender 5.2 celestial shader library & alpha-safe compositor bloom."""

from __future__ import annotations

from pathlib import Path
import sys
import bpy

REALM_DIR = Path(__file__).resolve().parents[1] / "realm"
if str(REALM_DIR) not in sys.path:
    sys.path.insert(0, str(REALM_DIR))

from sculpt import rgb  # noqa: E402


def _hex_rgba(hex_code: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    c = rgb(hex_code.lstrip("#*!="))
    return (c[0], c[1], c[2], alpha)


def make_celestial_material(
    name: str,
    base_hex: str,
    *,
    metallic: float = 0.0,
    roughness: float = 0.35,
    specular: float = 0.45,
    coat: float = 0.0,
    coat_roughness: float = 0.12,
    coat_tint: str | None = None,
    thin_film_nm: float = 0.0,
    thin_film_ior: float = 1.45,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    fresnel_rim_hex: str | None = None,
    fresnel_strength: float = 0.0,
    fresnel_power: float = 0.38,
    alpha: float = 1.0,
) -> bpy.types.Material:
    """Create a rich Blender 5.2 Principled BSDF celestial material with optional iridescence and Fresnel rim glow."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    base_rgba = _hex_rgba(base_hex, 1.0)
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = specular
    if coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
        if coat_tint:
            bsdf.inputs["Coat Tint"].default_value = _hex_rgba(coat_tint, 1.0)
    if thin_film_nm > 0.0:
        bsdf.inputs["Thin Film Thickness"].default_value = thin_film_nm
        bsdf.inputs["Thin Film IOR"].default_value = thin_film_ior
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha

    if fresnel_rim_hex and fresnel_strength > 0.0:
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = fresnel_power
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "EASE"
        e0, e1 = ramp.color_ramp.elements[0], ramp.color_ramp.elements[1]
        e0.position = 0.18
        e0.color = (0.0, 0.0, 0.0, 1.0)
        e1.position = 0.88
        e1.color = (1.0, 1.0, 1.0, 1.0)
        nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])

        if emission_hex and emission_strength > 0.0:
            # Blend core emission color into luminous rim emission color + boost strength on silhouettes.
            mix_col = nt.nodes.new("ShaderNodeMix")
            mix_col.data_type = "RGBA"
            mix_col.inputs["A"].default_value = _hex_rgba(emission_hex, 1.0)
            mix_col.inputs["B"].default_value = _hex_rgba(fresnel_rim_hex, 1.0)
            nt.links.new(ramp.outputs["Color"], mix_col.inputs["Factor"])
            nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Emission Color"])

            map_str = nt.nodes.new("ShaderNodeMapRange")
            map_str.inputs["From Min"].default_value = 0.0
            map_str.inputs["From Max"].default_value = 1.0
            map_str.inputs["To Min"].default_value = emission_strength
            map_str.inputs["To Max"].default_value = emission_strength + fresnel_strength
            nt.links.new(ramp.outputs["Color"], map_str.inputs["Value"])
            nt.links.new(map_str.outputs["Result"], bsdf.inputs["Emission Strength"])
        else:
            bsdf.inputs["Emission Color"].default_value = _hex_rgba(fresnel_rim_hex, 1.0)
            mult = nt.nodes.new("ShaderNodeMath")
            mult.operation = "MULTIPLY"
            mult.inputs[1].default_value = fresnel_strength
            nt.links.new(ramp.outputs["Color"], mult.inputs[0])
            nt.links.new(mult.outputs["Value"], bsdf.inputs["Emission Strength"])
    elif emission_hex and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = _hex_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    return m


def make_gradient_emissive_material(
    name: str,
    core_hex: str,
    tip_hex: str,
    *,
    base_emission: float = 2.6,
    tip_emission: float = 0.9,
    alpha_head: float = 0.95,
    alpha_tail: float = 0.0,
) -> bpy.types.Material:
    """UV-X gradient luminous shader for comet trails & aurora veils (u=0 bright head -> u=1 wispy fade)."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    uv = nt.nodes.new("ShaderNodeUVMap")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "EASE"
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = _hex_rgba(core_hex, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = _hex_rgba(tip_hex, 1.0)
    nt.links.new(sep.outputs["X"], ramp.inputs["Fac"])

    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])

    em_map = nt.nodes.new("ShaderNodeMapRange")
    em_map.inputs["From Min"].default_value = 0.0
    em_map.inputs["From Max"].default_value = 1.0
    em_map.inputs["To Min"].default_value = base_emission
    em_map.inputs["To Max"].default_value = tip_emission
    nt.links.new(sep.outputs["X"], em_map.inputs["Value"])
    nt.links.new(em_map.outputs["Result"], bsdf.inputs["Emission Strength"])

    a_map = nt.nodes.new("ShaderNodeMapRange")
    a_map.clamp = True
    a_map.inputs["From Min"].default_value = 0.0
    a_map.inputs["From Max"].default_value = 1.0
    a_map.inputs["To Min"].default_value = alpha_head
    a_map.inputs["To Max"].default_value = alpha_tail
    nt.links.new(sep.outputs["X"], a_map.inputs["Value"])
    nt.links.new(a_map.outputs["Result"], bsdf.inputs["Alpha"])

    bsdf.inputs["Roughness"].default_value = 0.25
    bsdf.inputs["Specular IOR Level"].default_value = 0.1
    return m


def modulate_material_emission(mat: bpy.types.Material, base_strength: float, pulse: float) -> None:
    """Safely pulse a material's emission strength when unlinked (static) or via MapRange To Min/Max."""
    if not mat or not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if not bsdf:
        return
    sock = bsdf.inputs["Emission Strength"]
    if not sock.is_linked:
        sock.default_value = max(0.0, base_strength * pulse)
    else:
        src_node = sock.links[0].from_node
        if src_node.bl_idname == "ShaderNodeMapRange":
            src_node.inputs["To Min"].default_value = max(0.0, base_strength * pulse)
            src_node.inputs["To Max"].default_value = max(0.0, (base_strength + 1.1) * pulse)


def setup_compositor_bloom(
    sc: bpy.types.Scene,
    *,
    strength: float = 0.24,
    threshold: float = 1.45,
    size: float = 0.22,
    alpha_boost: float = 0.42,
) -> None:
    """Configure Blender 5.2 compositor Bloom glare with alpha expansion for transparent RGBA exports."""
    ng = bpy.data.node_groups.new("CelestialComp", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    sc.compositing_node_group = ng
    sc.render.use_compositing = True

    rl = ng.nodes.new("CompositorNodeRLayers")
    gl = ng.nodes.new("CompositorNodeGlare")
    gl.inputs["Type"].default_value = "Bloom"
    gl.inputs["Quality"].default_value = "High"
    gl.inputs["Threshold"].default_value = threshold
    gl.inputs["Smoothness"].default_value = 0.28
    gl.inputs["Strength"].default_value = strength
    gl.inputs["Size"].default_value = size
    ng.links.new(rl.outputs["Image"], gl.inputs["Image"])

    bw = ng.nodes.new("CompositorNodeRGBToBW")
    ng.links.new(gl.outputs["Glare"], bw.inputs["Image"])

    math_cls = "ShaderNodeMath"
    try:
        mul = ng.nodes.new(math_cls)
    except RuntimeError:
        math_cls = "CompositorNodeMath"
        mul = ng.nodes.new(math_cls)
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = alpha_boost
    ng.links.new(bw.outputs["Val"], mul.inputs[0])

    add = ng.nodes.new(math_cls)
    add.operation = "ADD"
    add.use_clamp = True
    ng.links.new(rl.outputs["Alpha"], add.inputs[0])
    ng.links.new(mul.outputs["Value"], add.inputs[1])

    sa = ng.nodes.new("CompositorNodeSetAlpha")
    sa.inputs["Type"].default_value = "Replace Alpha"
    ng.links.new(gl.outputs["Image"], sa.inputs["Image"])
    ng.links.new(add.outputs["Value"], sa.inputs["Alpha"])

    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(sa.outputs["Image"], out.inputs["Image"])
