# Skywatcher India — Contact (Redesign)

A modern, immersive redesign of the [Skywatcher India contact page](https://www.skywatcher-india.com/Home/ContactUs).
Built with vanilla HTML / CSS / ES modules. No framework. No build step. Just open and deploy.

**Live design pillars (all four skills applied):**
- **Impeccable** — shape-then-build workflow, motion has purpose, system-level consistency.
- **Taste skill** — premium frontend, restrained contrast, editorial typography.
- **Skill UI** — single button/input language reused everywhere.
- **WebGPU sample** — a real compute shader animates ~6,000 stars on the GPU each frame, with a Canvas2D fallback for browsers without WebGPU.

## Stack

- **HTML / CSS / vanilla ES modules** (zero runtime dependencies)
- **Google Fonts:** Instrument Serif (display, trending editorial serif), Geist (UI sans by Vercel), JetBrains Mono (technical accents)
- **Lucide** icons (the same set 21st.dev / shadcn uses)
- **WebGPU compute shader** for the starfield background

## Quick start

```bash
# 1. Local preview
npx serve site -l 3000
# or
cd site && python3 -m http.server 3000
```

Open <http://localhost:3000>.

## Deploy to Vercel

1. Push the **`site/`** folder to a new GitHub repo (or push the whole repo and set the **Root Directory** to `site` in Vercel).
2. Import the repo on <https://vercel.com/new>.
3. Framework preset: **Other** (no build step needed). Build command: leave blank. Output directory: leave blank.
4. Click **Deploy**.

That's it — `vercel.json` already configures cache headers and security headers.

### Deploy via CLI

```bash
cd site
npx vercel deploy           # preview
npx vercel deploy --prod    # production
```

## Project structure

```
site/
├── index.html                # Single-page redesign
├── vercel.json               # Cache + security headers
├── package.json
├── README.md
└── assets/
    ├── css/styles.css        # Full design system
    ├── js/
    │   ├── main.js           # Reveal, magnetic, tilt, form, parallax
    │   └── cosmos.js         # WebGPU compute-shader starfield + 2D fallback
    └── img/                  # Optimised, licensed telescope imagery
        ├── telescope-hero.jpg
        ├── telescope-1…6.jpg
        └── telescope-dob.jpg
```

## Sections

1. **Hero** — editorial typography, orbit micro-animation, live status pill, parallax photograph.
2. **Telescope showcase** — 6 instrument cards with 3D tilt, image zoom, gradient hover edges.
3. **Capabilities** — six contact lanes, each routes to a real human.
4. **Locate** — address, phone, email, social. Decorative star map.
5. **Contact form** — radio-pill topic selector, glow-on-focus inputs, character counter, magnetic send button, success animation.
6. **Footer** — site map + cosmic signature.

## Accessibility

- Reduced-motion media query disables animations and falls back to a static starfield.
- `:focus-visible` outlines on every interactive element.
- ARIA labels on icons and decorative canvases.
- Semantic landmarks: `<header>`, `<main>`, `<section>`, `<footer>`, `<form>`, `<fieldset>`.

## Browser support

- WebGPU starfield: Chrome 113+, Edge 113+, Safari TP, Firefox Nightly (behind flag).
- Everywhere else: automatic Canvas2D fallback — visually equivalent.

## Credits

- Design + implementation: redesign by Claude (Anthropic), guided by **impeccable**, **taste-skill**, **Skill UI**, and the **dgreenheck/webgpu-sample** reference.
- Fonts: Google Fonts.
- Imagery: licensed search results bundled locally — see `assets/img/`.
