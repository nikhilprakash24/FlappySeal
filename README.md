# FlappySeal 🦭

An underwater twist on Flappy Bird featuring a seal with dual-control mechanics.

## Game Concept

- **Theme**: Underwater environment
- **Character**: Seal
- **Controls**:
  - Left tap: Push up (swim upward)
  - Right tap: Nose dive (dive down)
- **Platforms**: Web first, then iOS and Android

## The pixel game

The current game is in `src/pixel`: 13 maps (8 tunnels, 5 open water), 8 playable animals with their
own dives, levelling, and hatches that lead to bonus grottoes. The Phaser version below came earlier.

| Guide | What it covers |
| --- | --- |
| [Maps and tuning](docs/PIXEL_LEVEL_TUNING.md) | Every number in `levels.json` |
| [Animals, dives, hitboxes](docs/ANIMALS_AND_DIVES.md) | Adding an animal |
| [Doubloons, bricks, portals](docs/BONUSES.md) | Bonuses and the seven areas |
| [Levelling](docs/PROGRESSION.md) | What is in the game, and the full design for later |
| [Improvements](docs/IMPROVEMENTS.md) | Grottoes, and two proposals |
| [Tunnel generator](docs/TUNNEL_ALGORITHMS.md) | How tunnels are built and why they are always passable |

`npm install --legacy-peer-deps`, then `npm run dev`. The tuning board is at `/tune.html`.

## Tech Stack

**Web (Primary)**:
- Phaser 3 - High-performance 2D game framework
- TypeScript - Type-safe development
- Vite - Fast build tool and dev server

**Mobile Conversion**:
- Capacitor - Native iOS/Android wrapper (no Unity needed)
- Progressive Web App (PWA) capabilities

## Why This Stack?

1. **Phaser 3**: Production-ready, used by thousands of games, excellent performance
2. **Capacitor**: Official Ionic framework for converting web apps to native mobile
3. **No Unity Required**: Direct conversion from web to mobile with native performance
4. **Easy Deployment**: Can deploy web version instantly to see live

## Project Status

🚧 In Development - Initial Setup Phase

## Quick Start

```bash
npm install
npm run dev
```

## Roadmap

- [ ] Initial project setup
- [ ] Hello World demo
- [ ] Basic game mechanics
- [ ] Underwater graphics and animations
- [ ] Obstacle system
- [ ] Scoring system
- [ ] Sound effects and music
- [ ] Mobile conversion
- [ ] App store deployment
