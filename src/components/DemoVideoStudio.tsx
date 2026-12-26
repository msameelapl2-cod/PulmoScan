import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Download, Video, Loader2 } from 'lucide-react';

const DURATION_MS = 10500; // crisp 10.5-second 16:9 product screen-recording loop
const CANVAS_W = 1920;
const CANVAS_H = 1080;

const SCAN_MAIN_SRC = '/src/assets/images/lung_ct_part_solid_1798299483581.jpg';
const MATCH_1_SRC = '/src/assets/images/lung_ct_part_solid_1798299483581.jpg';
const MATCH_2_SRC = '/src/assets/images/lung_ct_ggn_1798299483509.jpg';
const MATCH_3_SRC = '/src/assets/images/lung_ct_spiculated_1798299482073.jpg';

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const segment = (ms: number, start: number, end: number) =>
  clamp01((ms - start) / Math.max(1, end - start));

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  clicking: boolean,
  scale = 1.0
) {
  ctx.save();
  ctx.translate(x, y);
  const s = clicking ? scale * 0.88 : scale;
  ctx.scale(s, s);

  if (clicking) {
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.48)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.shadowColor = 'rgba(15, 23, 42, 0.32)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 34);
  ctx.lineTo(9, 25);
  ctx.lineTo(17, 40);
  ctx.lineTo(23, 37);
  ctx.lineTo(15, 22);
  ctx.lineTo(27, 22);
  ctx.closePath();

  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  ctx.restore();
}

function drawToggle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  progress: number
) {
  const p = clamp01(progress);
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  const r = Math.round(203 + (6 - 203) * p);
  const g = Math.round(213 + (182 - 213) * p);
  const b = Math.round(225 + (212 - 225) * p);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fill();

  const knobPad = 4;
  const knobR = (h - knobPad * 2) / 2;
  const kx = x + knobPad + knobR + p * (w - h);
  const ky = y + h / 2;

  ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.beginPath();
  ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
}

interface LoadedAssets {
  main: HTMLImageElement;
  m1: HTMLImageElement;
  m2: HTMLImageElement;
  m3: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function renderScene(
  ctx: CanvasRenderingContext2D,
  tMs: number,
  assets: LoadedAssets | null
) {
  const t = Math.max(0, Math.min(DURATION_MS, tMs));

  // Studio backdrop behind crisp browser window
  const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  bg.addColorStop(0, '#E2E8F0');
  bg.addColorStop(1, '#CBD5E1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Browser Window Frame
  const winX = 64;
  const winY = 44;
  const winW = CANVAS_W - 128;
  const winH = CANVAS_H - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  roundRect(ctx, winX, winY, winW, winH, 16);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, winX, winY, winW, winH, 16);
  ctx.clip();

  // Browser Chrome Header
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(winX, winY, winW, 54);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(winX, winY + 54, winW, 1);

  // Window traffic dots
  const dots = ['#F87171', '#FBBF24', '#34D399'];
  dots.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(winX + 28 + i * 22, winY + 27, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  // Address bar
  roundRect(ctx, winX + 440, winY + 11, winW - 880, 32, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('pulmoscan-1.ai.studio/#demo', winX + winW / 2, winY + 27);

  // App Navy-Blue Top Header Bar
  const navY = winY + 55;
  const navH = 68;
  ctx.fillStyle = '#0F1E36';
  ctx.fillRect(winX, navY, winW, navH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PulmoScan', winX + 36, navY + 35);

  const navLinks = ['Scanner', 'Data Bank', 'Progression', 'History'];
  navLinks.forEach((label, idx) => {
    const lx = winX + 250 + idx * 138;
    ctx.fillStyle = idx === 0 ? '#FFFFFF' : '#94A3B8';
    ctx.font = idx === 0 ? '600 16px "Plus Jakarta Sans", sans-serif' : '500 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, lx, navY + 35);
    if (idx === 0) {
      ctx.fillStyle = '#06B6D4';
      ctx.fillRect(lx, navY + navH - 3, 66, 3);
    }
  });

  // Top-right CTA button
  roundRect(ctx, winX + winW - 156, navY + 15, 120, 38, 8);
  ctx.fillStyle = '#0284C7';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('New Scan', winX + winW - 96, navY + 35);

  // Workspace Body Geometry
  const bodyY = navY + navH + 24;
  const bodyH = winH - 55 - navH - 48;

  // Left Navy-Trimmed Control Column
  const leftX = winX + 32;
  const leftW = 300;
  roundRect(ctx, leftX, bodyY, leftW, bodyH, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Right Sidebar (Risk Meter + Databank Matches)
  const rightW = 420;
  const rightX = winX + winW - 32 - rightW;
  roundRect(ctx, rightX, bodyY, rightW, bodyH, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Center Viewer Stage
  const centerX = leftX + leftW + 24;
  const centerW = rightX - centerX - 24;
  roundRect(ctx, centerX, bodyY, centerW, bodyH, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Timeline Phases
  // 0.0–2.4s: Drag & drop CT file into center upload zone
  // 2.4–4.0s: Cyan progress bar fills smoothly
  // 4.0s+: Scan immediately renders in dark center viewer
  // 5.2–6.0s: Cursor glides to "XAI Heatmap" toggle and switches ON
  // 6.0–8.5s: Amber-to-red heatmap + bounding box illuminate nodule; right risk meter animates to Moderate Risk; 3 historical scan cards fade in
  const dragP = easeInOutCubic(segment(t, 350, 2150));
  const uploadDone = t >= 2250;
  const progressP = easeOutCubic(segment(t, 2300, 3850));
  const scanRendered = t >= 3950;
  const heatmapToggleP = easeInOutCubic(segment(t, 5650, 6100));
  const heatmapOnP = easeOutCubic(segment(t, 5850, 6650));
  const meterP = easeOutCubic(segment(t, 6350, 8100));

  // === LEFT SIDEBAR CONTENTS ===
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Screening Controls', leftX + 22, bodyY + 34);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(leftX + 22, bodyY + 56, leftW - 44, 1);

  // Study metadata
  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('STUDY SOURCE', leftX + 22, bodyY + 86);
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText(scanRendered ? 'chest_ct_slice_042.dcm' : 'Awaiting scan...', leftX + 22, bodyY + 112);

  // Modality buttons
  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MODALITY', leftX + 22, bodyY + 158);
  roundRect(ctx, leftX + 22, bodyY + 174, leftW - 44, 40, 8);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  roundRect(ctx, leftX + 26, bodyY + 178, (leftW - 52) / 2, 32, 6);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.fillStyle = '#0F1E36';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Axial CT', leftX + 26 + (leftW - 52) / 4, bodyY + 195);
  ctx.fillStyle = '#64748B';
  ctx.fillText('Chest X-Ray', leftX + 26 + (leftW - 52) * 0.75, bodyY + 195);

  // Preprocessing info
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PREPROCESSING PIPELINE', leftX + 22, bodyY + 252);
  const steps = [
    ['HU Lung Window', 'W:1500 L:-600'],
    ['3D Spatial Denoise', 'Enabled'],
    ['Parenchyma Mask', 'Active'],
  ];
  steps.forEach(([k, v], idx) => {
    const sy = bodyY + 286 + idx * 36;
    ctx.fillStyle = '#334155';
    ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, leftX + 22, sy);
    ctx.fillStyle = scanRendered ? '#0284C7' : '#94A3B8';
    ctx.font = '500 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(scanRendered ? v : 'Standby', leftX + leftW - 22, sy);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(leftX + 22, bodyY + 408, leftW - 44, 1);

  // XAI Heatmap Toggle Switch (Target of cursor!)
  const toggleBoxY = bodyY + 434;
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('XAI Heatmap', leftX + 22, toggleBoxY + 16);
  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Highlight trigger pixels & ROI', leftX + 22, toggleBoxY + 38);

  const toggleX = leftX + leftW - 76;
  const toggleY = toggleBoxY + 6;
  drawToggle(ctx, toggleX, toggleY, 54, 30, heatmapToggleP);

  // Secondary switch visual
  const boxSwitchY = toggleBoxY + 76;
  ctx.fillStyle = '#334155';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Bounding Box', leftX + 22, boxSwitchY + 16);
  drawToggle(ctx, leftX + leftW - 76, boxSwitchY + 2, 54, 30, scanRendered ? heatmapToggleP : 0);

  // Dual-Perspective status summary
  roundRect(ctx, leftX + 22, bodyY + bodyH - 134, leftW - 44, 108, 10);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0F1E36';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Dual-Perspective Mode', leftX + 38, bodyY + bodyH - 104);
  ctx.fillStyle = '#475569';
  ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Local Patch Texture: 58%', leftX + 38, bodyY + bodyH - 76);
  ctx.fillText('Global Anatomy Context: 42%', leftX + 38, bodyY + bodyH - 54);

  // === CENTER VIEWER ===
  // Viewer header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Thoracic CT Viewer', centerX + 24, bodyY + 34);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(scanRendered ? 'R / L · 512×512 · Lung Window' : 'Drop Zone Ready', centerX + centerW - 24, bodyY + 34);

  const stageX = centerX + 22;
  const stageY = bodyY + 58;
  const stageW = centerW - 44;
  const stageH = bodyH - 80;

  if (!scanRendered) {
    // Clean white/cyan upload dropzone
    roundRect(ctx, stageX, stageY, stageW, stageH, 12);
    ctx.fillStyle = dragP > 0.65 && !uploadDone ? '#ECFEFF' : '#F8FAFC';
    ctx.fill();
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = dragP > 0.65 && !uploadDone ? '#06B6D4' : '#CBD5E1';
    ctx.lineWidth = dragP > 0.65 && !uploadDone ? 3 : 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    if (!uploadDone) {
      ctx.fillStyle = '#0F1E36';
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Drop chest CT lung scan (.dcm / .jpg)', stageX + stageW / 2, stageY + stageH / 2 - 14);
      ctx.fillStyle = '#64748B';
      ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'Standardizes HU lung window, denoises parenchyma & screens nodules',
        stageX + stageW / 2,
        stageY + stageH / 2 + 22
      );
    } else {
      // Sleek Cyan Progress Bar Filling
      ctx.fillStyle = '#0F1E36';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Preprocessing & Scanning Lung Fields...', stageX + stageW / 2, stageY + stageH / 2 - 34);

      const barW = 460;
      const barH = 14;
      const barX = stageX + (stageW - barW) / 2;
      const barY = stageY + stageH / 2 + 2;

      roundRect(ctx, barX, barY, barW, barH, 7);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();

      roundRect(ctx, barX, barY, Math.max(14, barW * progressP), barH, 7);
      const cyanGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      cyanGrad.addColorStop(0, '#0284C7');
      cyanGrad.addColorStop(1, '#06B6D4');
      ctx.fillStyle = cyanGrad;
      ctx.fill();

      ctx.fillStyle = '#0284C7';
      ctx.font = '600 15px "IBM Plex Mono", monospace';
      ctx.fillText(`${Math.round(progressP * 100)}%`, stageX + stageW / 2, barY + 42);
    }
  } else {
    // Crisp Dark Radiology Viewport with CT Scan
    roundRect(ctx, stageX, stageY, stageW, stageH, 12);
    ctx.fillStyle = '#05080C';
    ctx.fill();

    ctx.save();
    roundRect(ctx, stageX, stageY, stageW, stageH, 12);
    ctx.clip();

    const imgSide = Math.min(stageW - 40, stageH - 40);
    const imgX = stageX + (stageW - imgSide) / 2;
    const imgY = stageY + (stageH - imgSide) / 2;

    if (assets?.main) {
      const revealP = easeOutCubic(segment(t, 3950, 4450));
      ctx.globalAlpha = revealP;
      ctx.drawImage(assets.main, imgX, imgY, imgSide, imgSide);
      ctx.globalAlpha = 1;
    }

    // Orientation labels
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('R', stageX + 20, stageY + 28);
    ctx.textAlign = 'right';
    ctx.fillText('L', stageX + stageW - 20, stageY + 28);

    // XAI Heatmap Overlay & Thin Bounding Box on the Part-Solid Nodule (RUL)
    if (heatmapOnP > 0.01) {
      const bx = imgX + imgSide * 0.2;
      const by = imgY + imgSide * 0.27;
      const bw = imgSide * 0.155;
      const bh = imgSide * 0.175;
      const ncx = bx + bw / 2;
      const ncy = by + bh / 2;

      // Amber-to-red radial heatmap overlay
      ctx.save();
      ctx.globalAlpha = heatmapOnP * 0.85;
      ctx.globalCompositeOperation = 'screen';
      const heatR = Math.max(bw, bh) * 1.15;
      const hGrad = ctx.createRadialGradient(ncx, ncy, 6, ncx, ncy, heatR);
      hGrad.addColorStop(0, 'rgba(239, 68, 68, 0.96)');
      hGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.72)');
      hGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(ncx, ncy, heatR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Thin crisp bounding box + label
      ctx.save();
      ctx.globalAlpha = heatmapOnP;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, bw, bh);

      roundRect(ctx, bx, by - 30, 198, 24, 4);
      ctx.fillStyle = 'rgba(15, 30, 54, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#FDE68A';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('ROI-1 · Part-Solid Nodule', bx + 8, by - 17);
      ctx.restore();
    }

    // Bottom heatmap scale legend
    if (heatmapOnP > 0.2) {
      ctx.save();
      ctx.globalAlpha = heatmapOnP;
      roundRect(ctx, stageX + stageW - 196, stageY + stageH - 42, 174, 24, 5);
      ctx.fillStyle = 'rgba(15, 23, 32, 0.88)';
      ctx.fill();
      const lGrad = ctx.createLinearGradient(stageX + stageW - 150, 0, stageX + stageW - 64, 0);
      lGrad.addColorStop(0, '#F59E0B');
      lGrad.addColorStop(1, '#EF4444');
      ctx.fillStyle = lGrad;
      ctx.fillRect(stageX + stageW - 150, stageY + stageH - 33, 86, 6);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LOW', stageX + stageW - 182, stageY + stageH - 29);
      ctx.fillText('HIGH', stageX + stageW - 56, stageY + stageH - 29);
      ctx.restore();
    }

    ctx.restore();
  }

  // === RIGHT SIDEBAR: CALIBRATED RISK METER + 3 MATCHING DATABANK CARDS ===
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Risk Stratification', rightX + 24, bodyY + 34);

  // Calibrated Semicircular Risk Meter
  const meterCx = rightX + rightW / 2;
  const meterCy = bodyY + 166;
  const meterR = 88;

  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(meterCx, meterCy, meterR, Math.PI, Math.PI * 2);
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (meterP > 0.01) {
    const targetFrac = 0.56 * meterP; // lands cleanly in Moderate Risk zone
    ctx.beginPath();
    ctx.arc(meterCx, meterCy, meterR, Math.PI, Math.PI + Math.PI * targetFrac);
    const mGrad = ctx.createLinearGradient(meterCx - meterR, meterCy, meterCx + meterR, meterCy);
    mGrad.addColorStop(0, '#10B981');
    mGrad.addColorStop(0.55, '#F59E0B');
    mGrad.addColorStop(1, '#EF4444');
    ctx.strokeStyle = mGrad;
    ctx.stroke();
  }

  // Center readout
  ctx.textAlign = 'center';
  const pct = Math.round(meterP * 56);
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 40px "IBM Plex Mono", monospace';
  ctx.fillText(meterP > 0.02 ? `${pct}%` : '—', meterCx, meterCy - 18);

  ctx.fillStyle = meterP > 0.72 ? '#B45309' : '#64748B';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(meterP > 0.72 ? 'Moderate Risk' : meterP > 0.05 ? 'Calibrating...' : 'Pending Scan', meterCx, meterCy + 16);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.fillText(meterP > 0.72 ? 'ACR Lung-RADS 4A · Ensemble 91% conf.' : '3-Head Ensemble Model', meterCx, meterCy + 42);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(rightX + 24, bodyY + 234, rightW - 48, 1);

  // 3 Matching Historical Scan Cards Fade In
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F1E36';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Matching Databank Cases', rightX + 24, bodyY + 266);

  const cards = [
    {
      code: 'REF-004',
      title: 'Part-Solid Subsolid Nodule',
      outcome: 'Malignant · LR-4A',
      outcomeColor: '#BE123C',
      sim: '91%',
      img: assets?.m1,
      start: 6850,
    },
    {
      code: 'REF-003',
      title: 'Pure Ground-Glass Nodule',
      outcome: 'Indeterminate · LR-3',
      outcomeColor: '#B45309',
      sim: '76%',
      img: assets?.m2,
      start: 7300,
    },
    {
      code: 'REF-005',
      title: 'Spiculated Solid Nodule',
      outcome: 'Malignant · LR-4B',
      outcomeColor: '#BE123C',
      sim: '64%',
      img: assets?.m3,
      start: 7750,
    },
  ];

  cards.forEach((card, idx) => {
    const p = easeOutCubic(segment(t, card.start, card.start + 620));
    if (p <= 0.01) return;

    const cy = bodyY + 292 + idx * 138 + (1 - p) * 20;
    const cx = rightX + 24;
    const cw = rightW - 48;
    const ch = 122;

    ctx.save();
    ctx.globalAlpha = p;

    roundRect(ctx, cx, cy, cw, ch, 10);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = idx === 0 ? '#0284C7' : '#E2E8F0';
    ctx.lineWidth = idx === 0 ? 1.8 : 1;
    ctx.stroke();

    // Thumbnail
    roundRect(ctx, cx + 12, cy + 12, 98, 98, 6);
    ctx.fillStyle = '#05080C';
    ctx.fill();
    if (card.img) {
      ctx.save();
      roundRect(ctx, cx + 12, cy + 12, 98, 98, 6);
      ctx.clip();
      ctx.drawImage(card.img, cx + 12, cy + 12, 98, 98);
      ctx.restore();
    }

    ctx.fillStyle = '#475569';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(card.code, cx + 124, cy + 32);

    ctx.fillStyle = '#0F1E36';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(card.title, cx + 124, cy + 58);

    ctx.fillStyle = card.outcomeColor;
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(card.outcome, cx + 124, cy + 84);

    ctx.fillStyle = '#0284C7';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(card.sim, cx + cw - 16, cy + 34);

    ctx.fillStyle = '#64748B';
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('similarity', cx + cw - 16, cy + 52);

    ctx.restore();
  });

  // === DRAGGED CT FILE CARD (0.0–2.2s) ===
  if (t < 2300) {
    const startX = winX + 120;
    const startY = winY + winH - 180;
    const endX = stageX + stageW / 2 - 128;
    const endY = stageY + stageH / 2 - 42;
    const fx = startX + (endX - startX) * dragP;
    const fy = startY + (endY - startY) * dragP;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    roundRect(ctx, fx, fy, 256, 84, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2;
    ctx.stroke();

    roundRect(ctx, fx + 12, fy + 12, 60, 60, 6);
    ctx.fillStyle = '#05080C';
    ctx.fill();
    if (assets?.main) {
      ctx.save();
      roundRect(ctx, fx + 12, fy + 12, 60, 60, 6);
      ctx.clip();
      ctx.drawImage(assets.main, fx + 12, fy + 12, 60, 60);
      ctx.restore();
    }

    ctx.fillStyle = '#0F1E36';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('chest_ct_slice_042.dcm', fx + 84, fy + 34);
    ctx.fillStyle = '#64748B';
    ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DICOM CT · 512×512', fx + 84, fy + 56);
    ctx.restore();
  }

  // === SMOOTH ANIMATED MOUSE CURSOR ===
  let cursorX = winX + 120 + 200;
  let cursorY = winY + winH - 180 + 40;
  let clicking = false;

  if (t < 2250) {
    const startX = winX + 120 + 210;
    const startY = winY + winH - 180 + 44;
    const endX = stageX + stageW / 2 + 80;
    const endY = stageY + stageH / 2 + 4;
    cursorX = startX + (endX - startX) * dragP;
    cursorY = startY + (endY - startY) * dragP;
    clicking = t >= 250 && t <= 2200;
  } else if (t < 4600) {
    // Hover smoothly in viewer area while progress fills
    const drift = easeInOutCubic(segment(t, 2250, 4600));
    cursorX = stageX + stageW / 2 + 80 + drift * 24;
    cursorY = stageY + stageH / 2 + 4 - drift * 18;
  } else if (t < 5650) {
    // Glide directly to XAI Heatmap toggle switch
    const glide = easeInOutCubic(segment(t, 4600, 5600));
    const sx = stageX + stageW / 2 + 104;
    const sy = stageY + stageH / 2 - 14;
    cursorX = sx + (toggleX + 28 - sx) * glide;
    cursorY = sy + (toggleY + 15 - sy) * glide;
  } else if (t < 6100) {
    cursorX = toggleX + 28;
    cursorY = toggleY + 15;
    clicking = t >= 5650 && t <= 5900;
  } else {
    // Glide gently toward the risk meter / databank matches
    const glide = easeInOutCubic(segment(t, 6100, 7400));
    cursorX = toggleX + 28 + (rightX + 170 - (toggleX + 28)) * glide;
    cursorY = toggleY + 15 + (bodyY + 350 - (toggleY + 15)) * glide;
  }

  drawCursor(ctx, cursorX, cursorY, clicking, 1.0);

  ctx.restore();
}

export function DemoVideoStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetsRef = useRef<LoadedAssets | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(true);
  const [timeMs, setTimeMs] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [assetsLoaded, setAssetsLoaded] = useState(false);

  // Load real lung scan assets for crisp canvas rendering
  useEffect(() => {
    let active = true;
    Promise.all([
      loadImage(SCAN_MAIN_SRC),
      loadImage(MATCH_1_SRC),
      loadImage(MATCH_2_SRC),
      loadImage(MATCH_3_SRC),
    ])
      .then(([main, m1, m2, m3]) => {
        if (!active) return;
        assetsRef.current = { main, m1, m2, m3 };
        setAssetsLoaded(true);
      })
      .catch(() => {
        if (active) setAssetsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Draw frame whenever timeMs or assets change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderScene(ctx, timeMs, assetsRef.current);
  }, [timeMs, assetsLoaded]);

  // Smooth 60fps playback loop
  useEffect(() => {
    if (!isPlaying || isRecording) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = now - lastFrameRef.current;
      lastFrameRef.current = now;
      setTimeMs((prev) => {
        const next = prev + dt;
        return next >= DURATION_MS ? 0 : next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, isRecording]);

  const handleRecordAndDownload = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setRecordError('WebM video recording is not supported in this browser.');
      return;
    }

    setRecordError(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setIsPlaying(false);
    setIsRecording(true);
    setTimeMs(0);

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 8_000_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);
      setIsRecording(false);
      setIsPlaying(true);

      const a = document.createElement('a');
      a.href = url;
      a.download = 'pulmoscan-demo-16x9-60fps.webm';
      a.click();
    };

    recorder.start();
    const startTs = performance.now();
    const ctx = canvas.getContext('2d');

    const stepRecord = (now: number) => {
      const elapsed = now - startTs;
      if (ctx) {
        renderScene(ctx, Math.min(elapsed, DURATION_MS), assetsRef.current);
      }
      setTimeMs(Math.min(elapsed, DURATION_MS));

      if (elapsed < DURATION_MS) {
        requestAnimationFrame(stepRecord);
      } else {
        window.setTimeout(() => recorder.stop(), 180);
      }
    };

    requestAnimationFrame(stepRecord);
  }, [isRecording]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Product Screen-Recording Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Live 16:9 60fps canvas animation demonstrating drag-and-drop CT upload, cyan progress scan, XAI Heatmap toggle, calibrated Moderate Risk meter, and databank retrieval—rendered locally with zero API fees.
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Direct link:{' '}
            <a
              href="https://pulmoscan-1.ai.studio/#demo"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-sky-700 hover:text-sky-900 underline underline-offset-2"
            >
              https://pulmoscan-1.ai.studio/#demo
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRecording}
            onClick={handleRecordAndDownload}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            {isRecording ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Recording 60fps WebM...
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5" />
                Record & Download Video (.webm)
              </>
            )}
          </button>

          {recordedUrl && (
            <a
              href={recordedUrl}
              download="pulmoscan-demo-16x9-60fps.webm"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Save Again
            </a>
          )}
        </div>
      </div>

      {recordError && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {recordError}
        </div>
      )}

      {/* 16:9 Live Preview Canvas */}
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-200 shadow-sm">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block w-full aspect-video h-auto"
          aria-label="PulmoScan 16:9 screen recording animation"
        />

        {/* Playback Controls Bar */}
        <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => {
                setTimeMs(0);
                setIsPlaying(true);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
              aria-label="Replay"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={DURATION_MS}
            step={50}
            disabled={isRecording}
            value={Math.round(timeMs)}
            onChange={(e) => {
              setIsPlaying(false);
              setTimeMs(Number(e.target.value));
            }}
            className="flex-1 accent-sky-600"
            aria-label="Scrub animation timeline"
          />

          <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {(timeMs / 1000).toFixed(1)}s / {(DURATION_MS / 1000).toFixed(1)}s · 1920×1080 · 60fps
          </span>
        </div>
      </div>
    </div>
  );
}
