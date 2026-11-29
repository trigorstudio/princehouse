import React from 'react';
import type { KeyboardLayout } from '../game/types';
import { getControlHints } from '../game/controls';

interface TitleScreenProps {
  keyboardLayout: KeyboardLayout;
  onChangeLayout: (layout: KeyboardLayout) => void;
  onStart: () => void;
  onOpenEditor: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  keyboardLayout,
  onChangeLayout,
  onStart,
  onOpenEditor,
}) => {
  const hints = getControlHints(keyboardLayout);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none"
      data-testid="title-screen"
    >
      {/* Top negative-space title lockup */}
      <div className="flex flex-col items-center pt-2 md:pt-4 text-center pointer-events-auto">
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
          Haunted Castle
        </h1>
        <p className="mt-1.5 text-xs md:text-sm tracking-[0.22em] uppercase text-[#c4b18f] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
          Chroniques du Pont d’Obsidienne
        </p>

        {/* Primary Action & Level Editor + Keyboard Selector */}
        <div className="mt-5 flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-8 py-3.5 bg-[#7a1e1e] hover:bg-[#962626] active:translate-y-0.5 text-[#f7ecd5] font-display text-lg font-bold tracking-wider border-2 border-[#c99e4c] shadow-[0_6px_20px_rgba(0,0,0,0.8)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f0c76e]"
            >
              Entrer dans le Domaine
            </button>

            <button
              type="button"
              data-testid="open-editor-btn"
              onClick={onOpenEditor}
              className="px-5 py-3.5 bg-[#1a1420]/95 hover:bg-[#2a2134] active:translate-y-0.5 text-[#f0c76e] font-display text-base font-bold tracking-wider border-2 border-[#6e5a42] shadow-[0_6px_20px_rgba(0,0,0,0.8)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f0c76e]"
            >
              Éditeur de Niveau
            </button>
          </div>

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

      {/* Single flat borderless control hint line in bottom safe margin */}
      <div className="text-center text-xs text-[#cfc2ab]/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
        {hints.move} Déplacer · {hints.sprint} Sprint · {hints.jump} Sauter · {hints.interact} Interagir · {hints.leftHand} · {hints.rightHand}
      </div>
    </div>
  );
};
