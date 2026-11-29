# Haunted Castle — FPS RPG Rétro PS1

Jeu FPS/RPG low-poly inspiré des jeux PS1/PS2 : pont-levis, château hanté, bibliothèque, montagnes, marais, grande forêt à étages, précipice océanique, phare lointain et gouffre infernal.

Le décor statique est construit dans Blender puis exporté en GLB. Les collisions, ennemis, interactions, progression et objets dynamiques restent en TypeScript pour garder un gameplay précis et modifiable.

## Lancer le jeu

Prérequis : Node.js 20+.

```bash
npm install
npm run dev
```

Ouvrir http://localhost:3000.

## Vérifier le projet

```bash
npm run lint
npx tsx --test src/game/game.test.ts
npm run build
```

## Pipeline Blender

Fichiers importants :

- `tools/build_blender_assets.py` — générateur procédural du monde, textures pixel art et exports GLB.
- `assets/blender/princehouse_world_editable.blend` — version éditable avec objets séparés.
- `assets/blender/princehouse_world_master.blend` — version optimisée/fusionnée.
- `assets/blender/textures/` — textures pixel art générées.
- `public/assets/env/*.glb` — assets utilisés par le jeu navigateur.

Le script est prévu pour être exécuté dans Blender. Il écrit les textures, reconstruit les cinq collections de décor, sauvegarde les deux `.blend`, puis exporte :

- `env_bridge.glb`
- `env_castle.glb`
- `env_wilds.glb`
- `env_hell.glb`
- `env_expansion.glb`

Après modification du script ou du `.blend`, régénérer les GLB puis relancer le jeu.

## Architecture gameplay

- `src/game/engine.ts` — boucle principale, combat, caméra, interactions, chargement monde.
- `src/game/blenderWorld.ts` — chargement et adaptation visuelle des GLB Blender.
- `src/game/worldLayout.ts` — colliders, interactables, positions ennemies.
- `src/game/physics.ts` — capsule joueur, rampes, anti-tunneling, hazards.
- `src/game/rules.ts` — règles combat, checkpoints, zones, progression.
- `src/game/levelData.ts` — données et overrides de l'éditeur de niveau.

Important : si un mesh structurel Blender bouge, synchroniser son collider dans `worldLayout.ts`. Les meshes structurels portent `collider_id`; les petits détails statiques sont fusionnés pour limiter les draw calls.

## Contrôles

- ZQSD / WASD ou flèches : déplacement
- Shift : sprint
- Espace : saut
- E : interagir
- Clic gauche : bouclier
- Clic droit : attaque arme droite
- Molette : changer d'arme débloquée
- Tab dans l'éditeur : tester / caméra libre

## Audio

- Musique d exploration : `public/assets/audio/wind-through-silent-bells.mp3`
- Effets sonores : synthèse procédurale Web Audio dans `src/game/audio.ts`, aucun fichier d effet externe.
- Pour remplacer la musique, déposer un autre MP3 au même nom ou modifier le chemin dans `src/game/audio.ts`.
- Avant distribution publique, vérifier les droits/licence du morceau utilisé.

## Pour les créateurs et agents IA

Le projet est volontairement lisible par zones. Un agent peut modifier ou remplacer une collection Blender (`ENV_Bridge`, `ENV_Castle`, `ENV_Wilds`, `ENV_Hell`, `ENV_Expansion`), réexporter son GLB, puis ajuster les colliders et spawns TypeScript. Les tests dans `src/game/game.test.ts` servent de filet de sécurité pour les collisions, le knockback, les rampes, le précipice océanique et la progression.
