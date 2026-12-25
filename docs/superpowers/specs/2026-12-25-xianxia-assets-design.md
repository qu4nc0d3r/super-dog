# Xianxia asset kit: design and plan

**Goal:** a reusable 16-bit asset kit for Vietnamese videos that analyse and explain "Phàm Nhân Tu Tiên",
published on a separate donghua channel. Story retelling is a non-goal for now.

**Decided with the user:** the channel does analysis and explanation. **Assumed:** channel name "Donghua" until
the user gives one (one line in `engine/ui/watermark.mjs`).

**Constraints**
- All art is drawn from scratch. No frames, traced costumes or logos from the donghua, novel covers or live action.
- `AGENTS.md` applies: PixelBuffer only, pure function of `t` and `seed`, 5-step shading, 1px outline, dithered backdrops.
- Existing episodes keep their exact pixels. `pham-nhan-tu-tien` keeps its private helpers and is not migrated.

**Approaches**
1. *Shared engine module* (picked): `engine/gfx/xianxia/`, reached through `createXianxiaKit(state)`.
2. Copy helpers from episode to episode: quick, but fixes and looks drift apart.
3. Generated images: against the engine's pixel art and the repo's no-binaries rule.

## Interfaces

| Part | File | API |
|---|---|---|
| Rig | `engine/gfx/characters.mjs` | outfit `robe`; hair `topknot`, `long`; poses `seal`, `cast`, `meditate`; `beard`, `ornament`, `mark`, `accent`, `sash` |
| Cast (6) | `xianxia/cast.mjs` | `kit.person(id, options)`, `kit.flying(id, options)` |
| Backdrops (6) | `xianxia/backdrops.mjs` | `kit.backdrop(id)` |
| Props (8) | `xianxia/props.mjs` | `kit.prop(id, { x, y, scale, t })` |
| Effects (5) | `xianxia/effects.mjs` | `kit.effect(id, { x, y, progress, ... })` |
| Realms | `xianxia/realms.mjs` | `realmMeter(from, to)`, a stage-aware HUD meter |
| Palette | `palettes.mjs` | `xianxia_jade` |
| Channel mark | `ui/watermark.mjs` | `meta.channel`, default `giai_ma_quanh_ta` |
| Gallery | `engine/xianxia-gallery.html` | animated page of every asset |

## Plan

- [x] Channel mark, stage meter and palette, with validator checks
- [x] Rig extension
- [x] Props, effects, backdrops, cast, kit
- [x] Gallery, guide and rules
- [x] Check: old episodes pixel-identical, full test suite, every asset looked at

## Review focus

- Unknown asset, realm or channel id: throws and lists the valid ids.
- Frames drawn out of order: identical pixels for the same `t`.
- Props drawn partly off-screen or at small scale: no throw.
- A meter crossing a realm boundary: the bar does not change width.
