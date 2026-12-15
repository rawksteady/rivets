# R.I.V.E.T.S.

> Reusable Interface Variants, Elements, Tokens and Stuff
> Some assembly required.

R.I.V.E.T.S. is an attempt of creating a small and lightweight design system for my own side projects.

## Colors

Colors sourced from Tailwind CSS:

- Neutral
- Red
- Orange (renamed from Amber)
- Green
- Blue

Each color has a `.text-*` class, for example `.text-blue-600`.

### Contrast checker

The Contrast checker in `index.html` shows the WCAG 2.2 contrast ratio for any background and text pair (all swatches, plus black and white). It reads the tokens from `css/rivets.css`, converts them to 8-bit sRGB and rounds the ratio down. Source: `js/contrast-checker.js`.

## Size

Nine steps, `--size-1` to `--size-9`: 4, 8, 12, 16, 24, 32, 40, 48 and 64px. Use them for margins, padding, gaps and fixed widths and heights (controls, icons, avatars). Not for layout widths.

## Radius

Eight steps, `--radius-1` to `--radius-8`: 2, 4, 6, 8, 10, 12, 16 and 24px, plus `--radius-full` (9999px).

For nested boxes, calculate the outer radius: inner radius + padding (+ border width, if the outer box has a border).

```css
border-radius: calc(var(--radius-3) + var(--size-2)); /* 6 + 8 = 14px */
```

## Type

Six steps, `.text-1` to `.text-6`. Each sets size, line height and tracking. Line heights are multiples of 4px.

| Class | Size / line height |
|---|---|
| `.text-1` | 12 / 16 |
| `.text-2` | 14 / 20 |
| `.text-3` | 16 / 24 (body default) |
| `.text-4` | 20 / 32 |
| `.text-5` | 32 / 40 |
| `.text-6` | 40 / 48 |

To tune tracking, open `index.html` and use the sliders in the Type section. Copy the generated CSS into `:root` in `css/rivets.css`.