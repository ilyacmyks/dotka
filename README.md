# Безодня Древніх — Вікторина Dota 2

Ukrainian Dota 2 fan quiz game. Descend into the Ancient Abyss by naming heroes, abilities, and items. Each correct answer drives Axe's battleaxe deeper — rare answers dig deeper!

## Live Demo

[https://ilyacmyks.github.io/dotka/](https://ilyacmyks.github.io/dotka/)

## Features

- **7 questions per run** — drawn from 36+ categories, no repeats until exhausted
- **Rarity-based depth** — Common (+6-7m) to Arcana (+30m with Counter Helix effect)
- **3D Axe character** — Full Three.js rig with Counter Helix & Culling Blade animations
- **Endless abyss** — Procedural 2D canvas world with Radiant/Dire sanctums, relics, landmarks
- **Dota 2 Panorama UI** — Authentic top bar, HUD, inventory slots, HP timer, dialogs
- **Multilingual input** — UA / EN / RU with fuzzy phonetic matching
- **Sound design** — Web Audio API synthesized cues + ambient track
- **Persistent progress** — LocalStorage saves best depth and seen questions

## Tech Stack

- React 19 + TypeScript + Vite
- Three.js (3D character)
- Canvas 2D (world rendering)
- Tailwind CSS v4
- pnpm

## Development

```bash
# Install dependencies
pnpm install

# Start dev server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview

# Run tests
pnpm test

# Type check
pnpm exec tsc --noEmit
```

## Deploy to GitHub Pages

The site auto-deploys on push to `main` via GitHub Actions. Or manually:

```bash
pnpm deploy
```

## Project Structure

```
src/
├── App.tsx          # Main app component
├── main.tsx         # Entry point
├── index.css        # Styles (Tailwind + custom)
├── axeRig.ts        # Three.js Axe rig (FBX + textures)
├── HeroStage3D.tsx  # 3D character renderer
├── world.ts         # 2D canvas abyss world
├── quiz.ts          # Quiz logic & answer matching
├── quizCatalog.ts   # 36+ verified questions
├── sound.ts         # Web Audio synthesis
├── Icons.tsx        # SVG icon components
└── vite-env.d.ts    # Vite types

public/
├── fonts/           # Cormorant SC, Fira Sans (OFL)
├── icons/           # Hero, ability, item icons
└── media/           # 3D model, textures, videos, audio
```

## Asset Credits

- Dota 2 wordmark, symbol, Axe animation, ability clips — Valve (public Dota 2 site/CDN)
- Axe Workshop model & textures — Valve
- Fonts: Cormorant SC (OFL), Fira Sans (OFL), Inter (OFL), Oswald (OFL)
- Volcanic backdrop, ambient track, synthesized cues — original
- Not affiliated with Valve. Review permissions before public distribution.

## License

MIT — code only. Assets belong to their respective owners.