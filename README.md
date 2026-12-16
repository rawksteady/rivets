# R.I.V.E.T.S.

> Reusable Interface Variants, Elements, Tokens and Stuff
> 
> Some assembly required.

R.I.V.E.T.S. is an attempt of creating a small and lightweight design system for my own side projects.

## Structure

Plain CSS, no build step. `css/rivets.css` imports every file into a cascade layer, lowest priority first:

| File | Cascade layer | Name | Holds |
|---|---|---|---|
| `css/tokens.css` | `tokens` | `@rivets/tokens` | Design tokens (CSS custom properties) |
| `css/reset.css` | `reset` | — | Browser default resets |
| `css/core.css` | `core` | `@rivets/core` | Font faces, base styles |
| `css/ui.css` | `ui` | `@rivets/ui` | Interface components |

## Fonts

JetBrains Mono, declared in `css/core.css`. Licence: SIL OFL 1.1 (`fonts/OFL.txt`).