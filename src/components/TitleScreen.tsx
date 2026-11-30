import React from 'react';
import type { KeyboardLayout } from '../game/types';
import { getControlHints } from '../game/controls';

interface TitleScreenProps {
  keyboardLayout: KeyboardLayout;
  onChangeLayout: (layout: KeyboardLayout) => void;
  onStart: () => void;
  onStartPrinceHouse: () => void;
  onOpenEditor: (mode: 'niveau0' | 'prince') => void;
}

function readSavedProgression(key: string): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(key);
    const progression = raw ? JSON.parse(raw)?.progression : null;
    if (progression && typeof progression === 'object' && !Array.isArray(progression)) {
      return progression as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  keyboardLayout,
  onChangeLayout,
  onStart,
  onStartPrinceHouse,
  onOpenEditor,
}) => {
  const hints = getControlHints(keyboardLayout);
  const [adventureUnlocked, setAdventureUnlocked] = React.useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('ph_prototype_completed') === '1',
  );
  const [hasSave, setHasSave] = React.useState(
    () =>
      typeof localStorage !== 'undefined' &&
      (localStorage.getItem('ph_save_v1') !== null || localStorage.getItem('proto_save_v1') !== null),
  );
  const adminToolsVisible =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('admin');

  const resetSave = () => {
    if (!window.confirm('Effacer toute la sauvegarde ? (aventure + déblocage prototype)')) return;
    localStorage.removeItem('ph_save_v1');
    localStorage.removeItem('proto_save_v1');
    localStorage.removeItem('ph_proto_inventory_v1');
    localStorage.removeItem('ph_prototype_completed');
    setAdventureUnlocked(false);
    setHasSave(false);
  };

  const unlockAllItems = () => {
    const protoProgression = {
      ...readSavedProgression('proto_save_v1'),
      hasChestKey: true,
      hasMagicStaff: true,
      hasMace: true,
      hasBoomerang: true,
      hellRelicClaimed: false,
    };
    localStorage.setItem('proto_save_v1', JSON.stringify({ progression: protoProgression }));
    localStorage.setItem(
      'ph_proto_inventory_v1',
      JSON.stringify({ hasMagicStaff: true, hasMace: true, hasBoomerang: true }),
    );

    const phProgression = {
      ...readSavedProgression('ph_save_v1'),
      hasPickaxe: true,
      hasTempleKey: true,
      hasObsidianBoots: true,
      hasDoubleJump: true,
      hasDivingSuit: true,
      hasRayStaff: true,
    };
    localStorage.setItem('ph_save_v1', JSON.stringify({ progression: phProgression }));
    localStorage.setItem('ph_prototype_completed', '1');
    setAdventureUnlocked(true);
    setHasSave(true);
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none"
      data-testid="title-screen"
    >
      {/* Top negative-space title lockup */}
      <div className="flex flex-col items-center pt-24 md:pt-32 text-center pointer-events-auto">
        <svg
          viewBox="0 0 120 56"
          className="w-20 h-10 mb-2 text-[#d4a44a]"
          aria-hidden="true"
        >
          {/* Gothic Crown & Crossed Blade Crest */}
          <path
            d="M22 40 L30 16 L46 28 L60 8 L74 28 L90 16 L98 40 Z"
            fill="#24161a"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="miter"
          />
          <rect x="20" y="42" width="80" height="5" fill="currentColor" />
          <polygon points="60,18 65,28 60,36 55,28" fill="#a82424" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="30" cy="14" r="3" fill="currentColor" />
          <circle cx="60" cy="6" r="3.5" fill="currentColor" />
          <circle cx="90" cy="14" r="3" fill="currentColor" />
        </svg>

        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-wider text-[#f0e4cc] drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)] [text-wrap:balance]">
          Prince House
        </h1>
        {false && (
          <p className="mt-1.5 text-xs md:text-sm tracking-[0.22em] uppercase text-[#c4b18f] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            Chroniques du Pont d’Obsidienne
          </p>
        )}
      </div>

      {/* Primary Action & Level Editor + Keyboard Selector — centré verticalement */}
      <div className="flex-1 flex items-center justify-center pointer-events-auto">
        <div className="flex flex-col items-center gap-3 -translate-y-20 md:-translate-y-28">
          <div className="flex flex-col items-center justify-center gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onStart}
                className="px-8 py-3.5 bg-[#7a1e1e] hover:bg-[#962626] active:translate-y-0.5 text-[#f7ecd5] font-display text-lg font-bold tracking-wider border-2 border-[#c99e4c] shadow-[0_6px_20px_rgba(0,0,0,0.8)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f0c76e]"
              >
                1 - Prototype
              </button>
              <button
                type="button"
                data-testid="open-editor-proto-btn"
                onClick={() => onOpenEditor('niveau0')}
                className="px-3 py-3.5 bg-[#1a1420]/95 hover:bg-[#2a2134] active:translate-y-0.5 text-[#f0c76e] font-display text-xs font-bold tracking-wider border-2 border-[#6e5a42] shadow-[0_6px_20px_rgba(0,0,0,0.8)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f0c76e]"
              >
                Éditeur Proto
              </button>
            </div>

            {adventureUnlocked && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-start="true"
                  data-testid="start-princehouse-btn"
                  onClick={onStartPrinceHouse}
                  className="px-9 py-4 bg-[#1d3a6e] hover:bg-[#284d8f] active:translate-y-0.5 text-[#f0e6c8] font-display text-xl font-bold tracking-wider border-2 border-[#e8c25a] shadow-[0_6px_24px_rgba(20,40,90,0.7)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f0c76e]"
                >
                  2 - Eveil du Prince
                </button>
                <button
                  type="button"
                  data-testid="open-editor-aventure-btn"
                  onClick={() => onOpenEditor('prince')}
                  className="px-3 py-4 bg-[#101a28]/95 hover:bg-[#1a2a40] active:translate-y-0.5 text-[#8ec8ff] font-display text-xs font-bold tracking-wider border-2 border-[#3e5a7a] shadow-[0_6px_20px_rgba(0,0,0,0.8)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8ec8ff]"
                >
                  Éditeur Aventure
                </button>
              </div>
            )}
          </div>

          {!adventureUnlocked && adminToolsVisible && (
            <button
              type="button"
              data-testid="admin-unlock-btn"
              onClick={() => {
                localStorage.setItem('ph_prototype_completed', '1');
                setAdventureUnlocked(true);
              }}
              className="mt-1 px-4 py-1.5 bg-transparent hover:bg-[#1a2a1a] text-[#5a7a5a] hover:text-[#8ec88e] text-[11px] font-bold tracking-wider border border-[#2a4a2a] transition-colors cursor-pointer whitespace-nowrap"
            >
              Admin : débloquer l'aventure
            </button>
          )}

          {adminToolsVisible && (
            <button
              type="button"
              data-testid="admin-unlock-all-btn"
              onClick={unlockAllItems}
              className="mt-1 px-4 py-1.5 bg-transparent hover:bg-[#2a2410] text-[#8a7a3a] hover:text-[#e0c76e] text-[11px] font-bold tracking-wider border border-[#4a3d1a] transition-colors cursor-pointer whitespace-nowrap"
            >
              Admin : unlock all
            </button>
          )}

          {(hasSave || adventureUnlocked) && (
            <button
              type="button"
              data-testid="reset-save-btn"
              onClick={resetSave}
              className="mt-1 px-4 py-1.5 bg-transparent hover:bg-[#2a1010] text-[#8a4a4a] hover:text-[#d47a7a] text-[11px] font-bold tracking-wider border border-[#4a2a2a] transition-colors cursor-pointer whitespace-nowrap"
            >
              Reset la sauvegarde
            </button>
          )}

          <div
            className="flex items-center gap-1 p-1 bg-[#141019]/90 border border-[#4a3e4d]"
            role="group"
            aria-label="Disposition du clavier"
          >
            <button
              type="button"
              onClick={() => onChangeLayout('azerty')}
              className={`px-3.5 py-1.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                keyboardLayout === 'azerty'
                  ? 'bg-[#c99e4c] text-[#141019]'
                  : 'text-[#c4b6a6] hover:text-white'
              }`}
            >
              AZERTY (ZQSD)
            </button>
            <button
              type="button"
              onClick={() => onChangeLayout('qwerty')}
              className={`px-3.5 py-1.5 text-xs font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                keyboardLayout === 'qwerty'
                  ? 'bg-[#c99e4c] text-[#141019]'
                  : 'text-[#c4b6a6] hover:text-white'
              }`}
            >
              QWERTY (WASD)
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control hint line in bottom safe margin + réseaux sociaux à droite */}
      <div className="relative text-center text-xs text-[#cfc2ab]/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
        {hints.move} Déplacer · {hints.sprint} Sprint · {hints.jump} Sauter · {hints.interact} Interagir · {hints.leftHand} · {hints.rightHand}
        <div className="absolute right-0 bottom-0 flex items-center gap-4 pointer-events-auto">
          <a
            href="https://github.com/trigortech/princehouse"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub · Prince House"
            className="text-[#a5988e] hover:text-[#f0c76e] transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
              <path d="M12 .3a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .1-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.49 5.92.43.38.82 1.11.82 2.24v3.32c0 .32.21.7.82.58A12 12 0 0 0 12 .3z" />
            </svg>
          </a>
          <a
            href="https://x.com/Trigor_Studio"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Twitter · Trigor Studio"
            className="text-[#a5988e] hover:text-[#f0c76e] transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
              <path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.41l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93 6.07-6.93zm-1.29 19.5h2.04L6.48 3.24H4.3l13.31 17.41z" />
            </svg>
          </a>
          <a
            href="https://youtube.com/@Trigor_Studio"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="YouTube · Trigor Studio"
            className="text-[#a5988e] hover:text-[#f0c76e] transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
              <path d="M23.5 6.2a3 3 0 0 0-2.12-2.12C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.53A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.12 2.12c1.88.53 9.38.53 9.38.53s7.5 0 9.38-.53a3 3 0 0 0 2.12-2.12A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.27 3.6-6.27 3.6z" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
};
