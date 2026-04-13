# HTML Preview Guidelines

## Goal

Generate a browser-openable preview page for a hand-drawn SVG animation.

The page should:
- show the full SVG in its idle state
- start animation only after the user clicks play, unless the user asks for autoplay
- keep controls minimal and readable
- preserve the original SVG look as much as possible

## Structure

Recommended sections:
- title or short label
- controls row
- preview canvas

Avoid large blocks of explanatory text unless the user asks for documentation.

## Playback Behavior

Preferred behavior:
- idle state shows the completed illustration
- playback resets to frame zero and starts from the beginning
- path appears before fill

If the selected mode belongs to the path family, still provide a fill phase by default unless the user asks for stroke-only output.

## Color Handling

- Keep original fill colors for ordinary modes.
- Only tint colors for explicit stylized modes such as highlight or blueprint.
- For SVGs that store colors in inline `style`, make sure the preview logic does not accidentally erase those colors when animating.

## Fill-Only Shapes

When the source shape has fill but no stroke:
- create or simulate a stroke layer for the drawing phase
- keep a separate fill layer for the reveal phase
- do not rely on one node to represent both phases when that breaks color or timing

## Validation

Before delivering the file:
- verify the idle state shows a complete image
- verify the animated state shows a visible path trace
- verify fill appears after path
- verify speed control still works at high values
