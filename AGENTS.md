# Notes projet

## Commandes

- Dev: `npm run dev` puis http://localhost:3000
- Typecheck: `npm run lint`
- Tests gameplay: `npx tsx --test src/game/game.test.ts`
- Build production: `npm run build`

## Pipeline environnements Blender

- Script source: `tools/build_blender_assets.py`
- Exécution dans Blender via MCP avec `PROJECT_ROOT` pointant vers la racine du projet.
- Fichier éditable non fusionné: `assets/blender/princehouse_world_editable.blend`
- Fichier optimisé fusionné: `assets/blender/princehouse_world_master.blend`
- Exports navigateur: `public/assets/env/env_bridge.glb`, `env_castle.glb`, `env_wilds.glb`, `env_hell.glb`, `env_expansion.glb`
- Chargement jeu: `src/game/blenderWorld.ts`, appelé depuis `src/game/engine.ts`
- Les collisions et la progression restent dans `src/game/worldLayout.ts`; ne pas déplacer les meshes structurels sans synchroniser les colliders.
- Les objets structurels GLB portent `collider_id`; les détails fusionnés portent `merged_static_detail`.
- Préserver les contrats dynamiques attendus par le moteur: `drawbridgePivot`, `leverGroup.userData.armPivot`, `chestGroup.userData.lidPivot/glowOrb`, `macePedestal.userData.maceObj`, `courtyardBrazier.userData.flameGroup/light`, `hellRelic.userData.crown/gem`, `bookMeshes`, `lavaMesh`, `swampWaterMesh`, `flameMeshes`, `torchLights`, `terrainMeshes`, `worldObjects`.
