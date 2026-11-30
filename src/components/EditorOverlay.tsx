import React, { useEffect, useRef, useState } from 'react';
import { ENEMY_CATALOG, PROP_CATALOG, getEnemyMeta, getPropMeta } from '../game/levelData';
import type {
  EditorMarker,
  EditorMode,
  EditorStroke,
  EditorTool,
  EnemyKind,
  HudSnapshot,
  PropKind,
  RightHandWeapon,
} from '../game/types';

interface EditorOverlayProps {
  hud: HudSnapshot;
  markers: EditorMarker[];
  strokes: EditorStroke[];
  onSetMode: (mode: EditorMode) => void;
  onSetTool: (tool: EditorTool) => void;
  onSetStartingWeapon: (weapon: RightHandWeapon) => void;
  onAddMarker: (x: number, y: number) => void;
  onRemoveMarker: (id: string) => void;
  onAddStroke: (stroke: EditorStroke) => void;
  onUndoAnnotation: () => void;
  onClearAnnotations: () => void;
  onDropItem: (category: 'enemy' | 'prop' | 'player', kind: string, clientX: number, clientY: number) => void;
  onDeleteSelected: () => void;
  onReplaceSelectedEnemy: (kind: EnemyKind) => void;
  onRotateSelectedProp: () => void;
  onMoveSelected: (dx: number, dy: number, dz: number) => void;
  onRotateSelected: (deltaRad: number) => void;
  onScaleSelected: (deltaScale: number) => void;
  onSaveLevel: () => string;
  onExportJson: () => string;
  onImportJson: (raw: string) => boolean;
  onResetLevel: () => void;
  onExitEditor: () => void;
  onSwitchWorld: () => void;
}

const STROKE_COLORS = ['#ff3b3b', '#ffd03b', '#3be8ff', '#5cff6d'];
const ENEMY_SWATCH: Record<EnemyKind, string> = {
  skeleton: '#d9ceb8',
  crow: '#363240',
  bat: '#5a3d7a',
  fireslug: '#e04f1a',
  miniboss: '#a82424',
  demon: '#ff4a1a',
};

export const EditorOverlay: React.FC<EditorOverlayProps> = ({
  hud,
  markers,
  strokes,
  onSetMode,
  onSetTool,
  onSetStartingWeapon,
  onAddMarker,
  onRemoveMarker,
  onAddStroke,
  onUndoAnnotation,
  onClearAnnotations,
  onDropItem,
  onDeleteSelected,
  onReplaceSelectedEnemy,
  onRotateSelectedProp: _onRotateSelectedProp,
  onMoveSelected,
  onRotateSelected,
  onScaleSelected,
  onSaveLevel,
  onExportJson,
  onImportJson,
  onResetLevel,
  onExitEditor,
  onSwitchWorld,
}) => {
  const [uiHidden, setUiHidden] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [jsonFeedback, setJsonFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [strokeColor, setStrokeColor] = useState('#ff3b3b');
  const [draftPoints, setDraftPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [isPaletteDragging, setIsPaletteDragging] = useState(false);
  const [moveStep, setMoveStep] = useState<number>(0.5);
  const isDrawingRef = useRef(false);
  const dragPayloadRef = useRef<{ category: 'enemy' | 'prop' | 'player'; kind: string } | null>(null);

  useEffect(() => {
    const endDrag = () => setIsPaletteDragging(false);
    window.addEventListener('dragend', endDrag);
    window.addEventListener('drop', endDrag);
    return () => {
      window.removeEventListener('dragend', endDrag);
      window.removeEventListener('drop', endDrag);
    };
  }, []);

  useEffect(() => {
    if (hud.editorTool !== 'draw' && isDrawingRef.current) {
      isDrawingRef.current = false;
      setDraftPoints([]);
    }
  }, [hud.editorTool]);

  const isFreecam = hud.editorMode === 'freecam';
  const annotationCaptureActive = isFreecam && (hud.editorTool === 'marker' || hud.editorTool === 'draw');

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    return {
      x: Math.max(0, Math.min(1, clientX / w)),
      y: Math.max(0, Math.min(1, clientY / h)),
    };
  };

  const handleAnnotationPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!annotationCaptureActive || e.button !== 0) return;
    e.stopPropagation();
    const pt = getNormalizedPoint(e.clientX, e.clientY);

    if (hud.editorTool === 'marker') {
      onAddMarker(pt.x, pt.y);
      return;
    }

    if (hud.editorTool === 'draw') {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftPoints([pt]);
    }
  };

  const handleAnnotationPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingRef.current || hud.editorTool !== 'draw') return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    setDraftPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
      return [...prev, pt];
    });
  };

  const handleAnnotationPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (draftPoints.length >= 2) {
      onAddStroke({
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        color: strokeColor,
        points: draftPoints,
      });
    }
    setDraftPoints([]);
  };

  const handleViewportDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isFreecam) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleViewportDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setIsPaletteDragging(false);
    if (!isFreecam) return;
    e.preventDefault();
    let payload = dragPayloadRef.current;
    const raw = e.dataTransfer.getData('application/x-hc-item') || e.dataTransfer.getData('text/plain');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.category && parsed.kind) {
          payload = parsed;
        }
      } catch {
        // Fallback to ref
      }
    }
    dragPayloadRef.current = null;
    if (!payload) return;
    onDropItem(payload.category, payload.kind, e.clientX, e.clientY);
  };

  const startPaletteDrag = (
    e: React.DragEvent<HTMLElement>,
    category: 'enemy' | 'prop' | 'player',
    kind: string,
  ) => {
    const payload = { category, kind };
    dragPayloadRef.current = payload;
    setIsPaletteDragging(true);
    const serialized = JSON.stringify(payload);
    e.dataTransfer.setData('application/x-hc-item', serialized);
    e.dataTransfer.setData('text/plain', serialized);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const quickDropCenter = (category: 'enemy' | 'prop' | 'player', kind: string) => {
    const cx = Math.round(window.innerWidth * 0.42);
    const cy = Math.round(window.innerHeight * 0.52);
    onDropItem(category, kind, cx, cy);
  };

  const openJsonModal = () => {
    setJsonText(onExportJson());
    setJsonFeedback(null);
    setShowJsonModal(true);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setJsonFeedback('JSON copié dans le presse-papiers.');
    } catch {
      setJsonFeedback('Copie auto indisponible — sélectionnez le texte ci-dessous.');
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'haunted-castle-level.json';
    a.click();
    URL.revokeObjectURL(url);
    setJsonFeedback('Fichier JSON téléchargé.');
  };

  const renderStrokePath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 2) return '';
    return pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * 1000).toFixed(1)} ${(p.y * 1000).toFixed(1)}`)
      .join(' ');
  };

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none"
      data-testid="editor-overlay"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 3D Viewport Drop Target (only captures pointer during an active palette drag so canvas look/pick always work!) */}
      {isFreecam && (
        <div
          className={`fixed inset-0 ${isPaletteDragging ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{ zIndex: 0 }}
          onDragOver={handleViewportDragOver}
          onDrop={handleViewportDrop}
          aria-hidden="true"
        />
      )}

      {/* 2D Annotation Surcouche (SVG Curves + Exclamation Markers) */}
      <div
        className={`fixed inset-0 ${annotationCaptureActive ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'}`}
        style={{ zIndex: 5 }}
        data-testid="editor-annotation-layer"
        onPointerDown={handleAnnotationPointerDown}
        onPointerMove={handleAnnotationPointerMove}
        onPointerUp={handleAnnotationPointerUp}
      >
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="w-full h-full overflow-visible"
        >
          {strokes.map((st) => (
            <path
              key={st.id}
              d={renderStrokePath(st.points)}
              fill="none"
              stroke={st.color}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {draftPoints.length >= 2 && (
            <path
              d={renderStrokePath(draftPoints)}
              fill="none"
              stroke={strokeColor}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* Exclamation (!) Markers */}
        {markers.map((mk, index) => (
          <div
            key={mk.id}
            style={{ left: `${mk.x * 100}%`, top: `${mk.y * 100}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
            data-testid="editor-marker-pin"
          >
            <div className="w-8 h-8 rounded-full bg-[#e02424] border-2 border-[#fff3b0] text-white font-display font-extrabold text-lg flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
              !
            </div>
            <span className="px-1.5 py-0.5 bg-[#120e17]/90 border border-[#ffd03b] text-[10px] font-bold text-[#ffd03b]">
              #{index + 1}
            </span>
            {isFreecam && !uiHidden && (
              <button
                type="button"
                aria-label={`Supprimer marqueur ${index + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveMarker(mk.id);
                }}
                className="pointer-events-auto w-5 h-5 bg-[#1a1420] hover:bg-[#7a1e1e] border border-[#5e4d3a] text-[#f0e4cc] text-[10px] font-bold flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      {/* PLAYTEST MINIMAL BAR (positioned left of top-right Mute/Pause so it never overlaps Zone/Banner) */}
      {!isFreecam && (
        <div
          className="fixed top-4 right-28 flex items-center gap-2 bg-[#120e17]/95 border border-[#c99e4c] px-3 py-1.5 pointer-events-auto shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
          style={{ zIndex: 30 }}
        >
          <span className="text-[11px] font-bold text-[#f0c76e] uppercase tracking-wider">
            Mode Test Joueur
          </span>
          <button
            type="button"
            data-testid="editor-mode-freecam-btn"
            onClick={() => onSetMode('freecam')}
            className="px-2.5 py-1 bg-[#7a1e1e] hover:bg-[#962626] border border-[#c99e4c] text-[#f7ecd5] text-xs font-bold cursor-pointer"
          >
            Caméra Libre [Tab]
          </button>
          <button
            type="button"
            onClick={onExitEditor}
            className="px-2.5 py-1 bg-[#1e1824] hover:bg-[#2d2436] border border-[#5e4d3a] text-[#cfc2ab] text-xs font-bold cursor-pointer"
          >
            Quitter
          </button>
        </div>
      )}

      {/* HIDDEN UI CLEAN SCREENSHOT MODE BUTTON */}
      {isFreecam && uiHidden && (
        <div className="fixed top-3 right-3 flex items-center gap-2 pointer-events-auto" style={{ zIndex: 30 }}>
          <button
            type="button"
            onClick={() => setUiHidden(false)}
            className="px-3 py-1.5 bg-[#120e17]/90 hover:bg-[#241c2b] border border-[#c99e4c] text-[#f5e7c8] text-xs font-bold cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
          >
            Afficher l’éditeur
          </button>
        </div>
      )}

      {/* FULL FREECAM EDITOR TOOLBAR & RIGHT PALETTE */}
      {isFreecam && !uiHidden && (
        <div
          className="fixed inset-3 flex flex-col justify-between gap-2.5 pointer-events-none"
          style={{ zIndex: 25 }}
        >
          {/* TOP TOOLBAR */}
          <header
            className="flex flex-wrap items-center justify-between gap-2 bg-[#120e17]/95 border border-[#5e4d3a] px-3 py-2 pointer-events-auto shadow-[0_6px_18px_rgba(0,0,0,0.85)] shrink-0"
          >
            {/* Left group: Mode & Starting Weapon */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold text-[#f0c76e] tracking-wide pr-2 border-r border-[#3d3128]">
                Éditeur
              </span>

              <button
                type="button"
                data-testid="editor-switch-world-btn"
                onClick={onSwitchWorld}
                title="Basculer entre le Prototype et l'Aventure (sauvegarde automatique)"
                className={`px-3 py-1.5 border text-xs font-bold cursor-pointer whitespace-nowrap ${
                  hud.worldMode === 'princehouse'
                    ? 'bg-[#12305a] hover:bg-[#1a4076] border-[#5a8ec8] text-[#bfe0ff]'
                    : 'bg-[#3a2a12] hover:bg-[#4d3a1a] border-[#c89e5a] text-[#ffd98e]'
                }`}
              >
                {hud.worldMode === 'princehouse' ? 'Monde : Aventure' : 'Monde : Prototype'}
              </button>

              <button
                type="button"
                data-testid="editor-mode-playtest-btn"
                onClick={() => onSetMode('playtest')}
                className="px-3 py-1.5 bg-[#7a1e1e] hover:bg-[#962626] border border-[#c99e4c] text-[#f7ecd5] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Tester (Joueur) [Tab]
              </button>

              <div className="flex items-center border border-[#4d3f32] bg-[#1a1420]" role="group" aria-label="Équipement de départ">
                <span className="px-2 text-[10px] uppercase tracking-wider text-[#9c8c74]">Départ:</span>
                <button
                  type="button"
                  data-testid="editor-gear-sword"
                  onClick={() => onSetStartingWeapon('sword')}
                  className={`px-2 py-1 text-xs font-bold cursor-pointer ${
                    hud.editorStartingWeapon === 'sword'
                      ? 'bg-[#c99e4c] text-[#141019]'
                      : 'text-[#cfc2ab] hover:text-white'
                  }`}
                >
                  Épée
                </button>
                <button
                  type="button"
                  data-testid="editor-gear-mace"
                  onClick={() => onSetStartingWeapon('mace')}
                  className={`px-2 py-1 text-xs font-bold cursor-pointer ${
                    hud.editorStartingWeapon === 'mace'
                      ? 'bg-[#c99e4c] text-[#141019]'
                      : 'text-[#cfc2ab] hover:text-white'
                  }`}
                >
                  Massue
                </button>
                <button
                  type="button"
                  data-testid="editor-gear-staff"
                  onClick={() => onSetStartingWeapon('staff')}
                  className={`px-2 py-1 text-xs font-bold cursor-pointer ${
                    hud.editorStartingWeapon === 'staff'
                      ? 'bg-[#c99e4c] text-[#141019]'
                      : 'text-[#cfc2ab] hover:text-white'
                  }`}
                >
                  Bâton Feu
                </button>
              </div>
            </div>

            {/* Center group: Tools (Select, Move [G], Player Spawn, Marker ! [E], Draw [R]) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="tool-select-btn"
                onClick={() => onSetTool('select')}
                className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  hud.editorTool === 'select'
                    ? 'bg-[#c99e4c] text-[#141019] border-[#f0c76e]'
                    : 'bg-[#1c1622] text-[#e8dac0] border-[#4d3f32] hover:bg-[#2a2133]'
                }`}
              >
                Sélection [V]
              </button>
              <button
                type="button"
                data-testid="tool-move-btn"
                onClick={() => onSetTool('move')}
                className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  hud.editorTool === 'move'
                    ? 'bg-[#c99e4c] text-[#141019] border-[#f0c76e]'
                    : 'bg-[#1c1622] text-[#e8dac0] border-[#4d3f32] hover:bg-[#2a2133]'
                }`}
              >
                Déplacer [G]
              </button>
              <button
                type="button"
                data-testid="tool-player-btn"
                onClick={() => onSetTool('place_player')}
                className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  hud.editorTool === 'place_player'
                    ? 'bg-[#2a8cb8] text-white border-[#7cd8ff]'
                    : 'bg-[#1c1622] text-[#e8dac0] border-[#4d3f32] hover:bg-[#2a2133]'
                }`}
              >
                Déposer Joueur
              </button>
              <button
                type="button"
                data-testid="tool-marker-btn"
                onClick={() => onSetTool('marker')}
                className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  hud.editorTool === 'marker'
                    ? 'bg-[#b82525] text-white border-[#ff7a7a]'
                    : 'bg-[#1c1622] text-[#e8dac0] border-[#4d3f32] hover:bg-[#2a2133]'
                }`}
              >
                Marqueur ! [E maintenu]
              </button>
              <button
                type="button"
                data-testid="tool-draw-btn"
                onClick={() => onSetTool('draw')}
                className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                  hud.editorTool === 'draw'
                    ? 'bg-[#b82525] text-white border-[#ff7a7a]'
                    : 'bg-[#1c1622] text-[#e8dac0] border-[#4d3f32] hover:bg-[#2a2133]'
                }`}
              >
                Dessin [R maintenu]
              </button>

              {hud.editorTool === 'draw' && (
                <div className="flex items-center gap-1 px-1.5 py-1 bg-[#1a1420] border border-[#4d3f32]">
                  {STROKE_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Couleur ${col}`}
                      onClick={() => setStrokeColor(col)}
                      className={`w-4 h-4 cursor-pointer border ${
                        strokeColor === col ? 'border-white scale-110' : 'border-black/60'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              )}

              {(markers.length > 0 || strokes.length > 0) && (
                <>
                  <button
                    type="button"
                    onClick={onUndoAnnotation}
                    className="px-2 py-1.5 text-xs font-bold bg-[#1c1622] hover:bg-[#2a2133] border border-[#4d3f32] text-[#cfc2ab] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={onClearAnnotations}
                    className="px-2 py-1.5 text-xs font-bold bg-[#1c1622] hover:bg-[#4a1818] border border-[#4d3f32] text-[#e8b4b4] cursor-pointer"
                  >
                    Effacer ({markers.length + strokes.length})
                  </button>
                </>
              )}
            </div>

            {/* Right group: Capture, Save, JSON, Reset, Exit */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUiHidden(true)}
                className="px-2.5 py-1.5 text-xs font-bold bg-[#1c1622] hover:bg-[#2a2133] border border-[#4d3f32] text-[#d6c9b2] cursor-pointer"
              >
                Masquer UI
              </button>
              <button
                type="button"
                data-testid="editor-save-btn"
                onClick={() => onSaveLevel()}
                className="px-3 py-1.5 text-xs font-bold bg-[#285e32] hover:bg-[#337840] border border-[#6cc47a] text-white cursor-pointer"
              >
                Sauvegarder
              </button>
              <button
                type="button"
                data-testid="editor-json-btn"
                onClick={openJsonModal}
                className="px-2.5 py-1.5 text-xs font-bold bg-[#1c1622] hover:bg-[#2a2133] border border-[#c99e4c] text-[#f0c76e] cursor-pointer"
              >
                JSON
              </button>
              {!confirmReset ? (
                <button
                  type="button"
                  data-testid="editor-reset-btn"
                  onClick={() => setConfirmReset(true)}
                  className="px-2.5 py-1.5 text-xs font-bold bg-[#2b1518] hover:bg-[#471d22] border border-[#7d3636] text-[#f0b4a8] cursor-pointer"
                >
                  Reset
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="editor-confirm-reset-btn"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetLevel();
                  }}
                  onMouseLeave={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 text-xs font-bold bg-[#a82424] hover:bg-[#c42c2c] border border-[#ff8a8a] text-white cursor-pointer"
                >
                  Confirmer Reset ?
                </button>
              )}
              <button
                type="button"
                onClick={onExitEditor}
                className="px-2.5 py-1.5 text-xs font-bold bg-[#19141f] hover:bg-[#2a2133] border border-[#4d3f32] text-[#b8ab96] cursor-pointer"
              >
                Menu
              </button>
            </div>
          </header>

          {/* MIDDLE ROW: BANNER (LEFT) + PALETTE SIDEBAR (RIGHT) */}
          <div className="flex-1 flex items-start justify-between gap-3 min-h-0">
            <div>
              {hud.bannerMessage && (
                <div className="max-w-md px-3.5 py-2 bg-[#17111a]/95 border border-[#c99e4c] text-[#f5e7c8] text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.85)]">
                  {hud.bannerMessage}
                </div>
              )}
            </div>

            <aside
              className="w-68 max-h-full flex flex-col gap-2.5 overflow-y-auto bg-[#120e17]/95 border border-[#5e4d3a] p-3 pointer-events-auto shadow-[0_8px_24px_rgba(0,0,0,0.9)]"
              data-testid="editor-palette"
            >
            {/* SELECTED ENTITY INSPECTOR */}
            {hud.selectedEntity && (
              <section
                className="bg-[#1d1624] border border-[#c99e4c] p-2.5"
                data-testid="editor-selection-panel"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-[#f0c76e]">
                    {hud.selectedEntity.type === 'enemy'
                      ? 'Ennemi sélectionné'
                      : hud.selectedEntity.type === 'prop'
                      ? 'Décor sélectionné'
                      : hud.selectedEntity.type === 'world'
                      ? 'Objet du monde'
                      : 'Point de Départ'}
                  </span>
                  <span className="text-[10px] text-[#a69882] tabular-nums">
                    ({hud.selectedEntity.position.x.toFixed(1)}, {hud.selectedEntity.position.y.toFixed(1)}, {hud.selectedEntity.position.z.toFixed(1)})
                  </span>
                </div>

                <div className="text-xs font-bold text-[#f5e7c8] mb-2">
                  {hud.selectedEntity.type === 'enemy' ? (
                    <>
                      {getEnemyMeta(hud.selectedEntity.kind).label}{' '}
                      <span className="text-[10px] font-normal text-[#b5a58d]">
                        ({getEnemyMeta(hud.selectedEntity.kind).aerial ? 'Aérien' : 'Sol'})
                      </span>
                    </>
                  ) : hud.selectedEntity.type === 'prop' ? (
                    getPropMeta(hud.selectedEntity.kind as PropKind).label
                  ) : hud.selectedEntity.type === 'world' ? (
                    hud.selectedEntity.label
                  ) : (
                    'Apparition Joueur'
                  )}
                </div>

                {/* Precision Transform Controls (Move X/Y/Z, Rotate, Scale) */}
                <div className="flex flex-col gap-1.5 mb-2 pb-2 border-b border-[#3a2f40]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-[#9c8c74]">
                      Déplacer (glisser 3D ou pas) :
                    </span>
                    <div className="flex items-center gap-0.5">
                      {[0.25, 0.5, 1].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setMoveStep(s)}
                          className={`px-1.5 py-0.5 text-[10px] font-bold border cursor-pointer ${
                            moveStep === s
                              ? 'bg-[#c99e4c] text-[#141019] border-[#f0c76e]'
                              : 'bg-[#141019] text-[#cfc2ab] border-[#4d3f32]'
                          }`}
                        >
                          {s}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    <button
                      type="button"
                      data-testid="move-x-neg"
                      onClick={() => onMoveSelected(-moveStep, 0, 0)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#f0a8a8] cursor-pointer"
                    >
                      X-
                    </button>
                    <button
                      type="button"
                      data-testid="move-x-pos"
                      onClick={() => onMoveSelected(moveStep, 0, 0)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#f0a8a8] cursor-pointer"
                    >
                      X+
                    </button>
                    <button
                      type="button"
                      data-testid="move-y-neg"
                      onClick={() => onMoveSelected(0, -moveStep, 0)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#a8f0b5] cursor-pointer"
                    >
                      Y-
                    </button>
                    <button
                      type="button"
                      data-testid="move-y-pos"
                      onClick={() => onMoveSelected(0, moveStep, 0)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#a8f0b5] cursor-pointer"
                    >
                      Y+
                    </button>
                    <button
                      type="button"
                      data-testid="move-z-neg"
                      onClick={() => onMoveSelected(0, 0, -moveStep)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#a8c8f0] cursor-pointer"
                    >
                      Z-
                    </button>
                    <button
                      type="button"
                      data-testid="move-z-pos"
                      onClick={() => onMoveSelected(0, 0, moveStep)}
                      className="py-1 bg-[#141019] hover:bg-[#2a2133] border border-[#4d3f32] text-[10px] font-bold text-[#a8c8f0] cursor-pointer"
                    >
                      Z+
                    </button>
                  </div>

                  {hud.selectedEntity.type !== 'spawn' && (
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-testid="rotate-neg-btn"
                        onClick={() => onRotateSelected(-Math.PI / 4)}
                        className="py-1 bg-[#231c2b] hover:bg-[#332940] border border-[#5e4d3a] text-[#e8dac0] text-[11px] font-bold cursor-pointer"
                      >
                        Tourner -45°
                      </button>
                      <button
                        type="button"
                        data-testid="rotate-pos-btn"
                        onClick={() => onRotateSelected(Math.PI / 4)}
                        className="py-1 bg-[#231c2b] hover:bg-[#332940] border border-[#5e4d3a] text-[#e8dac0] text-[11px] font-bold cursor-pointer"
                      >
                        Tourner +45°
                      </button>
                    </div>
                  )}

                  {(hud.selectedEntity.type === 'prop' || hud.selectedEntity.type === 'world') && (
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-testid="scale-neg-btn"
                        onClick={() => onScaleSelected(-0.2)}
                        className="py-1 bg-[#231c2b] hover:bg-[#332940] border border-[#5e4d3a] text-[#e8dac0] text-[11px] font-bold cursor-pointer"
                      >
                        Taille -
                      </button>
                      <button
                        type="button"
                        data-testid="scale-pos-btn"
                        onClick={() => onScaleSelected(0.2)}
                        className="py-1 bg-[#231c2b] hover:bg-[#332940] border border-[#5e4d3a] text-[#e8dac0] text-[11px] font-bold cursor-pointer"
                      >
                        Taille +
                      </button>
                    </div>
                  )}
                </div>

                {hud.selectedEntity.type === 'enemy' && (
                  <div className="flex flex-col gap-1.5 mb-2">
                    <div className="text-[10px] uppercase tracking-wider text-[#9c8c74]">
                      Remplacer par :
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {ENEMY_CATALOG.map((em) => (
                        <button
                          key={em.kind}
                          type="button"
                          data-testid={`replace-enemy-${em.kind}`}
                          disabled={hud.selectedEntity?.type === 'enemy' && hud.selectedEntity.kind === em.kind}
                          onClick={() => onReplaceSelectedEnemy(em.kind)}
                          className={`px-2 py-1 text-[11px] font-bold border text-left cursor-pointer ${
                            hud.selectedEntity?.type === 'enemy' && hud.selectedEntity.kind === em.kind
                              ? 'bg-[#c99e4c] text-[#141019] border-[#f0c76e]'
                              : 'bg-[#141019] hover:bg-[#2a2133] text-[#e8dac0] border-[#4d3f32]'
                          }`}
                        >
                          {em.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {hud.selectedEntity.type !== 'spawn' && (
                  <button
                    type="button"
                    data-testid="delete-selected-btn"
                    onClick={onDeleteSelected}
                    className="w-full py-1.5 bg-[#7a1e1e] hover:bg-[#9c2828] border border-[#c95b5b] text-white text-xs font-bold cursor-pointer"
                  >
                    Supprimer [Suppr]
                  </button>
                )}
              </section>
            )}

            {/* PLAYER SPAWN DRAGGABLE */}
            <section>
              <div className="text-[10px] uppercase tracking-wider font-bold text-[#9c8c74] mb-1.5">
                Joueur (Glisser ou Cliquer)
              </div>
              <div
                draggable
                onDragStart={(e) => startPaletteDrag(e, 'player', 'spawn')}
                className="flex items-center justify-between px-2.5 py-2 bg-[#16222c] hover:bg-[#1e3140] border border-[#3a7ca5] text-xs text-[#d6f3ff] cursor-grab active:cursor-grabbing"
              >
                <span className="font-bold">Point de Départ</span>
                <button
                  type="button"
                  onClick={() => onSetTool('place_player')}
                  className="px-2 py-0.5 bg-[#26506b] hover:bg-[#31688c] text-[10px] font-bold cursor-pointer"
                >
                  Placer
                </button>
              </div>
            </section>

            {/* ENEMIES DRAG & DROP */}
            <section>
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-bold text-[#9c8c74] mb-1.5">
                <span>Ennemis (Glisser-déposer)</span>
                <span className="tabular-nums text-[#cfc2ab]">{hud.editorEnemyCount}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {ENEMY_CATALOG.map((enemy) => (
                  <div
                    key={enemy.kind}
                    draggable
                    data-testid={`palette-enemy-${enemy.kind}`}
                    onDragStart={(e) => startPaletteDrag(e, 'enemy', enemy.kind)}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-[#1b1521] hover:bg-[#271f30] border border-[#4d3f32] text-xs text-[#ece3d2] cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 inline-block border border-black/60"
                        style={{ backgroundColor: ENEMY_SWATCH[enemy.kind] }}
                        aria-hidden="true"
                      />
                      <span className="font-bold">{enemy.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold ${
                          enemy.aerial
                            ? 'bg-[#251f38] text-[#cbb8ff] border border-[#544480]'
                            : 'bg-[#292018] text-[#e3c28d] border border-[#614a32]'
                        }`}
                      >
                        {enemy.aerial ? 'Aérien' : 'Sol'}
                      </span>
                      <button
                        type="button"
                        title={`Poser ${enemy.label} au centre`}
                        aria-label={`Poser ${enemy.label}`}
                        onClick={() => quickDropCenter('enemy', enemy.kind)}
                        className="px-1.5 py-0.5 bg-[#2a2133] hover:bg-[#c99e4c] hover:text-[#141019] border border-[#5e4d3a] text-[11px] font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* PROPS DRAG & DROP */}
            <section>
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-bold text-[#9c8c74] mb-1.5">
                <span>Décors / Props</span>
                <span className="tabular-nums text-[#cfc2ab]">{hud.editorPropCount}</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {PROP_CATALOG.map((prop) => (
                  <div
                    key={prop.kind}
                    draggable
                    data-testid={`palette-prop-${prop.kind}`}
                    onDragStart={(e) => startPaletteDrag(e, 'prop', prop.kind)}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-[#1b1521] hover:bg-[#271f30] border border-[#4d3f32] text-xs text-[#ece3d2] cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 inline-block border border-black/60"
                        style={{ backgroundColor: prop.color }}
                        aria-hidden="true"
                      />
                      <span className="font-bold">{prop.label}</span>
                    </div>
                    <button
                      type="button"
                      title={`Poser ${prop.label} au centre`}
                      aria-label={`Poser ${prop.label}`}
                      onClick={() => quickDropCenter('prop', prop.kind)}
                      className="px-1.5 py-0.5 bg-[#2a2133] hover:bg-[#c99e4c] hover:text-[#141019] border border-[#5e4d3a] text-[11px] font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </aside>
          </div>

          {/* BOTTOM CONTROL HINTS BAR */}
          <footer
            className="self-start px-3 py-1.5 bg-[#120e17]/90 border border-[#4d3f32] text-[11px] text-[#cfc2ab] shrink-0"
          >
            Clic droit glisser: Orienter caméra · Flèches (maintenir = plus rapide) / ZQSD + Espace/C: Voler · Axes XYZ / Clic gauche: Sélectionner & Déplacer · E: Marqueur ! · R: Dessin · Tab: Tester
          </footer>
        </div>
      )}

      {/* JSON EXPORT / IMPORT MODAL */}
      {showJsonModal && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/75 p-6 pointer-events-auto"
          style={{ zIndex: 40 }}
          data-testid="editor-json-modal"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Export / Import JSON du niveau"
            className="max-w-2xl w-full bg-[#141019] border-2 border-[#c99e4c] p-5 text-[#ece3d2] shadow-[0_14px_40px_rgba(0,0,0,0.95)]"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-[#f0e4cc]">
                Données JSON du Niveau
              </h2>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className="px-2.5 py-1 bg-[#231c2b] hover:bg-[#332940] border border-[#5e4d3a] text-xs font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <p className="text-xs text-[#b5a58d] mb-2">
              Copiez ou téléchargez ce JSON pour le partager, ou collez un JSON existant pour l’importer dans le niveau.
            </p>

            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              spellCheck={false}
              className="w-full p-3 bg-[#0c0910] border border-[#4d3f32] text-[#d6e4ff] font-mono text-xs focus:outline-none focus:border-[#c99e4c]"
              aria-label="Contenu JSON du niveau"
            />

            {jsonFeedback && (
              <div className="mt-2 text-xs font-bold text-[#f0c76e]">{jsonFeedback}</div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="px-3.5 py-2 bg-[#231c2b] hover:bg-[#31283c] border border-[#5e4d3a] text-xs font-bold cursor-pointer"
                >
                  Copier JSON
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="px-3.5 py-2 bg-[#231c2b] hover:bg-[#31283c] border border-[#5e4d3a] text-xs font-bold cursor-pointer"
                >
                  Télécharger .json
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ok = onImportJson(jsonText);
                  setJsonFeedback(ok ? 'Niveau importé et appliqué !' : 'Erreur : JSON invalide.');
                }}
                className="px-4 py-2 bg-[#7a1e1e] hover:bg-[#962626] border border-[#c99e4c] text-[#f7ecd5] text-xs font-bold cursor-pointer"
              >
                Importer ce JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
