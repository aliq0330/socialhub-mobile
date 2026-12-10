# Avatar data model

> **2026-12-10: the 2D avatar was removed.** The 2D editor (10 screens), its SVG renderer, catalogue, saved looks, favourites and
> thumbnails were deleted from the app at the owner's request; everyone now has the 3D avatar from the creator
> (`docs/AVATAR-CREATOR.md`, `avatars.creator_config`). The database tables and columns below are **kept unchanged** (no data was
> dropped; the app no longer reads or writes the 2D columns). This page is kept as history.

An avatar is **data**, not a picture and not a 3D file. The same JSON is drawn by the 2D renderer today and can be
drawn by a Three.js renderer later. Nothing in it names a renderer.

## `AvatarConfig` (schemaVersion 1)

```json
{
  "schemaVersion": 1,
  "assetVersion": "1",
  "characterType": "feminine",
  "bodyModelId": "body.feminine.v1",
  "skin": { "tone": "tan" },
  "body": { "build": "average", "height": 1, "head": 1, "shoulders": 1 },
  "face": { "shape": "oval", "eyeShape": "almond", "eyeColor": "brown", "brow": "soft", "nose": "small", "lips": "full", "chin": "round" },
  "hair": { "style": "bob", "color": "brown" },
  "facialHair": { "style": "none", "color": "brown" },
  "outfit": { "slots": { "top": { "itemId": "top.tee", "colorId": "blue" } } },
  "accessories": { "slots": { "glasses": { "itemId": "glasses.round", "colorId": "black" } } },
  "animation": { "idle": "idle" }
}
```

- Everything is an **id** into the catalogue (`src/features/avatar/catalog`). No pixels, no hex values, no file paths.
- Proportions (`height`, `head`, `shoulders`) are numbers 1 = default, with ranges in `BODY_RANGES` and a CHECK in the database.
- **Slots** are `top, bottom, shoes, outerwear, fullBody` and `hat, glasses, bag, jewelry, accessory`. Browsing categories
  (suit, dress, wedding dress, sportswear, casualwear...) are a separate concept that map onto slots: suits, dresses and gowns
  all occupy `fullBody`.
- A `fullBody` item hides top and bottom **without deleting them**. Taking the dress off brings the previous top and bottom back.
  Choosing a top or bottom while a dress is worn removes the dress (the user asked to wear separates).

## Rules (all in `domain/avatarLogic.ts`, pure and unit-tested)

| Rule | Behaviour |
| --- | --- |
| `normalizeAvatarConfig(any)` | Never throws. Repairs missing parts, keeps **unknown ids** (an older app can open a newer avatar without destroying it) |
| `validateAvatarConfig` | Returns readable problems; used before every save |
| `setCharacterType` | Resets only options that do not exist for the new type, removes only items that do not fit, and **reports what changed** (shown to the user) |
| `equipItem / unequipSlot / recolorSlot` | Each changes one slot only |
| `snapshotLook / applyLook` | A look is the outfit and accessories only; applying it never changes body or face |
| `configsEqual` | Key-order independent, used for "unsaved changes" |

## Storage

`public.avatars`: one row per user (unique `user_id`). The config is split over jsonb columns (`face_config`, `hair_config`, `skin_config`, `body_config`,
`outfit_config`, `accessories_config`, `animation_config`) plus `character_type`, `body_model_id`, `config_version`, `asset_version`, `thumbnail_url`.
Size and "must be an object" CHECKs, and a rule that `thumbnail_url` may only point into the user's own folder. `configToRow / rowToConfig` map between the two.

`avatar_saved_looks` (max 30 per user, enforced by trigger), `user_favorites` (kinds `outfit_item, saved_look, user, venue`; max 300), `avatar_assets` (asset registry).

## Versioning

- `schemaVersion` changes the **shape** of the JSON. A new version means a migration function in `normalizeAvatarConfig`, never a silent reinterpretation.
- `assetVersion` / the catalogue `version` change the **content** (new items). New items never need a migration, because they are just new ids.
- New character types are new entries in `catalog.characterTypes`; no schema change.

## Thumbnails

On save the preview (portrait framing) is captured to a PNG, uploaded to `avatar-thumbnails/<user id>/<time>.png` (1 MB, jpeg/png/webp, owner-only)
and its public URL stored in `avatars.thumbnail_url`. Capture failure never blocks saving the avatar.
