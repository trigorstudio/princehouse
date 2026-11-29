import * as THREE from 'three';

export interface Ps1Textures {
  castleStone: THREE.CanvasTexture;
  bridgeCobble: THREE.CanvasTexture;
  woodPlanks: THREE.CanvasTexture;
  crimsonCarpet: THREE.CanvasTexture;
  mountainRock: THREE.CanvasTexture;
  swampMud: THREE.CanvasTexture;
  swampWater: THREE.CanvasTexture;
  lava: THREE.CanvasTexture;
  obsidian: THREE.CanvasTexture;
  bookshelf: THREE.CanvasTexture;
  paperNote: THREE.CanvasTexture;
  bone: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  grassTop: THREE.CanvasTexture;
  grassSide: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  evilSmileGraffiti: THREE.CanvasTexture;
  skyboxFaces: THREE.CanvasTexture[];
  dispose: () => void;
}

function makeSeededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createPixelCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number, rand: () => number) => void,
  seed: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size, makeSeededRng(seed));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  // Crisp PS1 nearest-neighbor texel filtering
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createPs1Textures(): Ps1Textures {
  // 1. Weathered Castle Stone Bricks (32x32)
  const castleStone = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#3a3b42';
    ctx.fillRect(0, 0, size, size);
    const rows = 4;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 8;
      for (let c = -1; c < 3; c++) {
        const bx = c * 16 + offset;
        const by = r * rowH;
        const shade = 68 + Math.floor(rand() * 24);
        ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 8})`;
        ctx.fillRect(bx + 1, by + 1, 14, rowH - 2);
        // Top highlight pixel edge
        ctx.fillStyle = `rgb(${shade + 16}, ${shade + 18}, ${shade + 22})`;
        ctx.fillRect(bx + 1, by + 1, 14, 1);
      }
    }
    // Pixel grime / moss flecks
    for (let i = 0; i < 65; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      ctx.fillStyle = rand() > 0.7 ? '#3d4f38' : '#2c2d33';
      ctx.fillRect(x, y, 1, 1);
    }
  }, 101);

  // 2. Grand Bridge Cobble (32x32)
  const bridgeCobble = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#2b2a30';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const v = 52 + Math.floor(rand() * 28);
        ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v + 4})`;
        ctx.fillRect(x + 1, y + 1, 6, 6);
        if (rand() > 0.5) {
          ctx.fillStyle = `rgb(${v + 12}, ${v + 10}, ${v + 15})`;
          ctx.fillRect(x + 1, y + 1, 5, 1);
        }
      }
    }
  }, 202);

  // 3. Medieval Oak Planks (32x32)
  const woodPlanks = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#332014';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      const base = 74 + Math.floor(rand() * 20);
      ctx.fillStyle = `rgb(${base}, ${Math.floor(base * 0.62)}, ${Math.floor(base * 0.36)})`;
      ctx.fillRect(0, y + 1, size, 6);
      // Grain lines
      ctx.fillStyle = `rgb(${base - 18}, ${Math.floor((base - 18) * 0.6)}, ${Math.floor((base - 18) * 0.35)})`;
      ctx.fillRect(Math.floor(rand() * 12), y + 3, 14, 1);
      // Iron rivets
      ctx.fillStyle = '#25262b';
      ctx.fillRect(2, y + 2, 1, 1);
      ctx.fillRect(size - 3, y + 5, 1, 1);
    }
  }, 303);

  // 4. Faded Royal Crimson Carpet (32x32)
  const crimsonCarpet = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#5e1a22';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#8b6a2b';
    ctx.fillRect(0, 1, size, 2);
    ctx.fillRect(0, size - 3, size, 2);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#702029' : '#4a1319';
      ctx.fillRect(Math.floor(rand() * size), 4 + Math.floor(rand() * (size - 8)), 1, 1);
    }
  }, 404);

  // 5. Strange Mountain Violet-Slate Rock (32x32)
  const mountainRock = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#362d47';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const w = 1 + Math.floor(rand() * 4);
      const h = 1 + Math.floor(rand() * 3);
      const pick = rand();
      ctx.fillStyle = pick > 0.85 ? '#6d5794' : pick > 0.45 ? '#483c5e' : '#261f33';
      ctx.fillRect(x, y, w, h);
    }
  }, 505);

  // 6. Swamp Mud (32x32)
  const swampMud = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#2a2b1d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 120; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      ctx.fillStyle = rand() > 0.7 ? '#3d4728' : rand() > 0.35 ? '#363022' : '#1d1e14';
      ctx.fillRect(x, y, 2, 1);
    }
  }, 606);

  // 7. Toxic Swamp Water (32x32)
  const swampWater = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#1e3321';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      ctx.fillStyle = rand() > 0.75 ? '#446b3b' : '#29472c';
      ctx.fillRect(x, y, 3, 1);
    }
  }, 707);

  // 8. Molten Hell Lava (32x32)
  const lava = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#b52809';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 110; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const w = 1 + Math.floor(rand() * 3);
      const h = 1 + Math.floor(rand() * 3);
      const r = rand();
      ctx.fillStyle = r > 0.82 ? '#ffd23f' : r > 0.5 ? '#f56217' : '#6e1405';
      ctx.fillRect(x, y, w, h);
    }
  }, 808);

  // 9. Obsidian Basalt (32x32)
  const obsidian = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#17141d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      ctx.fillStyle = rand() > 0.88 ? '#692414' : rand() > 0.4 ? '#25202e' : '#0f0c14';
      ctx.fillRect(x, y, 2, 2);
    }
  }, 909);

  // 10. Pixel Bookshelf (32x32)
  const bookshelf = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#382213';
    ctx.fillRect(0, 0, size, size);
    const palette = ['#8f2b2b', '#2d4b7a', '#755c2b', '#4d325e', '#2d6340', '#694228'];
    for (let shelf = 0; shelf < 2; shelf++) {
      const sy = shelf * 16;
      ctx.fillStyle = '#24140a';
      ctx.fillRect(2, sy + 2, size - 4, 12);
      let bx = 2;
      while (bx < size - 4) {
        const bw = 2 + Math.floor(rand() * 3);
        const bh = 9 + Math.floor(rand() * 3);
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        ctx.fillRect(bx, sy + 14 - bh, Math.min(bw, size - 2 - bx), bh);
        bx += bw + 1;
      }
    }
  }, 1010);

  // 11. Aged Paper Note (32x32)
  const paperNote = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#d9c89e';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#baa577';
    ctx.fillRect(0, 0, size, 2);
    ctx.fillRect(0, size - 2, size, 2);
    ctx.fillStyle = '#473623';
    for (let y = 5; y < 27; y += 4) {
      const len = 14 + Math.floor(rand() * 10);
      ctx.fillRect(4, y, len, 1);
    }
  }, 1111);

  // 12. Weathered Bone (16x16)
  const bone = createPixelCanvas(16, (ctx, size, rand) => {
    ctx.fillStyle = '#cfc7b0';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#ded8c5' : '#a89f87';
      ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
    }
  }, 1212);

  // 13. Concrete Block (32x32)
  const concrete = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#6c7078';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#53565e';
    ctx.fillRect(0, 0, size, 2);
    ctx.fillRect(0, 0, 2, size);
    ctx.fillStyle = '#8b9099';
    ctx.fillRect(2, 2, size - 4, 1);
    for (let i = 0; i < 110; i++) {
      const r = rand();
      ctx.fillStyle = r > 0.7 ? '#7e838c' : r > 0.35 ? '#5f636b' : '#4a4d54';
      ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 1);
    }
  }, 1313);

  // 14. Dirt Block (32x32)
  const dirt = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#5c3f24';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i++) {
      const r = rand();
      ctx.fillStyle = r > 0.78 ? '#785432' : r > 0.4 ? '#4a311a' : '#3a2614';
      ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 2);
    }
  }, 1414);

  // 15. Grass Top (32x32)
  const grassTop = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#386e2e';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i++) {
      const r = rand();
      ctx.fillStyle = r > 0.72 ? '#54913f' : r > 0.35 ? '#2d5924' : '#457a34';
      ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 1);
    }
  }, 1515);

  // 16. Grass Side (32x32)
  const grassSide = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#5c3f24';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#4a311a' : '#73502f';
      ctx.fillRect(Math.floor(rand() * size), 6 + Math.floor(rand() * (size - 6)), 2, 2);
    }
    ctx.fillStyle = '#3d7830';
    ctx.fillRect(0, 0, size, 7);
    for (let x = 0; x < size; x += 2) {
      const drop = 2 + Math.floor(rand() * 5);
      ctx.fillStyle = rand() > 0.5 ? '#4f913d' : '#2d5924';
      ctx.fillRect(x, 4, 2, drop);
    }
  }, 1616);

  // 17. Wooden Crate (32x32)
  const crate = createPixelCanvas(32, (ctx, size, rand) => {
    ctx.fillStyle = '#6e4926';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#916336';
    ctx.fillRect(3, 3, size - 6, size - 6);
    ctx.fillStyle = '#523418';
    ctx.fillRect(0, 0, size, 3);
    ctx.fillRect(0, size - 3, size, 3);
    ctx.fillRect(0, 0, 3, size);
    ctx.fillRect(size - 3, 0, 3, size);
    for (let i = 0; i < size; i += 2) {
      ctx.fillStyle = '#694422';
      ctx.fillRect(i, i, 3, 2);
      ctx.fillRect(size - 3 - i, i, 3, 2);
    }
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#7d542d' : '#5e3c1d';
      ctx.fillRect(3 + Math.floor(rand() * (size - 6)), 3 + Math.floor(rand() * (size - 6)), 2, 1);
    }
  }, 1717);

  // 18. Machiavellian Smile Graffiti (64x64 transparent PS1 spray/paint decal)
  const evilSmileGraffiti = createPixelCanvas(64, (ctx, size, rand) => {
    ctx.clearRect(0, 0, size, size);

    // Subtle dark blood-red under-spray halo
    ctx.fillStyle = 'rgba(72, 6, 10, 0.55)';
    for (let i = 0; i < 240; i++) {
      const rx = 8 + Math.floor(rand() * 48);
      const ry = 10 + Math.floor(rand() * 44);
      ctx.fillRect(rx, ry, 2, 2);
    }

    // Sinister slanted eyes (crimson outer + bright yellow-white inner slit)
    ctx.fillStyle = '#c41616';
    for (let i = 0; i < 12; i++) {
      // Left eye slanted downward toward center
      ctx.fillRect(11 + i, 14 + Math.floor(i * 0.45), 3, 5);
      // Right eye slanted downward toward center
      ctx.fillRect(50 - i, 14 + Math.floor(i * 0.45), 3, 5);
    }
    ctx.fillStyle = '#ffe885';
    for (let i = 2; i < 10; i++) {
      ctx.fillRect(11 + i, 15 + Math.floor(i * 0.45), 2, 3);
      ctx.fillRect(50 - i, 15 + Math.floor(i * 0.45), 2, 3);
    }

    // Evil wide crescent grin (thick jagged crimson mouth + bone-white sharp fangs)
    for (let x = 8; x <= 56; x++) {
      const t = (x - 32) / 24; // -1..1
      const topY = Math.round(42 - (1 - t * t) * 4 + (1 - Math.abs(t)) * 3);
      const botY = Math.round(52 - (t * t) * 14);
      const h = Math.max(4, botY - topY);

      // Black/crimson mouth cavity + jagged edge
      ctx.fillStyle = '#180406';
      ctx.fillRect(x, topY, 1, h);
      ctx.fillStyle = '#d11b1b';
      ctx.fillRect(x, topY - 2, 1, 3);
      ctx.fillRect(x, topY + h, 1, 3);
    }

    // Sharp jagged PS1 teeth / fangs inside grin
    ctx.fillStyle = '#f2e8d0';
    for (let tx = 11; tx <= 51; tx += 5) {
      const t = (tx - 32) / 24;
      const topY = Math.round(42 - (1 - t * t) * 4 + (1 - Math.abs(t)) * 3);
      const botY = Math.round(52 - (t * t) * 14);
      const midY = Math.round((topY + botY) * 0.5);
      // Upper fang pointing down
      ctx.fillRect(tx, topY, 3, Math.max(3, midY - topY + 1));
      ctx.fillRect(tx + 1, topY, 1, Math.max(4, midY - topY + 2));
      // Lower fang pointing up
      ctx.fillRect(tx + 2, midY, 2, Math.max(3, botY - midY));
    }

    // Crimson paint drips hanging beneath the grin & eyes
    ctx.fillStyle = '#b31414';
    for (const [dx, dy, dh] of [[14, 22, 6], [48, 22, 5], [16, 49, 8], [26, 54, 7], [38, 53, 9], [49, 46, 6]]) {
      ctx.fillRect(dx, dy, 2, dh);
      ctx.fillRect(dx, dy + dh, 1, 2);
    }
  }, 1818, 1, 1);

  // 19. Retro PS1 6-Face Gothic Night Skybox (+X, -X, +Y, -Y, +Z, -Z)
  const makeSkyFace = (faceIdx: number, seed: number) => {
    const tex = createPixelCanvas(256, (ctx, size, rand) => {
      if (faceIdx === 3) {
        // Bottom (-Y): deep misty abyss matching fog horizon
        ctx.fillStyle = '#161422';
        ctx.fillRect(0, 0, size, size);
        return;
      }

      if (faceIdx === 2) {
        // Top (+Y): deep twilight starfield with subtle indigo cloud wisps
        ctx.fillStyle = '#070610';
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 2) {
          for (let x = 0; x < size; x += 2) {
            const n = Math.sin(x * 0.045 + y * 0.03) + Math.cos(x * 0.025 - y * 0.05);
            if (n > 0.72) {
              ctx.fillStyle = '#120f24';
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
        for (let i = 0; i < 160; i++) {
          const sx = Math.floor(rand() * size);
          const sy = Math.floor(rand() * size);
          const b = rand();
          ctx.fillStyle = b > 0.88 ? '#ffe7b3' : b > 0.45 ? '#b8c4e8' : '#6c7499';
          ctx.fillRect(sx, sy, b > 0.94 ? 2 : 1, 1);
        }
        return;
      }

      // Side faces (+X, -X, +Z, -Z): gothic night gradient + dither + clouds + distant ridges + fog band
      const bands = [
        { yEnd: 56, col: '#070610', next: '#0d0b1a' },
        { yEnd: 124, col: '#0d0b1a', next: '#141124' },
        { yEnd: 184, col: '#141124', next: '#1c172e' },
        { yEnd: 222, col: '#1c172e', next: '#171424' },
        { yEnd: 256, col: '#161422', next: '#161422' },
      ];
      for (let y = 0; y < size; y++) {
        let bIdx = 0;
        while (bIdx < bands.length - 1 && y >= bands[bIdx].yEnd) bIdx++;
        const band = bands[bIdx];
        const prevY = bIdx === 0 ? 0 : bands[bIdx - 1].yEnd;
        const t = (y - prevY) / Math.max(1, band.yEnd - prevY);
        for (let x = 0; x < size; x++) {
          const dither = ((x + y) & 1) === 0 ? 0.35 : 0.7;
          ctx.fillStyle = t > dither ? band.next : band.col;
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Crisp small PS1 stars in upper sky
      for (let i = 0; i < 110; i++) {
        const sx = Math.floor(rand() * size);
        const sy = Math.floor(rand() * 148);
        const b = rand();
        ctx.fillStyle = b > 0.88 ? '#fff0c4' : b > 0.45 ? '#aebbe0' : '#677094';
        ctx.fillRect(sx, sy, b > 0.93 ? 2 : 1, 1);
      }

      // Ragged purple/slate twilight cloud wisps
      for (let c = 0; c < 8; c++) {
        const cx = 20 + Math.floor(rand() * 216);
        const cy = 44 + Math.floor(rand() * 98);
        const cw = 28 + Math.floor(rand() * 44);
        const ch = 6 + Math.floor(rand() * 9);
        for (let dy = -ch; dy <= ch; dy++) {
          for (let dx = -cw; dx <= cw; dx++) {
            const dist = (dx * dx) / (cw * cw) + (dy * dy) / (ch * ch);
            if (dist < 0.85 && rand() > 0.32) {
              const px = (cx + dx + size) % size;
              const py = cy + dy;
              if (py >= 0 && py < 190) {
                ctx.fillStyle = dy < 0 ? '#231c38' : '#181329';
                ctx.fillRect(px, py, 1, 1);
              }
            }
          }
        }
      }

      // North face (-Z, index 5, behind the Haunted Castle): Pale Amber-Gold Full Moon!
      if (faceIdx === 5) {
        const mx = 128;
        const my = 96;
        const mr = 21;
        // Soft dithered moon halo
        for (let dy = -38; dy <= 38; dy++) {
          for (let dx = -38; dx <= 38; dx++) {
            const r = Math.hypot(dx, dy);
            if (r > mr && r <= 36 && ((dx + dy) & 1) === 0 && rand() > r / 40) {
              ctx.fillStyle = r < 27 ? '#4a3d5a' : '#2c233e';
              ctx.fillRect(mx + dx, my + dy, 1, 1);
            }
          }
        }
        // Moon disc with subtle PS1 craters
        for (let dy = -mr; dy <= mr; dy++) {
          for (let dx = -mr; dx <= mr; dx++) {
            const r = Math.hypot(dx, dy);
            if (r <= mr) {
              const crater =
                Math.hypot(dx + 6, dy + 4) < 6 ||
                Math.hypot(dx - 8, dy - 6) < 4.5 ||
                Math.hypot(dx - 3, dy + 9) < 3.5;
              ctx.fillStyle = r > mr - 2 ? '#c79f79' : crater ? '#cbb694' : '#f2dfc2';
              ctx.fillRect(mx + dx, my + dy, 1, 1);
            }
          }
        }
      }

      // Distant jagged mountain / gothic spire silhouettes fading seamlessly into horizon fog
      const horizonBase = 186;
      for (let x = 0; x < size; x++) {
        const angle = (x / size) * Math.PI * 2 + faceIdx * 1.37;
        const ridge =
          Math.sin(angle * 2) * 14 +
          Math.cos(angle * 5 + 0.8) * 8 +
          Math.sin(angle * 11) * 4;
        const ridgeY = Math.round(horizonBase - Math.abs(ridge));
        for (let y = ridgeY; y < 216; y++) {
          if (y < 194) {
            ctx.fillStyle = y < ridgeY + 3 ? '#110e1d' : '#0e0c18';
          } else {
            ctx.fillStyle = ((x + y) & 1) === 0 ? '#161422' : '#110e1d';
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }, seed, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const skyboxFaces = [0, 1, 2, 3, 4, 5].map((faceIdx) => makeSkyFace(faceIdx, 2000 + faceIdx * 131));

  return {
    castleStone,
    bridgeCobble,
    woodPlanks,
    crimsonCarpet,
    mountainRock,
    swampMud,
    swampWater,
    lava,
    obsidian,
    bookshelf,
    paperNote,
    bone,
    concrete,
    dirt,
    grassTop,
    grassSide,
    crate,
    evilSmileGraffiti,
    skyboxFaces,
    dispose: () => {
      castleStone.dispose();
      bridgeCobble.dispose();
      woodPlanks.dispose();
      crimsonCarpet.dispose();
      mountainRock.dispose();
      swampMud.dispose();
      swampWater.dispose();
      lava.dispose();
      obsidian.dispose();
      bookshelf.dispose();
      paperNote.dispose();
      bone.dispose();
      concrete.dispose();
      dirt.dispose();
      grassTop.dispose();
      grassSide.dispose();
      crate.dispose();
      evilSmileGraffiti.dispose();
      for (const face of skyboxFaces) {
        face.dispose();
      }
    },
  };
}

