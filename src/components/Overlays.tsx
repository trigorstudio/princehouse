import React from 'react';
import type { HudSnapshot, KeyboardLayout } from '../game/types';

interface OverlaysProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onRespawn: () => void;
  onReturnTitle: () => void;
  onCloseNote: () => void;
  onChangeLayout: (layout: KeyboardLayout) => void;
}

export const Overlays: React.FC<OverlaysProps> = ({
  hud,
  onResume,
  onRestart,
  onRespawn,
  onReturnTitle,
  onCloseNote,
  onChangeLayout,
}) => {
  if (hud.phase === 'note') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-6"
        data-testid="note-modal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Note du Gardien"
          className="max-w-lg w-full bg-[#dcc89e] text-[#2a1d12] border-4 border-[#5c4024] p-7 shadow-[0_14px_40px_rgba(0,0,0,0.9)]"
        >
          <h2 className="font-display text-xl font-bold tracking-wide border-b border-[#8a6d43] pb-2 mb-4">
            Feuille posée sur la table
          </h2>
          <p className="text-base leading-relaxed font-medium italic">
            « Parmi tous les bouquins de la bibliothèque, il faut retirer le{' '}
            <span className="font-bold text-[#1d5e2b] underline">bouquin vert</span>. C’est là que se trouve de quoi ouvrir le coffre. »
          </p>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onCloseNote}
              className="px-5 py-2 bg-[#4a321b] hover:bg-[#5e4124] text-[#f5e7c8] text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              Reposer la feuille [E]
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-6"
        data-testid="pause-modal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Pause"
          className="max-w-md w-full bg-[#141019] border-2 border-[#c99e4c] p-6 text-[#ece3d2] shadow-[0_14px_40px_rgba(0,0,0,0.9)]"
        >
          <h2 className="font-display text-2xl font-bold text-center tracking-wider text-[#f0e4cc] mb-5">
            Pause
          </h2>

          {/* Keyboard Layout Toggle */}
          <div className="mb-5">
            <div className="text-xs text-[#b5a58d] mb-2 text-center">Disposition du clavier</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeLayout('azerty')}
                className={`py-2 text-xs font-bold border cursor-pointer ${
                  hud.keyboardLayout === 'azerty'
                    ? 'bg-[#c99e4c] text-[#141019] border-[#c99e4c]'
                    : 'bg-[#1d1724] text-[#cfc2ab] border-[#4d3f32]'
                }`}
              >
                AZERTY (ZQSD)
              </button>
              <button
                type="button"
                onClick={() => onChangeLayout('qwerty')}
                className={`py-2 text-xs font-bold border cursor-pointer ${
                  hud.keyboardLayout === 'qwerty'
                    ? 'bg-[#c99e4c] text-[#141019] border-[#c99e4c]'
                    : 'bg-[#1d1724] text-[#cfc2ab] border-[#4d3f32]'
                }`}
              >
                QWERTY (WASD)
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 bg-[#7a1e1e] hover:bg-[#962626] text-[#f7ecd5] font-bold border border-[#c99e4c] cursor-pointer"
            >
              Reprendre
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#231c2b] hover:bg-[#31283c] text-[#e8dac0] font-bold border border-[#5e4d3a] cursor-pointer"
            >
              Recommencer la partie
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 bg-[#19141f] hover:bg-[#261f30] text-[#b8ab96] font-bold border border-[#3d332a] cursor-pointer"
            >
              Écran titre
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#1c0606]/85 p-6"
        data-testid="gameover-modal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vous êtes mort"
          className="max-w-md w-full bg-[#140c0f] border-2 border-[#a82424] p-7 text-center text-[#f2e2d2] shadow-[0_14px_40px_rgba(0,0,0,0.95)]"
        >
          <h2 className="font-display text-3xl font-bold tracking-widest text-[#e03e3e]">
            VOUS ÊTES MORT
          </h2>
          <p className="mt-2 text-xs text-[#bfa99b]">
            Les ennemis du domaine se relèveront lorsque vous renaîtrez au brasero.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs border-y border-[#4a2626] py-3">
            <div>
              <div className="text-[#9e857a]">Point de sauvegarde</div>
              <div className="font-bold text-[#f0c76e] mt-0.5">
                {hud.activeCheckpoint === 'courtyard' ? 'Cour du Château' : 'Milieu du Pont'}
              </div>
            </div>
            <div>
              <div className="text-[#9e857a]">Ennemis vaincus</div>
              <div className="font-bold tabular-nums mt-0.5">{hud.kills}</div>
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={onRespawn}
            className="mt-6 w-full py-3 bg-[#7a1e1e] hover:bg-[#962626] text-[#f7ecd5] font-display font-bold tracking-wider border border-[#c99e4c] cursor-pointer"
          >
            Revenir au point de sauvegarde
          </button>
        </div>
      </div>
    );
  }

  if (hud.phase === 'victory') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#140905]/85 p-6"
        data-testid="victory-modal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Relique Infernale conquise"
          className="max-w-md w-full bg-[#17111a] border-2 border-[#d4a44a] p-7 text-center text-[#f2e6cf] shadow-[0_14px_40px_rgba(0,0,0,0.95)]"
        >
          <h2 className="font-display text-2xl md:text-3xl font-bold tracking-wider text-[#f0c76e]">
            RELIQUE INFERNALE CONQUISE
          </h2>
          <p className="mt-2 text-xs text-[#cfc0a8]">
            Vous avez survécu à la chute abyssale et triomphé des Profondeurs Infernales.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 text-xs border-y border-[#4d3f32] py-3">
            <div>
              <div className="text-[#9c8c74]">Temps</div>
              <div className="font-bold tabular-nums mt-0.5">{hud.elapsedSec}s</div>
            </div>
            <div>
              <div className="text-[#9c8c74]">Ennemis</div>
              <div className="font-bold tabular-nums mt-0.5">{hud.kills}</div>
            </div>
            <div>
              <div className="text-[#9c8c74]">Morts</div>
              <div className="font-bold tabular-nums mt-0.5">{hud.deaths}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRespawn}
              className="w-full py-3 bg-[#7a1e1e] hover:bg-[#962626] text-[#f7ecd5] font-display font-bold tracking-wider border border-[#c99e4c] cursor-pointer"
            >
              Remonter au Pont & Continuer
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#231c2b] hover:bg-[#31283c] text-[#e8dac0] font-bold border border-[#5e4d3a] cursor-pointer"
            >
              Nouvelle Partie
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
