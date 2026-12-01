import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onPause,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100));
  const bossPct =
    hud.bossHp !== null && hud.bossMaxHp
      ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5"
      data-testid="game-hud"
    >
      {/* Low HP vignette */}
      {hpPct <= 30 && (
        <div
          className="fixed inset-0 pointer-events-none border-[12px] border-[#8f1414]/45"
          aria-hidden="true"
        />
      )}

      {/* TOP ROW: Vitality Bars (Left) | Zone & Boss (Center) | Utility Buttons (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: HP & Mana Bars */}
        <div className="flex flex-col gap-2 min-w-[210px] max-w-[260px] bg-[#120e17]/90 border border-[#5e4d3a] p-2.5 shadow-[0_4px_12px_rgba(0,0,0,0.7)]">
          {/* HP Bar */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#e8dac0] mb-1">
              <span className="flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[#d93636]" aria-hidden="true">
                  <path
                    d="M12 21s-7.5-4.8-9.5-9.2C1.1 8.6 3.1 5 6.8 5c2 0 3.9 1.1 5.2 2.8C13.3 6.1 15.2 5 17.2 5c3.7 0 5.7 3.6 4.3 6.8C19.5 16.2 12 21 12 21z"
                    fill="currentColor"
                    stroke="#1c0d0d"
                    strokeWidth="2"
                  />
                </svg>
                VIE
              </span>
              <span className="tabular-nums" data-testid="hud-hp">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="h-3 w-full bg-[#241618] border border-[#4f3d2d] overflow-hidden">
              <div
                className="h-full bg-[#b82525] transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] tracking-wider text-[#9c8c74]" data-testid="hud-kills">
              Ennemis vaincus :{' '}
              <span className="text-[#e8dac0] font-bold tabular-nums">{hud.kills}</span>
            </div>
          </div>

          {/* Mana Bar (débloquée avec un bâton) */}
          {(hud.hasMagicStaff || hud.hasRayStaff) && (
            <div data-testid="hud-mana-container">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#cfe0ff] mb-1">
                <span className="flex items-center gap-1.5">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[#4e8cff]" aria-hidden="true">
                    <polygon
                      points="12,2 19,12 12,22 5,12"
                      fill="currentColor"
                      stroke="#10182b"
                      strokeWidth="2"
                    />
                  </svg>
                  MANA
                </span>
                <span className="tabular-nums" data-testid="hud-mana">
                  {hud.mana}/{hud.maxMana}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#141a29] border border-[#3a4b70] overflow-hidden">
                <div
                  className="h-full bg-[#2f74e8] transition-[width] duration-100"
                  style={{ width: `${manaPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Oxygène sous l'eau (Prince House) */}
          {hud.oxygen !== null && (
            <div data-testid="hud-oxygen-container">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#b8e8d8] mb-1">
                <span>OXYGÈNE</span>
                <span className="tabular-nums">{hud.oxygen}%</span>
              </div>
              <div className="h-2.5 w-full bg-[#0f1c18] border border-[#2f5a48] overflow-hidden">
                <div
                  className="h-full bg-[#3ec88e] transition-[width] duration-100"
                  style={{ width: `${Math.max(0, Math.min(100, hud.oxygen))}%` }}
                />
              </div>
            </div>
          )}

          {/* Inventory / Key Clue */}
          {hud.hasChestKey && !hud.progression.chestOpened && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#f0c76e] pt-0.5">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                <circle cx="8" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
                <path d="M12 12h9v4m-3-4v3" stroke="currentColor" strokeWidth="2.5" fill="none" />
              </svg>
              <span>Clé du Coffre</span>
            </div>
          )}

          {/* Items majeurs Prince House */}
          {hud.phItems && (
            <div className="pt-1 border-t border-[#4a3c2c]" data-testid="hud-ph-items">
              <div className="text-[9px] uppercase tracking-wider text-[#9c8c74] mb-1">Reliques du Prince</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['pickaxe', 'Pioche'],
                    ['templeKey', 'Clé'],
                    ['obsidianBoots', 'Bottes'],
                    ['doubleJump', 'Saut×2'],
                    ['divingSuit', 'Scaph.'],
                    ['rayStaff', 'Rayon'],
                    ['bow', 'Arc'],
                    ['excalibur', 'Excal.'],
                  ] as const
                ).map(([id, label]) => (
                  <div
                    key={id}
                    className={`px-1 py-0.5 text-center text-[9px] font-bold border ${
                      hud.phItems?.[id]
                        ? 'bg-[#2e2415] border-[#e0b251] text-[#ffe9b3]'
                        : 'bg-[#141019]/60 border-[#332a24] text-[#5e544a]'
                    }`}
                  >
                    {hud.phItems?.[id] ? label : '?'}
                  </div>
                ))}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-[#9c8c74] mt-1.5 mb-1">Reliques du Prototype</div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['hasMagicStaff', 'Feu'],
                    ['hasMace', 'Massue'],
                    ['hasBoomerang', 'Boomer.'],
                  ] as const
                ).map(([id, label]) => (
                  <div
                    key={id}
                    className={`px-1 py-0.5 text-center text-[9px] font-bold border ${
                      hud.progression[id]
                        ? 'bg-[#2e2415] border-[#e0b251] text-[#ffe9b3]'
                        : 'bg-[#141019]/60 border-[#332a24] text-[#5e544a]'
                    }`}
                  >
                    {hud.progression[id] ? label : '?'}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Zone Name, Mini-Boss Bar & Event Banner */}
        <div className="flex flex-col items-center gap-2 max-w-md text-center">
          {hud.phase === 'editor' && (
            <div className="px-4 py-1 bg-[#120e17]/85 border border-[#4d3f32]">
              <span className="font-display text-xs md:text-sm font-bold tracking-wider text-[#dfd0b4]">
                {hud.zoneLabel}
              </span>
            </div>
          )}

          {hud.bossHp !== null && hud.bossMaxHp !== null && (
            <div
              className="fixed left-1/2 bottom-24 -translate-x-1/2 w-[min(78vw,860px)] bg-[#140d12]/95 border-2 border-[#8f3636] px-3 py-2.5 shadow-[0_6px_22px_rgba(0,0,0,0.85)]"
              data-testid="boss-health-bar"
            >
              <div className="flex items-end justify-between gap-4 mb-1.5">
                <span className="font-display text-sm md:text-lg font-bold tracking-[0.16em] uppercase text-[#ffd6c8]">
                  {hud.bossName}
                </span>
                <span className="tabular-nums text-[11px] md:text-xs font-bold text-[#e8a89c]">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="h-4 md:h-5 w-full bg-[#261214] border border-[#5e2626] shadow-inner">
                <div
                  className="h-full bg-[#cc2b2b] transition-[width] duration-100"
                  style={{ width: `${bossPct}%` }}
                />
              </div>
            </div>
          )}

          {hud.bannerMessage && (
            <div className="px-4 py-2 bg-[#17111a]/95 border border-[#c99e4c] text-[#f5e7c8] text-xs md:text-sm font-medium shadow-[0_4px_14px_rgba(0,0,0,0.8)]">
              {hud.bannerMessage}
            </div>
          )}
        </div>

        {/* Top-Right: Mute [M] & Pause [P] */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Activer le son' : 'Couper le son'}
            title="Son [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 flex items-center justify-center bg-[#120e17]/90 hover:bg-[#241c2b] border border-[#5e4d3a] text-[#e8dac0] cursor-pointer"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M22 9l-6 6M16 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.5 8.5a5 5 0 010 7M19 5a9 9 0 010 14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause"
            title="Pause [P / Échap]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 flex items-center justify-center bg-[#120e17]/90 hover:bg-[#241c2b] border border-[#5e4d3a] text-[#e8dac0] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" />
              <rect x="14" y="5" width="4" height="14" />
            </svg>
          </button>
        </div>
      </div>

      {/* CENTER CROSSHAIR & INTERACT PROMPT */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
        aria-hidden="true"
      >
        {/* Crisp PS1 diamond crosshair */}
        <svg viewBox="0 0 16 16" className="w-4 h-4 text-[#f5ebd6]/85">
          <rect x="7" y="1" width="2" height="4" fill="currentColor" />
          <rect x="7" y="11" width="2" height="4" fill="currentColor" />
          <rect x="1" y="7" width="4" height="2" fill="currentColor" />
          <rect x="11" y="7" width="4" height="2" fill="currentColor" />
        </svg>

        {hud.interactPrompt && (
          <div className="mt-6 px-3 py-1.5 bg-[#120e17]/95 border border-[#c99e4c] text-[#f5e7c8] text-xs font-bold whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {hud.interactPrompt}
          </div>
        )}
      </div>

      {/* BOTTOM CORNERS: Left Hand (Shield) & Right Hand (Sword / Magic Staff) */}
      <div className="flex items-end justify-between gap-4">
        {/* Left Hand */}
        <div
          className={`px-3 py-2 border text-xs transition-colors ${
            hud.isBlocking
              ? 'bg-[#2e2415]/95 border-[#e0b251] text-[#ffe9b3]'
              : 'bg-[#120e17]/88 border-[#4d3f32] text-[#cfc2ab]'
          }`}
          data-testid="hud-left-hand"
        >
          <div className="text-[10px] uppercase tracking-wider text-[#9c8c74]">Main Gauche · Clic Gauche</div>
          <div className="font-bold mt-0.5">
            {hud.isSprinting
              ? 'Bouclier (Désactivé en sprint)'
              : hud.isBlocking
              ? 'Bouclier (Garde frontale · 100%)'
              : 'Bouclier'}
          </div>
        </div>

        {/* Center subtle pointer-lock prompt if unlocked */}
        {!hud.pointerLocked && (
          <div className="hidden md:block text-[11px] text-[#d6c9b2]/80 bg-[#120e17]/75 px-3 py-1 border border-[#3c3128]">
            Cliquez pour viser · {hud.keyboardLayout === 'azerty' ? 'ZQSD' : 'WASD'} · Maj Sprint · Espace Saut · E Interagir
          </div>
        )}

        {/* Right Hand */}
        <div
          className={`px-3 py-2 border text-xs text-right transition-colors ${
            hud.isSprinting
              ? 'bg-[#241b12]/95 border-[#d49a45] text-[#ffe1ad]'
              : 'bg-[#120e17]/88 border-[#5e4d3a] text-[#e8dac0]'
          }`}
        >
          <div className="text-[10px] uppercase tracking-wider text-[#9c8c74]">
            Main Droite · Clic Droit {hud.hasMagicStaff || hud.hasMace || hud.progression.hasBoomerang || hud.hasPickaxe || hud.hasRayStaff || hud.hasBow ? '· Molette' : ''}
          </div>
          <div className="font-bold mt-0.5 text-[#f5e7c8]" data-testid="hud-right-weapon">
            {hud.isSprinting
              ? 'Sprint · Clic Droit = Charge'
              : hud.rightWeapon === 'staff'
              ? 'Bâton Magique (25 Mana)'
              : hud.rightWeapon === 'mace'
              ? 'Massue lourde'
              : hud.rightWeapon === 'pickaxe'
              ? 'Pioche (brise les éboulements)'
              : hud.rightWeapon === 'raystaff'
              ? 'Bâton de rayon (8 Mana)'
              : hud.rightWeapon === 'boomerang'
              ? 'Boomerang (gratuit)'
              : hud.rightWeapon === 'bow'
              ? 'Arc du chasseur (portée ×2)'
              : hud.rightWeapon === 'excalibur'
              ? '⚔ Excalibur (52 dégâts)'
              : 'Épée longue'}
          </div>
        </div>
      </div>
    </div>
  );
};
