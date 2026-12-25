// Minimal tactile recipe index card icon rendered purely with Node zlib (zero external deps).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(bg[0] + (fg[0] - bg[0]) * a),
    Math.round(bg[1] + (fg[1] - bg[1]) * a),
    Math.round(bg[2] + (fg[2] - bg[2]) * a)
  ];
}

function roundedRectDist(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function renderIcon(size) {
  const bg = [0xec, 0xe7, 0xdc];       // warm linen desk
  const shadow = [0x45, 0x3b, 0x30];   // soft card shadow
  const backCard = [0xf2, 0xec, 0xdf]; // secondary stacked card
  const card = [0xfb, 0xf8, 0xf1];     // heavy cotton index card
  const accent = [0x8c, 0x3f, 0x2e];   // terracotta double rule
  const rule = [0xd6, 0xcd, 0xbc];     // index card line
  const ink = [0x26, 0x23, 0x1e];      // warm charcoal mark
  const sage = [0x4b, 0x64, 0x53];     // checked circle dot

  const data = Buffer.alloc((size * 3 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const hw = size * 0.34;
  const hh = size * 0.28;
  const rad = size * 0.045;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * (size * 3 + 1) + 1;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = bg;

      // Back stacked card peeking beneath top-right
      const backD = roundedRectDist(px, py, cx + size * 0.03, cy - size * 0.035, hw * 0.96, hh * 0.96, rad);
      if (backD < 1.2) {
        col = mix(col, shadow, Math.max(0, 1 - Math.abs(backD) / 4) * 0.08);
      }
      if (backD < 0.7) {
        col = mix(col, backCard, Math.max(0, Math.min(1, 0.5 - backD)));
      }

      // Soft drop shadow for front index card
      const shD = roundedRectDist(px, py, cx, cy + size * 0.03, hw, hh, rad);
      if (shD < size * 0.06) {
        const sAlpha = Math.max(0, 1 - Math.max(0, shD) / (size * 0.06));
        col = mix(col, shadow, sAlpha * sAlpha * 0.16);
      }

      // Main cotton index card
      const cardD = roundedRectDist(px, py, cx, cy + size * 0.015, hw, hh, rad);
      if (cardD < 0.75) {
        const aa = Math.max(0, Math.min(1, 0.5 - cardD));
        let c = card;

        // Subtle left-to-right card border tone
        const leftEdge = cx - hw;
        const rightEdge = cx + hw;
        const topEdge = cy + size * 0.015 - hh;
        const padX = size * 0.075;
        const lineX0 = leftEdge + padX;
        const lineX1 = rightEdge - padX;

        // Terracotta double top rule (iconic recipe card header)
        const ruleTop = topEdge + size * 0.115;
        const ruleTop2 = ruleTop + Math.max(2, size * 0.018);
        if (px >= lineX0 && px <= lineX1) {
          const t1 = Math.max(1.5, size * 0.013);
          const d1 = Math.abs(py - ruleTop);
          const d2 = Math.abs(py - ruleTop2);
          if (d1 < t1) c = mix(c, accent, Math.min(1, t1 - d1 + 0.35));
          if (d2 < t1 * 0.55) c = mix(c, accent, Math.min(1, (t1 * 0.55 - d2 + 0.35) * 0.65));
        }

        // Index card title bar (small charcoal stroke + right "×" badge)
        const barY = topEdge + size * 0.065;
        const titleD = roundedRectDist(px, py, leftEdge + size * 0.21, barY, size * 0.135, Math.max(2, size * 0.018), size * 0.01);
        if (titleD < 0.7) c = mix(c, ink, Math.max(0, Math.min(1, 0.5 - titleD)));

        // Three horizontal ingredient rows with proportional tick bars
        const rows = [
          { ry: topEdge + size * 0.225, lw: 0.22, rw: 0.11, checked: true },
          { ry: topEdge + size * 0.345, lw: 0.28, rw: 0.085, checked: false },
          { ry: topEdge + size * 0.465, lw: 0.19, rw: 0.125, checked: false }
        ];
        const lineH = Math.max(1, size * 0.008);
        for (const r of rows) {
          const ruleY = r.ry + size * 0.042;
          if (px >= lineX0 && px <= lineX1 && Math.abs(py - ruleY) < lineH) {
            c = mix(c, rule, Math.min(1, lineH - Math.abs(py - ruleY) + 0.4));
          }
          // Dot / check mark
          const dotX = lineX0 + size * 0.024;
          const dotDist = Math.hypot(px - dotX, py - r.ry);
          const dotR = size * 0.023;
          if (r.checked) {
            if (dotDist < dotR + 0.6) c = mix(c, sage, Math.max(0, Math.min(1, dotR + 0.5 - dotDist)));
          } else {
            const ringDist = Math.abs(dotDist - dotR * 0.88);
            const ringT = Math.max(1.2, size * 0.008);
            if (ringDist < ringT) c = mix(c, rule, Math.min(1, ringT - ringDist + 0.3) * 0.95);
          }

          // Ingredient text line
          const nameX0 = lineX0 + size * 0.075;
          const nameHW = size * r.lw * 0.5;
          const nameD = roundedRectDist(px, py, nameX0 + nameHW, r.ry, nameHW, Math.max(1.6, size * 0.012), size * 0.008);
          if (nameD < 0.7) {
            c = mix(c, r.checked ? sage : ink, Math.max(0, Math.min(1, 0.5 - nameD)) * (r.checked ? 0.55 : 0.82));
          }

          // Right-aligned scaled quantity block (terracotta anchor on middle row)
          const qtyHW = size * r.rw * 0.5;
          const qtyD = roundedRectDist(px, py, lineX1 - qtyHW, r.ry, qtyHW, Math.max(1.8, size * 0.014), size * 0.008);
          if (qtyD < 0.7) {
            c = mix(c, r.ry === rows[1].ry ? accent : ink, Math.max(0, Math.min(1, 0.5 - qtyD)) * (r.ry === rows[1].ry ? 0.95 : 0.7));
          }
        }

        // Crisp hairline border
        if (cardD > -1.4 && cardD < 0.2) {
          c = mix(c, shadow, 0.14);
        }

        col = mix(col, c, aa);
      }

      data[rowOffset + x * 3] = col[0];
      data[rowOffset + x * 3 + 1] = col[1];
      data[rowOffset + x * 3 + 2] = col[2];
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync('icons/app-' + n + '.png', renderIcon(n));
}
console.log('Generated recipe-scale icons (180, 192, 512).');
