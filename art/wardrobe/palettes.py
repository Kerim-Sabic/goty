"""Surgical Pillow 13 palette remapper for KayKit Adventurers 8x4 swatch sheets.

Leaves skin, hair/brows, eyes/black (and Mage hand skin (7,2)) untouched while
repainting armor, robes, hoods, capes, leather, fur, boots, and weapon cells
into Witlands' four realm themes:
  0 = Cloudbreak (brass & crimson)
  1 = Emberfall (dragon forge)
  2 = Frostveil (ice aurora)
  3 = Sunken Crown (pirate coral)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TEX_SRC = (
    ROOT
    / ".cache/models/KayKit-Character-Pack-Adventures-1.0-main"
    / "addons/kaykit_character_pack_adventures/Textures"
)
TEX_OUT = ROOT / ".cache/wardrobe/textures"

THEMES = {
    0: "Cloudbreak",
    1: "Emberfall",
    2: "Frostveil",
    3: "Sunken Crown",
}


def _hex(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _lerp_rgb(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(round(a[0] + (b[0] - a[0]) * t)),
        int(round(a[1] + (b[1] - a[1]) * t)),
        int(round(a[2] + (b[2] - a[2]) * t)),
    )


def paint_cell(
    img: Image.Image,
    col: int,
    row: int,
    top_hex: str,
    bot_hex: str,
    stripe_hex: str | None = None,
) -> None:
    """Fill one 8x4 swatch cell with a vertical gradient and optional glossy highlight stripe."""
    cw = img.width // 8
    ch = img.height // 4
    x0, y0 = col * cw, row * ch
    x1, y1 = x0 + cw, y0 + ch
    top = _hex(top_hex)
    bot = _hex(bot_hex)
    px = img.load()
    for y in range(y0, y1):
        t = (y - y0) / max(1, (ch - 1))
        c = _lerp_rgb(top, bot, t)
        for x in range(x0, x1):
            px[x, y] = c
    if stripe_hex:
        st = _hex(stripe_hex)
        sx0 = x0 + int(cw * 0.84)
        sx1 = x0 + int(cw * 0.96)
        sy0 = y0 + int(ch * 0.14)
        sy1 = y0 + int(ch * 0.88)
        for y in range(sy0, sy1):
            t = (y - sy0) / max(1, (sy1 - sy0))
            c = _lerp_rgb(st, _lerp_rgb(top, bot, t), 0.35)
            for x in range(sx0, sx1):
                px[x, y] = c


def _apply_map(base_name: str, cells: dict[tuple[int, int], tuple[str, str, str | None]], out_name: str) -> Path:
    im = Image.open(TEX_SRC / base_name).convert("RGB")
    for (col, row), (top, bot, stripe) in cells.items():
        paint_cell(im, col, row, top, bot, stripe)
    TEX_OUT.mkdir(parents=True, exist_ok=True)
    out = TEX_OUT / out_name
    im.save(out, format="PNG")
    return out


# Verified cell mappings from Blender UV analysis (never touch skin (0,0), hair (1,0), eyes (2,0), Mage hands (7,2)).
KNIGHT_PALETTES: dict[int, dict[tuple[int, int], tuple[str, str, str | None]]] = {
    0: {  # Cloudbreak: gleaming silver-steel, royal brass, crimson cape
        (3, 0): ("#D5E3F0", "#7E94AE", "#F7FBFF"),  # primary plate & helmet
        (7, 0): ("#FFC832", "#C98500", "#FFF0A8"),  # brass trim
        (4, 0): ("#5C6D84", "#364458", "#8BA0B8"),  # joint undersuit
        (7, 1): ("#3D4E68", "#202C42", "#627692"),  # undersuit legs
        (6, 0): ("#9A5630", "#5C3018", "#C87A48"),  # leather belt
        (0, 1): ("#E6324A", "#9E1028", "#FF7282"),  # crimson cape & rosette
        (1, 1): ("#FFC832", "#D99400", "#FFF2B2"),  # ribbon/trim
        (2, 1): ("#B9CCE0", "#6B82A0", "#EFF6FF"),  # chest ridge
        (3, 1): ("#DCE8F4", "#8298B2", "#FFFFFF"),  # blade / shield face
        (5, 1): ("#FFC21A", "#B87800", "#FFF0A0"),  # hilt / boss
        (6, 1): ("#D89620", "#8A5408", "#FFD564"),  # shield rim
        (2, 2): ("#FFC21A", "#9E6600", "#FFE98A"),  # pommel
    },
    1: {  # Emberfall: volcanic obsidian, forged bronze, molten vents
        (3, 0): ("#6A738A", "#2C3242", "#9AA5BF"),  # obsidian plate (crisp edge on #101A2B dark)
        (7, 0): ("#F5A43C", "#AA5412", "#FFD98A"),  # forged bronze trim
        (4, 0): ("#4B3A42", "#281E24", "#7C585E"),  # dark joints
        (7, 1): ("#462D32", "#26161A", "#7A454B"),  # dark ember undersuit
        (6, 0): ("#843E22", "#4A2010", "#BA5E38"),  # charred leather
        (0, 1): ("#FF5E24", "#A41614", "#FFA852"),  # molten ember cape
        (1, 1): ("#FFC21A", "#D95F00", "#FFE87A"),  # flame trim
        (2, 1): ("#FF8224", "#B83010", "#FFD064"),  # chest molten seam
        (3, 1): ("#787E92", "#3A3F50", "#B4BAD0"),  # forged blade
        (5, 1): ("#FF9E2C", "#B04208", "#FFE284"),  # bronze hilt
        (6, 1): ("#E0741E", "#84300A", "#FFBA56"),  # shield rim
        (2, 2): ("#FF5B1A", "#9C1C0A", "#FFB84D"),  # pommel
    },
    2: {  # Frostveil: platinum-ice, deeper glacier-blue shadows (high contrast on #EEF3FA light)
        (3, 0): ("#D4ECFF", "#6698CC", "#FFFFFF"),  # ice-platinum plate
        (7, 0): ("#2BC6EE", "#0E6EA6", "#A4F2FF"),  # frost-cyan trim
        (4, 0): ("#3D5C8C", "#203458", "#6F94C4"),  # glacier joints
        (7, 1): ("#274A80", "#14284E", "#527AB8"),  # cobalt legs
        (6, 0): ("#506490", "#2C3B60", "#8298C8"),  # slate-blue leather
        (0, 1): ("#8058FF", "#4624BE", "#BCA4FF"),  # aurora-violet cape
        (1, 1): ("#4CE6FF", "#148AC0", "#C8FAFF"),  # frost ribbon
        (2, 1): ("#82D8FF", "#3884C4", "#DDF6FF"),  # chest ridge
        (3, 1): ("#C8ECFF", "#589FD0", "#FFFFFF"),  # glacier blade
        (5, 1): ("#6B4DF6", "#3A22A4", "#B29DFF"),  # violet hilt
        (6, 1): ("#3EC8EC", "#16689E", "#BEF4FF"),  # ice shield rim
        (2, 2): ("#64ECFF", "#2080BC", "#DCFCFF"),  # pommel
    },
    3: {  # Sunken Crown: ocean-navy, gilded brass, vibrant reef coral
        (3, 0): ("#2C7EB4", "#14426E", "#6CC0F0"),  # sea-teal navy plate
        (7, 0): ("#FFCE38", "#C48208", "#FFF2A8"),  # gilded gold trim
        (4, 0): ("#1B5674", "#0E3148", "#3D89A8"),  # deep teal joints
        (7, 1): ("#173E5E", "#0C2238", "#2F6890"),  # navy undersuit
        (6, 0): ("#945630", "#542C16", "#C47D4A"),  # salt-worn leather
        (0, 1): ("#FF6858", "#BF292B", "#FFA89A"),  # reef-coral cape
        (1, 1): ("#26D4A8", "#0E8568", "#8CFFE0"),  # seafoam ribbon
        (2, 1): ("#FFD048", "#C48210", "#FFF0AA"),  # brass ridge
        (3, 1): ("#BFDDE8", "#5E8DA4", "#F2FBFF"),  # cutlass steel
        (5, 1): ("#FFCA28", "#B47800", "#FFF2A4"),  # gold hilt
        (6, 1): ("#E68B2E", "#8F4A10", "#FFC978"),  # brass rim
        (2, 2): ("#FF6352", "#AE2424", "#FFB0A2"),  # coral pommel
    },
}

MAGE_PALETTES: dict[int, dict[tuple[int, int], tuple[str, str, str | None]]] = {
    0: {  # Cloudbreak: royal indigo-violet, brass cuffs, crimson cape
        (0, 1): ("#6D52D8", "#39228C", "#A490FF"),  # robe
        (1, 1): ("#5C46BF", "#2E1C7A", "#9582F2"),  # hat
        (2, 1): ("#E0324A", "#941028", "#FF6E7E"),  # crimson cape
        (3, 0): ("#FFC832", "#C48000", "#FFF0A6"),  # cuff/trim brass
        (4, 0): ("#E8B024", "#A46A00", "#FFE28A"),  # buckle/trim
        (5, 0): ("#B85A26", "#70300E", "#E2864E"),  # leather belt/hat band
        (7, 1): ("#2A2654", "#151232", "#504A88"),  # under-robe
        (3, 2): ("#9A522A", "#562812", "#CC7C48"),  # boots
        (2, 2): ("#28D8FF", "#0E86B8", "#AEF6FF"),  # gem / book accent
        (5, 1): ("#A0602E", "#5C3014", "#CF884E"),  # staff shaft
        (3, 1): ("#FFD040", "#B87800", "#FFF0A6"),  # staff metal
        (1, 2): ("#FFF2D6", "#CBB898", "#FFFFFF"),  # pages
        (6, 2): ("#38E2FF", "#0E98C8", "#C8FAFF"),  # staff orb
    },
    1: {  # Emberfall: charcoal & ember-crimson robe, forged bronze
        (0, 1): ("#4A353E", "#261820", "#765460"),  # charcoal-plum robe
        (1, 1): ("#3E2A32", "#1F1218", "#6B4A56"),  # hat
        (2, 1): ("#FF5B22", "#9E1612", "#FFA44D"),  # molten cape
        (3, 0): ("#F5A438", "#A8520E", "#FFD882"),  # bronze cuffs
        (4, 0): ("#E27A22", "#8E3A08", "#FFC268"),  # bronze trim
        (5, 0): ("#8A3618", "#4A1808", "#BD5832"),  # belt
        (7, 1): ("#2F1D22", "#180D10", "#58343E"),  # under-robe
        (3, 2): ("#542B1E", "#2B140C", "#854834"),  # boots
        (2, 2): ("#FF8C1A", "#C42A08", "#FFE066"),  # magma gem
        (5, 1): ("#683824", "#361A0E", "#9C5A3C"),  # charred wood staff
        (3, 1): ("#F59832", "#A4480C", "#FFD678"),  # bronze staff metal
        (1, 2): ("#FFE8C4", "#C9A276", "#FFFFFF"),  # parchment pages
        (6, 2): ("#FFBC28", "#E64010", "#FFF09A"),  # molten orb
    },
    2: {  # Frostveil: glacier-white & aurora-violet robe, cyan trim
        (0, 1): ("#E6F4FF", "#90B6DC", "#FFFFFF"),  # glacier robe
        (1, 1): ("#7D5BFF", "#4322B8", "#C0A8FF"),  # aurora-violet hat
        (2, 1): ("#43C8F2", "#166EAB", "#B0F2FF"),  # frost cape
        (3, 0): ("#5EE8FF", "#1696C8", "#D0FBFF"),  # cyan cuffs
        (4, 0): ("#A082FF", "#5B38D8", "#DDD0FF"),  # aurora trim
        (5, 0): ("#3D6FA8", "#1E4270", "#76A8DE"),  # belt
        (7, 1): ("#2B4D80", "#162A52", "#557CB8"),  # under-robe
        (3, 2): ("#4B70A2", "#26406A", "#82A8D8"),  # boots
        (2, 2): ("#68F2FF", "#1A8CC8", "#DCFCFF"),  # ice gem
        (5, 1): ("#C8E6FA", "#6EA0C8", "#FFFFFF"),  # frosted wand shaft
        (3, 1): ("#8B6BFF", "#492AC0", "#CFC0FF"),  # aurora metal
        (1, 2): ("#F0FAFF", "#B4CEE6", "#FFFFFF"),  # pages
        (6, 2): ("#8EF8FF", "#28A6E0", "#FFFFFF"),  # ice star orb
    },
    3: {  # Sunken Crown: deep sea-teal navigator robe, coral cape, gold trim
        (0, 1): ("#16929C", "#0B4C5E", "#52D0CE"),  # sea-teal robe
        (1, 1): ("#146894", "#0A3656", "#4CA2CC"),  # navigator hat
        (2, 1): ("#FF6858", "#B82428", "#FFA89A"),  # reef-coral cape
        (3, 0): ("#FFD03A", "#C48408", "#FFF2A8"),  # gold cuffs
        (4, 0): ("#26D4A8", "#0E8568", "#92FFE0"),  # seafoam buckle
        (5, 0): ("#9E562E", "#582C14", "#CF8050"),  # leather belt
        (7, 1): ("#103A52", "#082032", "#286484"),  # under-robe
        (3, 2): ("#854A28", "#4A2612", "#B87042"),  # boots
        (2, 2): ("#FF725E", "#C42E2E", "#FFB8AA"),  # coral book/gem
        (5, 1): ("#9A6032", "#523016", "#C98B56"),  # driftwood staff
        (3, 1): ("#FFD240", "#B87A00", "#FFF4B0"),  # gold trident metal
        (1, 2): ("#FFF2DC", "#C8B89A", "#FFFFFF"),  # pages
        (6, 2): ("#FFE8D4", "#8CE6EA", "#FFFFFF"),  # glowing sea-pearl
    },
}

ROGUE_PALETTES: dict[int, dict[tuple[int, int], tuple[str, str, str | None]]] = {
    0: {  # Cloudbreak: crimson & slate scout, brass buckles
        (0, 1): ("#DE3448", "#8F1426", "#FF7684"),  # crimson tunic
        (1, 1): ("#3D5678", "#203048", "#6C88AE"),  # slate cloak/hood
        (5, 2): ("#E6D6BE", "#B49C7E", "#FFF6E6"),  # cream sleeves
        (5, 0): ("#8E4E28", "#4E2610", "#BF7848"),  # harness
        (6, 0): ("#783E20", "#401E0E", "#A86238"),  # belt/pouches
        (3, 0): ("#FFC832", "#BA7C00", "#FFF0A6"),  # brass collar/buckle
        (7, 1): ("#2D3C54", "#182234", "#506480"),  # trousers
        (3, 2): ("#7C4426", "#422210", "#AE6B42"),  # boots
        (2, 1): ("#DDE9F4", "#8298B0", "#FFFFFF"),  # knife blades
        (3, 1): ("#B8CBE0", "#687E98", "#F0F8FF"),  # crossbow metal
        (6, 1): ("#A05A2E", "#5C3014", "#CC804E"),  # wood grip
        (5, 1): ("#D98C28", "#8A4E0C", "#FFC868"),  # brass wrap
        (0, 2): ("#E6324A", "#9E1428", "#FF7888"),  # trim
        (6, 2): ("#4A586E", "#242C3A", "#8092AC"),  # smokebomb
    },
    1: {  # Emberfall: soot-obsidian hood, blazing ember lining
        (0, 1): ("#4A4656", "#23202C", "#787288"),  # obsidian tunic
        (1, 1): ("#FF5620", "#9E1612", "#FFA04A"),  # ember hood & cape
        (5, 2): ("#624242", "#342022", "#926664"),  # charred sleeves
        (5, 0): ("#7A341C", "#42180A", "#B25634"),  # harness
        (6, 0): ("#602818", "#341208", "#94462E"),  # belt
        (3, 0): ("#F5A438", "#A44E0E", "#FFD882"),  # bronze buckles
        (7, 1): ("#30262E", "#1A1218", "#584654"),  # trousers
        (3, 2): ("#54281C", "#2C120C", "#854632"),  # boots
        (2, 1): ("#FFAA30", "#CC2E10", "#FFF090"),  # molten dagger blades
        (3, 1): ("#6E7284", "#323644", "#A6ACC0"),  # crossbow metal
        (6, 1): ("#783820", "#3E1A0C", "#AC5C38"),  # grip
        (5, 1): ("#FF7224", "#A8240E", "#FFC05E"),  # wrap
        (0, 2): ("#FF6022", "#B01A12", "#FFB04E"),  # trim
        (6, 2): ("#FF9224", "#B8280C", "#FFE068"),  # ember bomb
    },
    2: {  # Frostveil: snow-white & icy teal-violet arctic hood
        (0, 1): ("#2094B8", "#104E72", "#68D4EE"),  # icy teal tunic
        (1, 1): ("#EEF7FF", "#A2C2E2", "#FFFFFF"),  # snow-white hood & cloak
        (5, 2): ("#DFF0FF", "#96B8DA", "#FFFFFF"),  # frost sleeves
        (5, 0): ("#566A98", "#303E62", "#889ECC"),  # slate harness
        (6, 0): ("#7852DC", "#462898", "#B296FF"),  # aurora-violet belt
        (3, 0): ("#54EEFF", "#1698C8", "#D0FCFF"),  # frost buckles
        (7, 1): ("#2A4A76", "#162A4C", "#547AB0"),  # trousers
        (3, 2): ("#3D608E", "#1E3456", "#6F98CA"),  # boots
        (2, 1): ("#C8F6FF", "#48AEE0", "#FFFFFF"),  # icicle blade
        (3, 1): ("#9BE6FF", "#3A8EC4", "#FFFFFF"),  # ice crossbow metal
        (6, 1): ("#5C7AA4", "#30486A", "#90B0D8"),  # grip
        (5, 1): ("#7D5BFF", "#4622B8", "#C4AEFF"),  # aurora wrap
        (0, 2): ("#50E8FF", "#1A8CC0", "#CCF8FF"),  # ice trim
        (6, 2): ("#8CF6FF", "#309ED8", "#FFFFFF"),  # frost bomb
    },
    3: {  # Sunken Crown: coral-red & deep-teal corsair with gold sash
        (0, 1): ("#FF6454", "#BA2428", "#FFA89A"),  # coral vest
        (1, 1): ("#167E94", "#0B4256", "#54BED0"),  # sea-teal cape
        (5, 2): ("#FFF2DC", "#CBB694", "#FFFFFF"),  # cream corsair sleeves
        (5, 0): ("#94522A", "#522A12", "#C47846"),  # harness
        (6, 0): ("#FFCA28", "#B87C00", "#FFF2A2"),  # gold sash/belt
        (3, 0): ("#FFD442", "#BE8008", "#FFF6B2"),  # gold buckles
        (7, 1): ("#153C5C", "#0B2238", "#2E648E"),  # navy trousers
        (3, 2): ("#7E4424", "#42200E", "#B26C42"),  # boots
        (2, 1): ("#DCECF4", "#7C9EB4", "#FFFFFF"),  # blades
        (3, 1): ("#FFCE38", "#B87A00", "#FFF2A6"),  # gilded metal
        (6, 1): ("#945428", "#502A12", "#C47A46"),  # grip
        (5, 1): ("#20CFA4", "#0E8266", "#88FFE0"),  # seafoam wrap
        (0, 2): ("#FF6E5C", "#B8282A", "#FFB8A8"),  # coral trim
        (6, 2): ("#22C8A4", "#0E7A64", "#8CFFE2"),  # sea bomb
    },
}

BARBARIAN_PALETTES: dict[int, dict[tuple[int, int], tuple[str, str, str | None]]] = {
    0: {  # Cloudbreak: crimson war-cloth, cream fur, brass-studded harness
        (0, 1): ("#DE2E46", "#8F1024", "#FF7080"),  # war cloth
        (1, 1): ("#C8283E", "#801020", "#F86678"),  # accents
        (2, 1): ("#FFF0D4", "#C8B08C", "#FFFFFF"),  # cream fur trim
        (7, 0): ("#E0324A", "#921226", "#FF7282"),  # cape & helm dome
        (6, 0): ("#96542C", "#542B14", "#C87C48"),  # leather harness
        (7, 2): ("#F4E2C2", "#BFA682", "#FFFFFF"),  # wrist wraps
        (3, 0): ("#FFC832", "#BA7C00", "#FFF0A6"),  # brass buckle/studs
        (7, 1): ("#384A66", "#1C283C", "#5F7494"),  # trousers
        (3, 2): ("#844824", "#46220E", "#B87042"),  # boots
        (2, 2): ("#DCE8F4", "#8096AE", "#FFFFFF"),  # axe steel
        (3, 1): ("#B8CBE0", "#667C96", "#F0F8FF"),  # shaft iron
        (5, 1): ("#9A5628", "#542B12", "#CC7E46"),  # wood grip
        (4, 1): ("#E0324A", "#961428", "#FF7484"),  # shield face
        (6, 1): ("#FFC832", "#B87A00", "#FFF0A6"),  # shield rim
        (0, 2): ("#E6EFF8", "#88A0BA", "#FFFFFF"),  # 2H axe edge
    },
    1: {  # Emberfall: volcanic charcoal, fiery crimson, dark ash fur, molten axe
        (0, 1): ("#FF5620", "#9E1612", "#FFA24D"),  # fiery cloth
        (1, 1): ("#4A3E46", "#251E24", "#766672"),  # charcoal trim
        (2, 1): ("#685A60", "#382E34", "#988890"),  # ash fur
        (7, 0): ("#443A46", "#201A24", "#726678"),  # obsidian cape & helm
        (6, 0): ("#7C381C", "#421A0A", "#B25A34"),  # forged leather
        (7, 2): ("#D96B28", "#82320C", "#FFB05C"),  # ember wraps
        (3, 0): ("#F5A438", "#A8520E", "#FFD882"),  # bronze studs
        (7, 1): ("#322830", "#1A1218", "#5A4856"),  # trousers
        (3, 2): ("#54281C", "#2B120C", "#854632"),  # boots
        (2, 2): ("#FF9E2C", "#C42A0E", "#FFEC84"),  # molten axe head
        (3, 1): ("#6E7284", "#323644", "#A4AAC0"),  # iron shaft
        (5, 1): ("#6E361E", "#38180C", "#A05634"),  # charred grip
        (4, 1): ("#FF5E22", "#9A1812", "#FFA850"),  # shield face
        (6, 1): ("#E88824", "#8F3C0A", "#FFCA6A"),  # bronze rim
        (0, 2): ("#FFB232", "#D0300E", "#FFF296"),  # 2H molten edge
    },
    2: {  # Frostveil: deep glacier-blue cloth, snow-white fur, platinum iron
        (0, 1): ("#2088CE", "#104A88", "#6AC8F8"),  # glacier cloth
        (1, 1): ("#7D5BFF", "#4422B8", "#C0AAFF"),  # aurora cloth accent
        (2, 1): ("#F4FAFF", "#B8D2EC", "#FFFFFF"),  # snow-white fur
        (7, 0): ("#D8EEFF", "#7AA6D0", "#FFFFFF"),  # platinum helm & cape
        (6, 0): ("#586C96", "#303E62", "#88A0CC"),  # slate leather
        (7, 2): ("#E6F6FF", "#9EC2E4", "#FFFFFF"),  # snow wraps
        (3, 0): ("#54ECFF", "#1692C4", "#D0FCFF"),  # cyan studs
        (7, 1): ("#284674", "#142648", "#5074AC"),  # trousers
        (3, 2): ("#426494", "#20365A", "#7299CC"),  # boots
        (2, 2): ("#A8F2FF", "#3A9AD0", "#FFFFFF"),  # ice axe blade
        (3, 1): ("#CAE6FA", "#6CA0CC", "#FFFFFF"),  # platinum shaft
        (5, 1): ("#6884AE", "#384E72", "#9AB6DE"),  # frost grip
        (4, 1): ("#7B5CFF", "#4022B0", "#BCA6FF"),  # aurora shield face
        (6, 1): ("#54ECFF", "#188CBE", "#CEFCFF"),  # ice rim
        (0, 2): ("#BAF8FF", "#3CA6DC", "#FFFFFF"),  # 2H ice edge
    },
    3: {  # Sunken Crown: sea-teal & coral cloth, gold treasure buckle
        (0, 1): ("#16929C", "#0B4C5E", "#52D0CE"),  # sea-teal cloth
        (1, 1): ("#FF6858", "#B82628", "#FFA89A"),  # coral accent
        (2, 1): ("#FFE8C8", "#C8A67C", "#FFFFFF"),  # bleached rope fur
        (7, 0): ("#FF6454", "#B82428", "#FFA89A"),  # coral cape & helm
        (6, 0): ("#8F502A", "#502812", "#C07644"),  # leather
        (7, 2): ("#26D4A8", "#0E8568", "#8CFFE0"),  # seafoam wraps
        (3, 0): ("#FFD23E", "#BE8008", "#FFF4AE"),  # gold buckle/studs
        (7, 1): ("#153C5C", "#0B2238", "#2E648E"),  # trousers
        (3, 2): ("#7E4424", "#42200E", "#B26C42"),  # boots
        (2, 2): ("#FFD03A", "#B87A00", "#FFF2A6"),  # gold anchor-axe
        (3, 1): ("#FFCE38", "#B07408", "#FFF2A8"),  # brass shaft
        (5, 1): ("#8E5228", "#4E2812", "#BE7A46"),  # driftwood grip
        (4, 1): ("#188CA0", "#0C485C", "#58CCE0"),  # compass shield face
        (6, 1): ("#FFD23E", "#B87A00", "#FFF4AE"),  # gold shield rim
        (0, 2): ("#FFE066", "#C48208", "#FFF8C4"),  # 2H gold edge
    },
}

HERO_SPECS = {
    "knight": ("knight_texture.png", KNIGHT_PALETTES),
    "mage": ("mage_texture.png", MAGE_PALETTES),
    "rogue": ("rogue_texture.png", ROGUE_PALETTES),
    "barbarian": ("barbarian_texture.png", BARBARIAN_PALETTES),
}


def generate_all() -> dict[tuple[str, int], Path]:
    paths: dict[tuple[str, int], Path] = {}
    for hero, (base_png, palettes) in HERO_SPECS.items():
        for variant in range(4):
            out = _apply_map(base_png, palettes[variant], f"{hero}-{variant}.png")
            paths[(hero, variant)] = out
    return paths


if __name__ == "__main__":
    generated = generate_all()
    print(f"Generated {len(generated)} palette textures in {TEX_OUT}")
