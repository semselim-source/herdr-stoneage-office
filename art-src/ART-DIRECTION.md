# MASTER ART DIRECTION — PREHISTORIC AI OFFICE (owner, 2026-12-11)

Every new asset for the Taş Devri Ofisi follows this. Prompts start with the "prompt prefix" below.

## Visual consistency
- Fixed three-quarter top-down camera perspective.
- Consistent character proportions and object scale.
- Unified earthy color palette with controlled accent colors.
- Crisp, deliberate pixel clusters; consistent 1–2 pixel outlines.
- Upper-left directional lighting; consistent contact shadows.
- Clear, recognizable silhouettes; highly readable at native game resolution.
- Original character and object designs.

## Technical requirements
- Transparent RGBA background, no background scenery.
- No baked gradients, no anti-aliasing, no blurry pixels, no inconsistent pixel sizes.
- No unwanted text, logos or watermarks; no cropped objects or body parts; no inconsistent perspective.
- Separate object, shadow and lighting layers where supported.

## Animation requirements
- Consistent anatomy across frames; identical canvas dimensions; fixed ground anchor and pivot.
- Consistent scale, lighting and palette; equally sized cells; no jitter, no morphing.
- Seamless loops where appropriate; game-ready sequences.

## Originality
No existing copyrighted characters, recognizable franchise designs, signature costumes, logos or iconic vehicles.
A completely original prehistoric-technology universe with its own identity.

## Quality target
Professional commercial indie game quality, expressive animation, environmental storytelling, strict pixel-art consistency.

## Prompt prefix (used for every generation)
"Original premium 32-bit pixel art game asset for a humorous prehistoric office with stone-age versions of modern
technology. Fixed three-quarter top-down camera, upper-left lighting, earthy palette with controlled accents, crisp
pixel clusters, consistent 1–2 px dark outline, no anti-aliasing, no gradients, no text, transparent background,
nothing cropped."

## Pipeline notes (how the build enforces it)
- `build.py` / `build_props.py` scale with `-filter point` (no smoothing) and threshold alpha at 50 % (hard edges).
- Contact shadows are drawn by the game (soft ellipses), so sprites carry none.
- Audit before shipping: no opaque/near-white background pixels in any frame (Python loop, not zsh "$f[$i]").
