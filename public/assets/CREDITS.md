# Third-party assets

Every file here is redistributable in this public repository. Sizes are as committed.

## People: `people/`

Built from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) by
`scripts/assets/build-people.mjs` (see `scripts/assets/people.config.mjs` for the exact source files).
Licence: MIT, © Microsoft Corporation (full text in `people/LICENSE-Rocketbox.md`). Meshes kept as shipped; faces at 1024 px and clothes at 768 px WebP, six dated outfits repainted (rules in the config), roughness
derived from the specular maps; motion clips trimmed, held in place, and resampled.

| File | Source |
| --- | --- |
| `m-shirt.glb` | `Assets/Avatars/Adults/Male_Adult_08` |
| `f-navy.glb` | `Assets/Avatars/Professions/Business_Female_01` |
| `m-denim.glb` | `Assets/Avatars/Adults/Male_Adult_12` |
| `f-pink.glb` | `Assets/Avatars/Adults/Female_Adult_01` |
| `m-sweater.glb` | `Assets/Avatars/Adults/Male_Adult_02` |
| `f-blouse.glb` | `Assets/Avatars/Adults/Female_Adult_05` |
| `m-white.glb` | `Assets/Avatars/Professions/Business_Male_06` |
| `f-jacket.glb` | `Assets/Avatars/Professions/Business_Female_02` |
| `m-tee.glb` | `Assets/Avatars/Adults/Male_Adult_16` |
| `f-blazer.glb` | `Assets/Avatars/Adults/Female_Adult_14` |
| `clips-m.glb`, `clips-f.glb` | `Assets/Animations/all_animations_max_motextr_static` and `_xy` (walks): sit at a table (neutral, thoughtful, scratch head), sit relaxed, stand, walk, talk, text on a phone, drink, stretch, cheer |

## Light: `env/`

| File | Source | Licence |
| --- | --- | --- |
| `office.hdr` | [Unfinished Office](https://polyhaven.com/a/unfinished_office) by Sergej Majboroda, Poly Haven; 1K HDR averaged down to 512 × 256 | CC0 |

## Trees: `trees/`

Billboard strips baked from Poly Haven models by `scripts/assets/bake-trees.mjs`: four views each, rendered in daylight at 512 px a view, saved as WebP.

| File | Source | Licence |
| --- | --- | --- |
| `tree_small_02.webp` | [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers, Poly Haven | CC0 |
| `island_tree_01.webp` | [Island Tree 01](https://polyhaven.com/a/island_tree_01) by Rob Tuytel and Rico Cilliers, Poly Haven | CC0 |
| `jacaranda_tree.webp` | [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) by Rob Tuytel and Rico Cilliers, Poly Haven | CC0 |

## Potted plants: `plants/`

Poly Haven glTF models, simplified with meshoptimizer (about 10k and 6k triangles), textures resized to 512 px WebP, saved as meshopt GLBs by `scripts/assets/build-model.mjs`.

| File | Source | Licence |
| --- | --- | --- |
| `potted_plant_01.glb` | [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) by Rico Cilliers, Poly Haven | CC0 |
| `potted_plant_02.glb` | [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) by Rico Cilliers, Poly Haven | CC0 |
| `potted_plant_04.glb` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) by James Ray Cock, Poly Haven (small succulent on tables) | CC0 |
| `money_tree.glb` | One plant from [Pachira Aquatica 01](https://polyhaven.com/a/pachira_aquatica_01) by Rob Tuytel and Rico Cilliers, Poly Haven | CC0 |
| `calathea.glb` | One plant from [Calathea Orbifolia 01](https://polyhaven.com/a/calathea_orbifolia_01) by Rob Tuytel and Rico Cilliers, Poly Haven | CC0 |

## Ground: `ground/`

Poly Haven diffuse maps at 1K, resized to 512 px WebP (the grass shifted greener and the paving desaturated a little).

| File | Source | Licence |
| --- | --- | --- |
| `grass.webp` | [Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni, Poly Haven | CC0 |
| `asphalt.webp` | [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) by Dimitrios Savva, Poly Haven | CC0 |
| `pavement.webp` | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) by Charlotte Baglioni, Poly Haven | CC0 |

## Furniture: `furniture/`

Poly Haven glTF models, lightly simplified with meshoptimizer, textures resized to 512 px WebP (256 px for the lamp), saved as meshopt GLBs by `scripts/assets/build-model.mjs`.

| File | Source | Licence |
| --- | --- | --- |
| `sofa_02.glb` | [Sofa 02](https://polyhaven.com/a/sofa_02) by Kirill Sannikov, Poly Haven | CC0 |
| `modern_arm_chair_01.glb` | [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01) by Vibrant Nordic, Poly Haven | CC0 |
| `modern_coffee_table_01.glb` | [Modern Coffee Table 01](https://polyhaven.com/a/modern_coffee_table_01) by Amin, Poly Haven | CC0 |
| `mid_century_lounge_chair.glb` | [Mid Century Lounge Chair](https://polyhaven.com/a/mid_century_lounge_chair) by Kuutti Siitonen, Poly Haven | CC0 |
| `modern_ceiling_lamp_01.glb` | [Modern Ceiling Lamp 01](https://polyhaven.com/a/modern_ceiling_lamp_01) by James Ray Cock, Poly Haven | CC0 |
| `coffee_table_round_01.glb` | [Coffee Table Round 01](https://polyhaven.com/a/coffee_table_round_01) by Ulan Cabanilla, Poly Haven | CC0 |
| `outdoor_table_chair_set_01.glb` | [Outdoor Table Chair Set 01](https://polyhaven.com/a/outdoor_table_chair_set_01) by James Ray Cock, Poly Haven (rooftop dining) | CC0 |

## Decor: `decor/`

| File | Source | Licence |
| --- | --- | --- |
| `wall_clock.glb` | [Wall Clock](https://polyhaven.com/a/wall_clock) by PierreB3D, Poly Haven | CC0 |
