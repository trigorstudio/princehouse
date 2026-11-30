import { useEffect, useRef, useState } from 'react';
import { QueensDomainEngine } from './game/engine';
import { createInitialPlayerCombat, createInitialProgression, ZONE_LABELS } from './game/rules';
import type { HudSnapshot, KeyboardLayout } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { GameHud } from './components/GameHud';
import { Overlays } from './components/Overlays';
import { EditorOverlay } from './components/EditorOverlay';

function makeDefaultHud(): HudSnapshot {
  const combat = createInitialPlayerCombat();
  const progression = createInitialProgression();
  return {
    phase: 'title',
    worldMode: 'niveau0',
    hp: combat.hp,
    maxHp: combat.maxHp,
    mana: combat.mana,
    maxMana: combat.maxMana,
    hasMagicStaff: false,
    hasMace: false,
    hasChestKey: false,
    hasPickaxe: false,
    hasRayStaff: false,
    hasBow: false,
    phItems: null,
    activeNoteId: null,
    phFade: 0,
    oxygen: null,
    rightWeapon: 'sword',
    isBlocking: false,
    isSprinting: false,
    zone: 'bridge',
    zoneLabel: ZONE_LABELS.bridge,
    activeCheckpoint: 'bridge',
    interactPrompt: null,
    bannerMessage: null,
    bossHp: null,
    bossMaxHp: null,
    bossName: null,
    isFallingInPit: false,
    fallRemainingSec: 0,
    pointerLocked: false,
    keyboardLayout: 'azerty',
    muted: false,
    progression,
    kills: 0,
    deaths: 0,
    elapsedSec: 0,
    editorMode: 'freecam',
    editorTool: 'select',
    editorStartingWeapon: 'sword',
    selectedEntity: null,
    editorPropCount: 0,
    editorEnemyCount: 0,
    editorSpawnPos: { x: 0, y: 0.1, z: 2 },
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<QueensDomainEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(makeDefaultHud);
  const [, setAnnTick] = useState(0);

  useEffect(() => {
    document.body.dataset.state = 'title';
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new QueensDomainEngine(mount, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    (window as unknown as { __engine?: QueensDomainEngine }).__engine = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Enter / Space starts the Prince House adventure while on title screen
  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if (hud.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (localStorage.getItem('ph_prototype_completed') === '1') {
          engineRef.current?.startPrinceHouse();
        }
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [hud.phase]);

  const handleLayoutChange = (layout: KeyboardLayout) => {
    engineRef.current?.setKeyboardLayout(layout);
  };

  const hudForChild = hud;
  const annotations = engineRef.current?.getEditorAnnotations() ?? { markers: [], strokes: [] };
  const showPlayableHud =
    hudForChild.phase !== 'title' &&
    !(hudForChild.phase === 'editor' && hudForChild.editorMode === 'freecam');

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b090c]">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="pixel-canvas absolute inset-0 w-full h-full"
        data-testid="webgl-viewport"
      />

      {/* Subtle PS1 CRT scanlines layer */}
      <div className="ps1-scanlines fixed inset-0 z-[5] pointer-events-none opacity-45" aria-hidden="true" />

      {hudForChild.phase === 'title' && (
        <TitleScreen
          keyboardLayout={hudForChild.keyboardLayout}
          onChangeLayout={handleLayoutChange}
          onStart={() => engineRef.current?.startGame()}
          onStartPrinceHouse={() => engineRef.current?.startPrinceHouse()}
          onOpenEditor={(mode) => engineRef.current?.startEditor(mode)}
        />
      )}

      {showPlayableHud && (
        <GameHud
          hud={hudForChild}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
        />
      )}

      {hudForChild.phase === 'editor' && (
        <EditorOverlay
          hud={hudForChild}
          markers={annotations.markers}
          strokes={annotations.strokes}
          onSetMode={(mode) => engineRef.current?.setEditorMode(mode)}
          onSetTool={(tool) => engineRef.current?.setEditorTool(tool)}
          onSetStartingWeapon={(w) => engineRef.current?.setEditorStartingWeapon(w)}
          onAddMarker={(x, y) => {
            engineRef.current?.addEditorMarker(x, y);
            setAnnTick((t) => t + 1);
          }}
          onRemoveMarker={(id) => {
            engineRef.current?.removeEditorMarker(id);
            setAnnTick((t) => t + 1);
          }}
          onAddStroke={(st) => {
            engineRef.current?.addEditorStroke(st);
            setAnnTick((t) => t + 1);
          }}
          onUndoAnnotation={() => {
            engineRef.current?.undoLastAnnotation();
            setAnnTick((t) => t + 1);
          }}
          onClearAnnotations={() => {
            engineRef.current?.clearEditorAnnotations();
            setAnnTick((t) => t + 1);
          }}
          onDropItem={(cat, kind, cx, cy) => engineRef.current?.dropEditorItemAtClientPos(cat, kind, cx, cy)}
          onDeleteSelected={() => engineRef.current?.deleteSelectedEntity()}
          onReplaceSelectedEnemy={(k) => engineRef.current?.replaceSelectedEnemy(k)}
          onRotateSelectedProp={() => engineRef.current?.rotateSelectedProp()}
          onMoveSelected={(dx, dy, dz) => engineRef.current?.moveSelectedEntity(dx, dy, dz)}
          onRotateSelected={(rad) => engineRef.current?.rotateSelectedEntity(rad)}
          onScaleSelected={(ds) => engineRef.current?.scaleSelectedEntity(ds)}
          onSaveLevel={() => engineRef.current?.saveEditorLevel() ?? ''}
          onExportJson={() => engineRef.current?.getExportLevelJson() ?? ''}
          onImportJson={(raw) => {
            const ok = engineRef.current?.importLevelJson(raw) ?? false;
            setAnnTick((t) => t + 1);
            return ok;
          }}
          onResetLevel={() => {
            engineRef.current?.resetEditorLevel();
            setAnnTick((t) => t + 1);
          }}
          onExitEditor={() => engineRef.current?.returnToTitle()}
          onSwitchWorld={() => engineRef.current?.switchEditorWorld()}
        />
      )}

      {hudForChild.phFade > 0 && (
        <div
          className="fixed inset-0 z-40 bg-black pointer-events-none"
          style={{ opacity: hudForChild.phFade }}
          data-testid="ph-fade-overlay"
        />
      )}
      <Overlays
        hud={hudForChild}
        onResume={() => engineRef.current?.resumeGame()}
        onRestart={() => engineRef.current?.startGame()}
        onRespawn={() => engineRef.current?.respawnFromDeath()}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
        onStartAdventure={() => engineRef.current?.startPrinceHouse()}
        onCloseNote={() => engineRef.current?.closeNote()}
        onChoosePhEnding={(choice) => engineRef.current?.choosePhEnding(choice)}
        onChangeLayout={handleLayoutChange}
      />
    </main>
  );
}
