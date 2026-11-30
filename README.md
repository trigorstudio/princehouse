# Prince House — FPS RPG Rétro PS1

Jeu FPS/RPG low-poly inspiré PS1/PS2, en deux modes :

- **Prototype** — pont-levis, château hanté, bibliothèque, marais, grande forêt, gouffre infernal. Trouve le trésor en enfer pour finir.
- **Aventure Surprise** — débloquée en finissant le Prototype. Le monde ouvert du Prince : tour, plaines, mine, montagnes, tombeau, forêt, volcan, pont antique brisé, ruines célestes, marais, station de recherche, phare englouti, royaume de glace, sanctuaire et Cœur du monde.

Le décor statique est construit dans Blender puis exporté en GLB. Collisions, ennemis, interactions et progression restent en TypeScript.

## Lancer le jeu

Prérequis : Node.js 20+.

```bash
npm install
npm run dev
```

Ouvrir http://localhost:3000.

## Vérifier le projet

```bash
npm run lint                              # types
npx tsx --test src/game/game.test.ts      # 19 tests gameplay
npx tsx tools/full_playthrough.ts         # traversée complète aventure à pied — doit rester 14/14
npm run build
```

## Aventure Surprise — progression

Chaque relique ouvre la zone suivante :

| Relique | Lieu | Débloque |
|---|---|---|
| Pioche | Mine ouest | Éboulements |
| Clé du tombeau | Tombeau des montagnes | Temple de la forêt |
| Bottes d'obsidienne | Temple | Lave du volcan |
| Double saut | Ruines célestes | Pont antique brisé |
| Scaphandre | Station de recherche | Nage profonde, gaz du marais |
| Bâton de rayon | Phare englouti | Fonte de l'iceberg |

Fin : le Cœur du monde, le mage noir, et un choix tragique.

**Sauvegarde automatique** toutes les 3 secondes (`localStorage`) : reliques, destructibles brisés, checkpoint. Reprendre là où on était après rechargement. Bouton reset sur l'écran titre.

## Contrôles

- ZQSD / WASD / flèches : déplacement
- Shift : sprint
- Espace : saut / double saut (relique)
- Ctrl : s'accroupir
- E : interagir
- Clic droit : attaque — Clic gauche : bouclier
- 1-5 ou molette : épée, masse (proto), baguette de feu, pioche, bâton de rayon
- Sauter sur la fenêtre de la chambre la brise — raccourci hors de la tour

## Éditeur de niveau

Deux boutons sur l'écran titre : **Éditeur Proto** et **Éditeur Aventure** (lui aussi verrouillé par le prototype).

- Déplacer/remplacer/supprimer les ennemis, ajouter depuis la palette
- Poser des décors solides (rochers, blocs, tonneaux, torches)
- Bascule de monde en direct, sauvegarde par monde dans `localStorage`
- Tab : playtest / caméra libre — brouillard réduit en édition

Limite : les meshes structurels (falaises, bâtiments GLB) ne sont pas éditables — leurs colliders ne suivraient pas.

## Pipeline Blender

**Prototype** : `tools/build_blender_assets.py` → `env_bridge/castle/wilds/hell/expansion.glb`.

**Aventure** :

```bash
npx tsx tools/export_ph_layout.ts   # exporte les colliders vers tools/ph_layout_export.json
```

puis exécuter `tools/ph_blender_gen.py` dans Blender avec `PROJECT_ROOT` pointant vers la racine — produit les `public/assets/env/ph_*.glb` et `ph_world.blend`. Textures pixel art partagées dans `assets/blender/textures/`.

Contrats GLB : `destr_<id>` destructibles, `item_<id>` pickups, `door_<id>` portes, `collider_id` sur les meshes structurels. Si un mesh structurel bouge, synchroniser son collider — sinon mur invisible ou trou.

## Architecture

- `src/game/engine.ts` — boucle, combat, caméra, interactions, sauvegarde
- `src/game/princehouse/phLayout.ts` — colliders, items, destructibles de l'aventure
- `src/game/princehouse/phBlenderWorld.ts` — chargement GLB aventure
- `src/game/worldLayout.ts` — layout du prototype
- `src/game/physics.ts` — capsule joueur, rampes, anti-tunneling, hazards
- `src/game/levelData.ts` — données de l'éditeur par monde
- `tools/full_playthrough.ts` — harnais de traversée complète sans téléportation

## Audio

Musique : `public/assets/audio/wind-through-silent-bells.mp3`. Effets : synthèse Web Audio procédurale (`src/game/audio.ts`), aucun fichier externe.
