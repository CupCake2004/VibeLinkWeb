# Profile reference asset preparation

Built-in image editor; background-extraction edits, not a new wave design.
The owner-supplied PNGs are RGB: their grey checkerboard is baked into the pixels.
The edited outputs were verified RGBA with zero-alpha pixels, then converted to
WebP using `export_profile_reference_assets.py`. The app uses only static WebP.

## Hero edit prompt

Use case: background-extraction. Image 1 is the edit target, an EXISTING finished website decorative particle wave. Remove ONLY the baked grey/white checkerboard background and its grey warped patches, replacing them with actual transparent alpha. Preserve the exact existing thin irregular horizontal ribbon outline, its depressed center, sparse purple tail on the left, bright magenta knot at upper right, very fine branching filaments, diffuse magenta/purple glow and tiny numerous dots. Do NOT redraw or design a different wave. Keep same wide aspect ratio, position, contours, scale and empty areas as source. Pixels outside the original colored wave must be genuinely transparent (alpha 0), NOT black, white, grey, or a simulated checkerboard. Within glow preserve fine semitransparent edges and particles. No objects, no text, no added white stars, no new structure. Output one clean transparent raster cutout of only this exact original colored wave.

## First Impression edit prompt

Use case: background-extraction. Image 1 is the edit target, a finished website decorative particle-wave image. Remove ONLY the fake grey/white checkerboard and all its warped grey background patches. Replace background with REAL TRANSPARENCY in alpha channel. Preserve the exact original THREE overlapping flowing magenta/violet ribbons, their smooth edges and intersections, many tiny particles, fine luminous lines and diffuse glow. Preserve original contours, composition, relative positions and scale: empty upper-left, first violet shallow mound at lower-left, bright magenta intersecting waves at lower center/right and large ribbon climbing to the top-right. Do not redesign, enlarge, add white stars or change geometry. No added elements. The result must be only the original colored wave extracted onto actual transparent alpha. Background must not be black, white, grey or painted checkerboard; alpha 0 outside, smoothly partial alpha in glow. One landscape raster cutout, same aspect ratio as source.

## Runtime layering

Card stain → faint texture → separate point field → neutral raster detail →
theme-gradient alpha tint → readability shield → unfiltered content.
The normalized `--theme-contrast-progress` is published by the existing
`ThemeProvider.applyContrast`; no image listener, animation or GPU renderer is added.

## Limits of the edit

Background extraction used the built-in image editor and is not a guarantee of
pixel-identical reconstruction. Visual fidelity to the supplied ribbons still
requires the owner's final visual approval. Both approved source images had a
simulated checkerboard, which cannot be used directly as a transparent alpha mask.
