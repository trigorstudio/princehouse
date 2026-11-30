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

## Armes & bouclier (Blender)

- Meshes authored: `tools/build_ph_weapons.py` → GLB `public/assets/weapons/weapons.glb` + scène `assets/blender/ph_weapons.blend`.
- Script lancé dans Blender via le **MCP officiel** (Blender Lab, Blender 5.3, `execute_blender_code`). L'ancien pont socket `tools/blender_socket.py` (addon communautaire) reste dispo en secours.
- Bouclier : face héraldique vers -Y (Blender), dos (`phw_shield_grip/strap/mitton`) vers +Y. En jeu il est retourné (`FRAMING.shield.rotY = PI`) pour que le joueur voie la poignée.
- Racines GLB = noms d'armes: `sword, mace, staff, shield, pickaxe, raystaff, bow, boomerang, arrow`. Gemmes animées: `staff_orb`, `ray_orb`.
- Conventions: poignée à l'origine, arme vers +Y (Three), bouclier face à +Z, flèche pointe +Z (`lookAt`).
- Chargement jeu: `src/game/weaponKit.ts` (`ensureWeaponKit`, `swapRigMesh`) appelé depuis `engine.applyWeaponKit()`; les rigs gardent leurs animations, seul leur contenu change. Recadrage FPS dans la table `FRAMING`.
- `createSwordViewModel` & co. restent en fallback procédural si le GLB est absent.

## Audio et FX
- Synthèse procédurale Web Audio sans fichiers externes: `src/game/audio.ts`.
- Les surfaces de pas sont déterminées par `getFootstepSurface` dans `src/game/rules.ts` selon la zone: pierre, herbe, boue, obsidienne.
- Les pas sont déclenchés par distance réellement parcourue dans `updatePlayer`, pas par un simple timer.
- Les impacts de combat, blocage, morts ennemies, lave et splash océan ont aussi des particules via `emitParticles`.
- Musique exploration: `public/assets/audio/wind-through-silent-bells.mp3`, contrôlée par `startExplorationMusic` / `pauseExplorationMusic` dans `SoundEngine`.

## Monde Prince House (nouvelle aventure)

- Bouton titre "Prince House" → `engine.startPrinceHouse()` ; "Niveau 0" → `startGame()` (château).
- Monde décalé à +1000 en X (`PH_OFFSET_X`), données authored en local dans `src/game/princehouse/phLayout.ts`, meshes dans `phBuilder.ts` (groupe root porte l'offset).
- Types/progression/labels: `src/game/princehouse/phTypes.ts`. Notes lore: `src/game/notes.ts` (registre générique, `noteId` sur interactables kind `note`).
- Colliders dynamiques génériques: tag sur AabbBox + `dynamicFlags[tag]` ; préfixe '!' inverse. Destructibles (éboulement=pioche, iceberg=rayon) dans phLayout.
- Items: pickaxe/templeKey/obsidianBoots/doubleJump/divingSuit/rayStaff — interactables kind `ph_item`, portes kind `ph_door`.
- Debug navigateur: `window.__engine` exposé (positions/teleport en tests playwright).

## Carte monde Prince House (coords LOCALES, monde = x+1000)

- Plaines hub: x[-62,62] z[-68,62] surface y=0. Tour prince centre (0,-34).
- Mine (OUEST): entrée x[-58,-52] z[-8,0], tunnels x[-62,-130] y[-24,0]. Item: Pioche au fond.
- Montagnes (SUD): col x[1,7] z[58,62] (éboulement pioche), zone z[62,160] y[0,25]. Contient entrée grotte volcanique + chemin secret tombeau.
- Tombeau: sous montagnes y[-18,-4], entrée secret x[30,36] z[88,94]. Item: Clé du temple.
- Forêt (EST): ouverture x[58,62] z[2,14], zone x[62,150] z[-30,50]. Temple dedans.
- Temple forêt: centre x[110,130] z[0,20], porte tag ph_temple_door. Item: Bottes obsidienne.
- Grotte volcanique: entrée montagnes x[16,22] z[100,106], descend y[-30,-5]. Lave = hazard volumes. Mène au pont.
- Pont antique: z[155,200], effondré au milieu (gap double saut). Autre côté = marais.
- Ruines célestes: plateau NE (45,-42) y[12,40], entrée débris + passage secondaire. Item: Double saut.
- Marais: z[200,300] x[-40,60] y[-8,2]. Gaz + eau. Station recherche dedans.
- Station recherche: x[0,20] z[230,250]. Item: Scaphandre.
- Phare englouti: x[-20,-5] z[270,290] y[-25,0] sous l'eau. Item: Bâton de rayon.
- Royaume glace (NORD): arche x[-24,-16] z[-64,-68], zone z[-70,-180]. Iceberg tag ph_iceberg (rayon). Route glaciers.
- Sanctuaire: sous glace x[0,20] z[-150,-170] descente y[-45,-5].
- Cœur du monde: y[-110,-70] sous le monde, boss mage noir, final.

## Avancement construction zones

- [x] Tour + Plaines + infra + mécaniques
- [ ] Mine
- [ ] Montagnes + Tombeau
- [ ] Forêt + Temple
- [ ] Grotte volcanique + Pont antique
- [ ] Ruines célestes
- [ ] Marais + Station + Phare
- [ ] Royaume de glace
- [ ] Sanctuaire + Cœur du monde + fin

## Pipeline Blender Prince House

- Source de vérité structurelle: `src/game/princehouse/phLayout.ts` (colliders AABB, rampes, interactables).
- Export JSON: `npx tsx tools/export_ph_layout.ts` → `tools/ph_layout_export.json`.
- Génération Blender: python via MCP `execute_blender_code`, script dans `tools/ph_blender_gen.py` — lit le JSON, construit collections par zone dans `ph_world.blend` (sauvegardé dans `assets/blender/`).
- Export GLB par zone: `public/assets/env/ph_<zone>.glb`.
- Chargement jeu: `src/game/princehouse/phBlenderWorld.ts` charge les GLB à +1000 X (comme blenderWorld.ts pour Niveau 0).
- Matériaux Blender: couleurs plates low-poly (style PS1), pas de textures.
- Décor non-structurel (arbres, rochers, meubles): placé dans le générateur python, pas de collider.

## État pipeline Blender (fin de session)

- Pipeline fonctionnel : TS export JSON → Blender python reconstruit → GLB → jeu charge via phBlenderWorld.ts.
- ATTENTION Blender 3.3 : input émission = 'Emission' (pas 'Emission Color') — déjà géré dynamiquement.
- Pièges résolus : cube scale = dims exactes (pas /2) ; couleurs Blender au carré (sRGB→linéaire) sinon rendu pâle ; make_mat doit mettre à jour même si le matériau existe.
- Export GLB verbeux : filtrer la sortie si besoin.
- Caméra PH_preview_cam + target dans le blend pour aperçu.
- Ancien builder procédural buildPhWorld conservé dans phBuilder.ts mais inutilisé (fallback référence).
- Prochaine étape : construire les zones dans l'ordre (mine d'abord) — pour chaque zone: 1) données TS phLayout (colliders/interactables/ennemis/volumes) 2) npx tsx tools/export_ph_layout.ts 3) décor+structure dans ph_blender_gen.py 4) exec générateur via MCP blender 5) vérifier look + navigateur.

## Pipeline monde Prince House (nouvelle aventure)

- Source de vérité gameplay/collisions: `src/game/princehouse/phLayout.ts` (AABBs, ramps, interactables, ennemis, hazards, destructibles)
- Export JSON: `npx tsx tools/export_ph_layout.ts` → `tools/ph_layout_export.json` (coordonnées locales, X-1000)
- Génération Blender: `tools/ph_blender_gen.py` exécuté DANS Blender via MCP (Blender 3.3) — reconstruit tout, sauve `assets/blender/ph_world.blend`, exporte GLBs par zone dans `public/assets/env/ph_*.glb`
- Chargement jeu: `src/game/princehouse/phBlenderWorld.ts` — liste `files` à maintenir quand une zone est ajoutée
- Contrats nommage: `col_<id>` structures, `destr_<id>` destructibles, `item_<interactable id>` pickups, `door_<phDoorId>` portes
- Zones construites: tour, plaines, mine, montagnes, tombeau, forêt, temple, volcan, pont, ruines, marais(+station+phare), glace, sanctuaire, cœur — 285 colliders
- Plafonds bas: toujours vérifier clearance ≥ 2.3m au-dessus de TOUT point d'une rampe (segmenter le toit en descendant); sinon la résolution horizontale éjecte le joueur
- Crouch: Ctrl, `CROUCH_HEIGHT` 1.05 dans physics.ts, headroom check dans engine.updateCrouchState
- Tests navigateur: `eng.sound.setMuted(true); eng.godMode = true; eng.startPrinceHouse()` puis téléportations + settle 400ms

## Test de playthrough complet

- `npx tsx tools/full_playthrough.ts` — marche réelle sans téléportation, 14 sections, toute la chaîne d'items. DOIT rester 14/14.
- Le marcheur simule la vraie physique (`resolvePlayerPhysics`), vitesse marche 6.6, double saut avec airtime > 0.2s.
- `tools/check_ramps.ts` — vérifie les hauteurs de plafond au-dessus des rampes.
- Après tout changement de phLayout.ts : `npx tsx tools/export_ph_layout.ts` puis régénérer Blender (exec tools/ph_blender_gen.py via MCP avec global PROJECT_ROOT) puis recharger la page.
