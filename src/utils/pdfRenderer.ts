import {
  getTemplateMeta,
  getTemplateStyleFlags,
  resolveResumeDocumentKind,
} from '../constants/templates';
import type { ResumeDocument, SectionId } from '../types/resume';
import { COVER_LETTER_ENTRY_FILE, resolveProjectSource } from './latexProject';
import {
  parseLatexToStructuredDoc,
  type LatexHeaderLine,
  type LatexSectionBlockItem,
  type LatexStyleConfig,
  type LatexStructuredSection,
} from './latexStructure';
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  buildDocumentBlocks,
  getA4PageMetrics,
  paginateBlocksByHeights,
  type ResumeLayoutBlock,
} from './resumeLayout';
import { getSectionDisplayLabel } from './sectionStatus';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255,
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
    ];
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0.09,
    Number.isFinite(g) ? g : 0.11,
    Number.isFinite(b) ? b : 0.09,
  ];
}

function mixHex(fgHex: string, bgHex: string, fgWeight: number): [number, number, number] {
  const [fr, fg, fb] = hexToRgb(fgHex);
  const [br, bg, bb] = hexToRgb(bgHex);
  const w = Math.max(0, Math.min(1, fgWeight));
  return [
    fr * w + br * (1 - w),
    fg * w + bg * (1 - w),
    fb * w + bb * (1 - w),
  ];
}

function rgbStr(rgb: [number, number, number]): string {
  return `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)}`;
}

function toPdfWinAnsiLiteral(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const code = text.charCodeAt(i);
    if (ch === '\\') {
      out += '\\\\';
    } else if (ch === '(') {
      out += '\\(';
    } else if (ch === ')') {
      out += '\\)';
    } else if (code === 0x2022) {
      out += '\\225'; // bullet •
    } else if (code === 0x2013) {
      out += '\\226'; // en-dash –
    } else if (code === 0x2014) {
      out += '\\227'; // em-dash —
    } else if (code === 0x2018 || code === 0x2019) {
      out += "'";
    } else if (code === 0x201c || code === 0x201d) {
      out += '"';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, '0')}`;
    } else {
      out += '-';
    }
  }
  return out;
}

function estimateTextWidthPt(text: string, fontSize: number, isBold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if ('iIl|.,:;!\'` '.includes(ch)) {
      units += 0.3;
    } else if ('tfrj()-[]/\\'.includes(ch)) {
      units += 0.36;
    } else if ('mMwW@%#&'.includes(ch)) {
      units += 0.84;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.67;
    } else if (ch >= '0' && ch <= '9') {
      units += 0.56;
    } else {
      units += 0.52;
    }
  }
  return units * fontSize * (isBold ? 1.07 : 1.0);
}

function wrapLinesPt(
  text: string,
  maxWidthPt: number,
  fontSize: number,
  isBold = false,
): string[] {
  const lines: string[] = [];
  const safeMax = Math.max(40, maxWidthPt);

  for (const para of text.split(/\r?\n/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (!current || estimateTextWidthPt(candidate, fontSize, isBold) <= safeMax) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

interface PdfPageCanvas {
  cmds: string[];
}

function py(topY: number): number {
  return A4_HEIGHT_PT - topY;
}

function pushFillRect(
  cmds: string[],
  x: number,
  topY: number,
  w: number,
  h: number,
  rgb: [number, number, number],
): void {
  cmds.push(`${rgbStr(rgb)} rg ${x.toFixed(2)} ${py(topY + h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
}

function pushStrokeLine(
  cmds: string[],
  x1: number,
  topY1: number,
  x2: number,
  topY2: number,
  rgb: [number, number, number],
  lineWidth = 0.75,
): void {
  cmds.push(
    `${lineWidth.toFixed(2)} w ${rgbStr(rgb)} RG ${x1.toFixed(2)} ${py(topY1).toFixed(2)} m ${x2.toFixed(2)} ${py(topY2).toFixed(2)} l S`,
  );
}

function pushRoundedRect(
  cmds: string[],
  x: number,
  topY: number,
  w: number,
  h: number,
  r: number,
  fillRgb?: [number, number, number],
  strokeRgb?: [number, number, number],
  lineWidth = 1,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  const k = 0.55228 * rad;
  const x0 = x;
  const y0 = py(topY + h);
  const x1 = x + w;
  const y1 = py(topY);

  const path = [
    `${(x0 + rad).toFixed(2)} ${y0.toFixed(2)} m`,
    `${(x1 - rad).toFixed(2)} ${y0.toFixed(2)} l`,
    `${(x1 - rad + k).toFixed(2)} ${y0.toFixed(2)} ${x1.toFixed(2)} ${(y0 + rad - k).toFixed(2)} ${x1.toFixed(2)} ${(y0 + rad).toFixed(2)} c`,
    `${x1.toFixed(2)} ${(y1 - rad).toFixed(2)} l`,
    `${x1.toFixed(2)} ${(y1 - rad + k).toFixed(2)} ${(x1 - rad + k).toFixed(2)} ${y1.toFixed(2)} ${(x1 - rad).toFixed(2)} ${y1.toFixed(2)} c`,
    `${(x0 + rad).toFixed(2)} ${y1.toFixed(2)} l`,
    `${(x0 + rad - k).toFixed(2)} ${y1.toFixed(2)} ${x0.toFixed(2)} ${(y1 - rad + k).toFixed(2)} ${x0.toFixed(2)} ${(y1 - rad).toFixed(2)} c`,
    `${x0.toFixed(2)} ${(y0 + rad).toFixed(2)} l`,
    `${x0.toFixed(2)} ${(y0 + rad - k).toFixed(2)} ${(x0 + rad - k).toFixed(2)} ${y0.toFixed(2)} ${(x0 + rad).toFixed(2)} ${y0.toFixed(2)} c`,
    'h',
  ].join(' ');

  if (fillRgb && strokeRgb) {
    cmds.push(`${rgbStr(fillRgb)} rg ${lineWidth.toFixed(2)} w ${rgbStr(strokeRgb)} RG ${path} B`);
  } else if (fillRgb) {
    cmds.push(`${rgbStr(fillRgb)} rg ${path} f`);
  } else if (strokeRgb) {
    cmds.push(`${lineWidth.toFixed(2)} w ${rgbStr(strokeRgb)} RG ${path} S`);
  }
}

function pushText(
  cmds: string[],
  text: string,
  x: number,
  topBaselineY: number,
  fontSize: number,
  fontRef: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6',
  rgb: [number, number, number],
): void {
  if (!text) return;
  cmds.push(
    `BT /${fontRef} ${fontSize.toFixed(2)} Tf ${rgbStr(rgb)} rg 1 0 0 1 ${x.toFixed(2)} ${py(topBaselineY).toFixed(2)} Tm (${toPdfWinAnsiLiteral(text)}) Tj ET`,
  );
}

async function prepareAvatarJpegBytes(
  photoUrl: string,
  bgHex: string,
  roundedRect: boolean,
): Promise<Uint8Array | null> {
  if (!photoUrl) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        if (roundedRect) {
          const r = 18;
          ctx.moveTo(r, 0);
          ctx.lineTo(size - r, 0);
          ctx.quadraticCurveTo(size, 0, size, r);
          ctx.lineTo(size, size - r);
          ctx.quadraticCurveTo(size, size, size - r, size);
          ctx.lineTo(r, size);
          ctx.quadraticCurveTo(0, size, 0, size - r);
          ctx.lineTo(0, r);
          ctx.quadraticCurveTo(0, 0, r, 0);
        } else {
          ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        }
        ctx.closePath();
        ctx.clip();

        const minSide = Math.min(img.naturalWidth || size, img.naturalHeight || size);
        const sx = ((img.naturalWidth || size) - minSide) / 2;
        const sy = ((img.naturalHeight || size) - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        ctx.restore();

        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const base64 = dataUrl.split(',')[1];
        if (!base64) {
          resolve(null);
          return;
        }
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve(bytes);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = photoUrl;
  });
}

function drawAvatarPdf(
  cmds: string[],
  x: number,
  topY: number,
  size: number,
  fullName: string,
  shape: 'circle' | 'rounded',
  borderHex: string,
  bgHex: string,
  darkBg: boolean,
  hasImageXObject: boolean,
): void {
  const radius = shape === 'circle' ? size / 2 : 6;
  const borderRgb = hexToRgb(darkBg ? '#FFFFFF' : borderHex);

  if (hasImageXObject) {
    cmds.push(
      `q ${size.toFixed(2)} 0 0 ${size.toFixed(2)} ${x.toFixed(2)} ${py(topY + size).toFixed(2)} cm /Im1 Do Q`,
    );
    pushRoundedRect(cmds, x, topY, size, size, radius, undefined, borderRgb, 1.5);
    return;
  }

  const fillRgb = darkBg
    ? mixHex('#FFFFFF', bgHex, 0.2)
    : mixHex('#171D16', '#FFFFFF', 0.05);
  pushRoundedRect(cmds, x, topY, size, size, radius, fillRgb, borderRgb, 1.5);

  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'AS';
  const fontSize = 11.5;
  const w = estimateTextWidthPt(initials, fontSize, true);
  const textRgb = darkBg ? hexToRgb('#FFFFFF') : hexToRgb(borderHex);
  pushText(
    cmds,
    initials,
    x + (size - w) / 2,
    topY + size / 2 + fontSize * 0.35,
    fontSize,
    'F2',
    textRgb,
  );
}

/**
 * Computes exact height and draws (when cmds != null) a layout block inside a column.
 */
function layoutOrDrawBlock(
  doc: ResumeDocument,
  block: ResumeLayoutBlock,
  blockIdxOnPage: number,
  colX: number,
  startTopY: number,
  colWidth: number,
  cmds: string[] | null,
  hasAvatarImg: boolean,
  colOptions?: { onDark?: boolean; headingHex?: string },
): number {
  const meta = getTemplateMeta(doc.template);
  const {
    isCompact,
    isMinimal,
    isDarkSidebar,
    isHeaderBanner,
    isPlum,
    isSlatePhoto,
    isEmeraldStripe,
  } = getTemplateStyleFlags(doc.template, meta);

  const { personal, links, summary, education, experience, projects, skills, certifications, achievements, custom } =
    doc.data;
  const inkHex = colOptions?.onDark ? '#FFFFFF' : '#171D16';
  const inkRgb = hexToRgb(inkHex);
  const mutedRgb = colOptions?.onDark
    ? mixHex('#FFFFFF', meta.accentHex, 0.85)
    : mixHex('#171D16', '#FFFFFF', 0.72);
  const headingHex = colOptions?.onDark ? '#FFFFFF' : colOptions?.headingHex ?? meta.accentHex;
  const headingRgb = hexToRgb(headingHex);
  const ruleRgb = colOptions?.onDark
    ? mixHex('#FFFFFF', meta.accentHex, 0.35)
    : mixHex(headingHex, '#FFFFFF', 0.28);

  const bodySize = isCompact ? 8.8 : 9.4;
  const smallSize = isCompact ? 8.3 : 8.9;
  const lineStep = isCompact ? 11.4 : 12.2;
  const headingSize = isCompact ? 9.4 : 10.2;

  let y = startTopY;

  const drawHeading = (secId: SectionId, continued: boolean) => {
    const label = getSectionDisplayLabel(secId, doc).toUpperCase();
    const display = continued ? `${label} (cont.)` : label;
    if (cmds) {
      pushText(cmds, display, colX, y + headingSize, headingSize, 'F2', headingRgb);
      pushStrokeLine(cmds, colX, y + headingSize + 3, colX + colWidth, y + headingSize + 3, ruleRgb, 0.65);
    }
    y += headingSize + 9;
  };

  if (block.kind === 'header') {
    const linkText = links.map((l) => l.label).filter(Boolean).join('  •  ');
    const contactJoined = [personal.email, personal.phone, personal.location, linkText]
      .filter(Boolean)
      .join('  •  ');

    if (isHeaderBanner) {
      const hasPhoto = meta.supportsPhoto;
      const padX = 12;
      const padY = 10;
      const avatarSize = 44;
      const textX = colX + padX + (hasPhoto ? avatarSize + 10 : 0);
      const textMaxW = colWidth - padX * 2 - (hasPhoto ? avatarSize + 10 : 0);
      const nameLines = wrapLinesPt(personal.fullName || 'Your Name', textMaxW, 16.5, true);
      const headLines = personal.headline ? wrapLinesPt(personal.headline, textMaxW, 9.2, false) : [];
      const contactLines = contactJoined ? wrapLinesPt(contactJoined, textMaxW, 8.2, false) : [];
      const textHeight =
        nameLines.length * 18 + headLines.length * 12 + contactLines.length * 10.5;
      const cardHeight = Math.max(hasPhoto ? avatarSize + padY * 2 : 0, textHeight + padY * 2);

      if (cmds) {
        pushRoundedRect(cmds, colX, y, colWidth, cardHeight, 4, hexToRgb(meta.accentHex));
        if (hasPhoto) {
          drawAvatarPdf(
            cmds,
            colX + padX,
            y + (cardHeight - avatarSize) / 2,
            avatarSize,
            personal.fullName || 'AS',
            'circle',
            '#FFFFFF',
            meta.accentHex,
            true,
            hasAvatarImg,
          );
        }
        let ty = y + padY;
        const white = hexToRgb('#FFFFFF');
        const white90 = mixHex('#FFFFFF', meta.accentHex, 0.9);
        const white80 = mixHex('#FFFFFF', meta.accentHex, 0.8);
        for (const nl of nameLines) {
          pushText(cmds, nl, textX, ty + 14, 16.5, 'F2', white);
          ty += 18;
        }
        for (const hl of headLines) {
          pushText(cmds, hl, textX, ty + 9, 9.2, 'F1', white90);
          ty += 12;
        }
        for (const cl of contactLines) {
          pushText(cmds, cl, textX, ty + 8, 8.2, 'F1', white80);
          ty += 10.5;
        }
      }
      return cardHeight + 10;
    }

    if (isPlum || isSlatePhoto) {
      const avatarSize = 44;
      const padX = isPlum ? 10 : 0;
      const padY = isPlum ? 9 : 2;
      const textX = colX + padX;
      const textMaxW = colWidth - padX * 2 - (meta.supportsPhoto ? avatarSize + 10 : 0);
      const nameLines = wrapLinesPt(personal.fullName || 'Your Name', textMaxW, 16.5, true);
      const headLines = personal.headline ? wrapLinesPt(personal.headline, textMaxW, 9.2, false) : [];
      const contactLines = contactJoined ? wrapLinesPt(contactJoined, textMaxW, 8.2, false) : [];
      const textHeight =
        nameLines.length * 18 + headLines.length * 12 + contactLines.length * 10.5;
      const cardHeight = Math.max(meta.supportsPhoto ? avatarSize + padY * 2 : 0, textHeight + padY * 2);

      if (cmds) {
        if (isPlum && meta.secondaryHex) {
          pushRoundedRect(cmds, colX, y, colWidth, cardHeight, 4, hexToRgb(meta.secondaryHex));
          pushFillRect(cmds, colX, y, 4, cardHeight, hexToRgb(meta.accentHex));
        } else {
          pushStrokeLine(cmds, colX, y + cardHeight + 2, colX + colWidth, y + cardHeight + 2, ruleRgb, 0.75);
        }
        if (meta.supportsPhoto) {
          drawAvatarPdf(
            cmds,
            colX + colWidth - padX - avatarSize,
            y + (cardHeight - avatarSize) / 2,
            avatarSize,
            personal.fullName || 'AS',
            isPlum ? 'rounded' : 'circle',
            meta.accentHex,
            meta.secondaryHex ?? '#FFFFFF',
            false,
            hasAvatarImg,
          );
        }
        let ty = y + padY;
        for (const nl of nameLines) {
          pushText(cmds, nl, textX, ty + 14, 16.5, 'F2', hexToRgb(meta.accentHex));
          ty += 18;
        }
        for (const hl of headLines) {
          pushText(cmds, hl, textX, ty + 9, 9.2, 'F1', mutedRgb);
          ty += 12;
        }
        for (const cl of contactLines) {
          pushText(cmds, cl, textX, ty + 8, 8.2, 'F1', mutedRgb);
          ty += 10.5;
        }
      }
      return cardHeight + 11;
    }

    // Classic, Minimal, Compact, Emerald-Header
    const nameSize = isCompact ? 15.5 : 17;
    if (isEmeraldStripe) {
      if (cmds) pushFillRect(cmds, colX, y, colWidth, 3.5, hexToRgb(meta.accentHex));
      y += 8;
    }

    const nameLines = wrapLinesPt(personal.fullName || 'Your Name', colWidth, nameSize, true);
    const headLines = personal.headline ? wrapLinesPt(personal.headline, colWidth, 9.2, false) : [];
    const contactLines = contactJoined ? wrapLinesPt(contactJoined, colWidth, 8.3, false) : [];

    for (const nl of nameLines) {
      const w = estimateTextWidthPt(nl, nameSize, true);
      const x = isMinimal ? colX : colX + Math.max(0, (colWidth - w) / 2);
      if (cmds) pushText(cmds, nl, x, y + nameSize - 2, nameSize, 'F2', hexToRgb(meta.accentHex));
      y += nameSize + 2;
    }
    for (const hl of headLines) {
      const w = estimateTextWidthPt(hl, 9.2, false);
      const x = isMinimal ? colX : colX + Math.max(0, (colWidth - w) / 2);
      if (cmds) pushText(cmds, hl, x, y + 8.5, 9.2, 'F1', mutedRgb);
      y += 11.5;
    }
    for (const cl of contactLines) {
      const w = estimateTextWidthPt(cl, 8.3, false);
      const x = isMinimal ? colX : colX + Math.max(0, (colWidth - w) / 2);
      if (cmds) pushText(cmds, cl, x, y + 8, 8.3, 'F1', mutedRgb);
      y += 10.5;
    }
    y += 3;
    if (cmds) pushStrokeLine(cmds, colX, y, colX + colWidth, y, ruleRgb, 0.75);
    return y - startTopY + 9;
  }

  if (block.kind === 'sidebar-header') {
    if (meta.supportsPhoto) {
      const size = 44;
      if (cmds) {
        drawAvatarPdf(
          cmds,
          colX + (colWidth - size) / 2,
          y,
          size,
          personal.fullName || 'AS',
          'circle',
          meta.accentHex,
          meta.accentHex,
          isDarkSidebar,
          hasAvatarImg,
        );
      }
      y += size + 8;
    }

    if (cmds) {
      pushText(cmds, 'CONTACT', colX, y + 9.5, 9.5, 'F2', headingRgb);
      pushStrokeLine(cmds, colX, y + 12, colX + colWidth, y + 12, ruleRgb, 0.65);
    }
    y += 18;

    const contactItems = [
      personal.email,
      personal.phone,
      personal.location,
      ...links.map((l) => l.label),
    ].filter(Boolean);

    for (const item of contactItems) {
      const wrapped = wrapLinesPt(item, colWidth, 8.3, false);
      for (const wl of wrapped) {
        if (cmds) pushText(cmds, wl, colX, y + 7.8, 8.3, 'F1', inkRgb);
        y += 10.5;
      }
    }
    return y - startTopY + 8;
  }

  if (block.kind === 'main-header') {
    const nameLines = wrapLinesPt(personal.fullName || 'Your Name', colWidth, 16.5, true);
    const headLines = personal.headline ? wrapLinesPt(personal.headline, colWidth, 9.2, false) : [];
    for (const nl of nameLines) {
      if (cmds) pushText(cmds, nl, colX, y + 14.5, 16.5, 'F2', hexToRgb(meta.accentHex));
      y += 18;
    }
    for (const hl of headLines) {
      if (cmds) pushText(cmds, hl, colX, y + 8.5, 9.2, 'F1', mutedRgb);
      y += 11.5;
    }
    y += 3;
    if (cmds) pushStrokeLine(cmds, colX, y, colX + colWidth, y, ruleRgb, 0.75);
    return y - startTopY + 9;
  }

  if (block.kind === 'section-full') {
    drawHeading(block.secId, false);
    if (block.secId === 'summary') {
      for (const line of wrapLinesPt(summary, colWidth, bodySize, false)) {
        if (cmds) pushText(cmds, line, colX, y + bodySize - 1, bodySize, 'F1', inkRgb);
        y += lineStep;
      }
      return y - startTopY + 7;
    }
    if (block.secId === 'skills') {
      const groups: Array<[string, string]> = [
        ['Languages:', skills.languages],
        ['Frameworks:', skills.frameworks],
        ['Tools:', skills.tools],
      ];
      for (const [label, val] of groups) {
        if (!val.trim()) continue;
        for (const line of wrapLinesPt(`${label} ${val}`, colWidth, smallSize, false)) {
          if (cmds) pushText(cmds, line, colX, y + smallSize - 1, smallSize, 'F1', inkRgb);
          y += lineStep - 0.5;
        }
      }
      return y - startTopY + 7;
    }
    const item = custom.find((c) => `custom:${c.id}` === block.secId);
    if (item) {
      for (const line of wrapLinesPt(item.items, colWidth, bodySize, false)) {
        if (cmds) pushText(cmds, line, colX, y + bodySize - 1, bodySize, 'F1', inkRgb);
        y += lineStep;
      }
    }
    return y - startTopY + 7;
  }

  if (block.kind === 'custom-line') {
    const showHeading = block.isFirstInSection || blockIdxOnPage === 0;
    if (showHeading) {
      drawHeading(block.secId, !block.isFirstInSection && blockIdxOnPage === 0);
    }
    const text = block.isBullet ? block.text.replace(/^[•-]\s*/, '') : block.text;
    const indent = block.isBullet ? 9 : 0;
    const lines = wrapLinesPt(text, colWidth - indent, block.isBullet ? smallSize : bodySize, !block.isBullet);
    lines.forEach((wl, idx) => {
      if (cmds) {
        if (block.isBullet && idx === 0) {
          pushText(cmds, '•', colX + 2, y + smallSize - 1, smallSize, 'F1', inkRgb);
        }
        pushText(
          cmds,
          wl,
          colX + indent,
          y + (block.isBullet ? smallSize : bodySize) - 1,
          block.isBullet ? smallSize : bodySize,
          block.isBullet ? 'F1' : 'F2',
          inkRgb,
        );
      }
      y += lineStep - 0.4;
    });
    return y - startTopY + 3.5;
  }

  const showHeading = block.isFirstInSection || blockIdxOnPage === 0;
  if (showHeading) {
    drawHeading(block.secId, !block.isFirstInSection && blockIdxOnPage === 0);
  }

  switch (block.secId) {
    case 'education': {
      const edu = education[block.itemIndex];
      if (!edu) return 0;
      const periodW = edu.period ? estimateTextWidthPt(edu.period, bodySize, true) : 0;
      const schoolLines = wrapLinesPt(edu.school, colWidth - (periodW ? periodW + 10 : 0), bodySize, true);
      schoolLines.forEach((sl, idx) => {
        if (cmds) {
          pushText(cmds, sl, colX, y + bodySize - 1, bodySize, 'F2', inkRgb);
          if (idx === 0 && edu.period) {
            pushText(cmds, edu.period, colX + colWidth - periodW, y + bodySize - 1, bodySize, 'F2', inkRgb);
          }
        }
        y += lineStep - 0.5;
      });
      const gpaText = edu.gpa ? `GPA: ${edu.gpa}` : '';
      const gpaW = gpaText ? estimateTextWidthPt(gpaText, smallSize, false) : 0;
      const degLines = wrapLinesPt(edu.degree, colWidth - (gpaW ? gpaW + 10 : 0), smallSize, false);
      degLines.forEach((dl, idx) => {
        if (cmds) {
          pushText(cmds, dl, colX, y + smallSize - 1, smallSize, 'F1', mutedRgb);
          if (idx === 0 && gpaText) {
            pushText(cmds, gpaText, colX + colWidth - gpaW, y + smallSize - 1, smallSize, 'F1', mutedRgb);
          }
        }
        y += lineStep - 0.8;
      });
      return y - startTopY + 6;
    }

    case 'experience': {
      const exp = experience[block.itemIndex];
      if (!exp) return 0;
      const headerLeft = `${exp.role}${exp.company ? ` — ${exp.company}` : ''}`;
      const periodW = exp.period ? estimateTextWidthPt(exp.period, bodySize, true) : 0;
      const titleLines = wrapLinesPt(headerLeft, colWidth - (periodW ? periodW + 10 : 0), bodySize, true);
      titleLines.forEach((tl, idx) => {
        if (cmds) {
          pushText(cmds, tl, colX, y + bodySize - 1, bodySize, 'F2', inkRgb);
          if (idx === 0 && exp.period) {
            pushText(cmds, exp.period, colX + colWidth - periodW, y + bodySize - 1, bodySize, 'F2', inkRgb);
          }
        }
        y += lineStep - 0.3;
      });
      const bullets = exp.bullets.split('\n').map((b) => b.trim()).filter(Boolean);
      for (const b of bullets) {
        const bLines = wrapLinesPt(b, colWidth - 11, smallSize, false);
        bLines.forEach((bl, idx) => {
          if (cmds) {
            if (idx === 0) pushText(cmds, '•', colX + 3, y + smallSize - 1, smallSize, 'F1', inkRgb);
            pushText(cmds, bl, colX + 11, y + smallSize - 1, smallSize, 'F1', inkRgb);
          }
          y += lineStep - 0.6;
        });
      }
      return y - startTopY + 6;
    }

    case 'projects': {
      const proj = projects[block.itemIndex];
      if (!proj) return 0;
      const stackW = proj.stack ? estimateTextWidthPt(proj.stack, smallSize, false) : 0;
      const nameLines = wrapLinesPt(proj.name, colWidth - (stackW ? Math.min(stackW + 10, colWidth * 0.48) : 0), bodySize, true);
      nameLines.forEach((nl, idx) => {
        if (cmds) {
          pushText(cmds, nl, colX, y + bodySize - 1, bodySize, 'F2', inkRgb);
          if (idx === 0 && proj.stack && stackW < colWidth * 0.48) {
            pushText(cmds, proj.stack, colX + colWidth - stackW, y + smallSize, smallSize, 'F1', mutedRgb);
          }
        }
        y += lineStep - 0.3;
      });
      if (proj.bullets) {
        const bList = proj.bullets.split('\n').map((b) => b.trim()).filter(Boolean);
        if (bList.length > 1) {
          for (const b of bList) {
            const bLines = wrapLinesPt(b, colWidth - 11, smallSize, false);
            bLines.forEach((bl, idx) => {
              if (cmds) {
                if (idx === 0) pushText(cmds, '•', colX + 3, y + smallSize - 1, smallSize, 'F1', inkRgb);
                pushText(cmds, bl, colX + 11, y + smallSize - 1, smallSize, 'F1', inkRgb);
              }
              y += lineStep - 0.6;
            });
          }
        } else {
          for (const pl of wrapLinesPt(proj.bullets, colWidth, smallSize, false)) {
            if (cmds) pushText(cmds, pl, colX, y + smallSize - 1, smallSize, 'F1', inkRgb);
            y += lineStep - 0.6;
          }
        }
      }
      return y - startTopY + 6;
    }

    case 'certifications': {
      const cert = certifications[block.itemIndex];
      if (!cert) return 0;
      const lineText = `${cert.name}${cert.issuer ? ` — ${cert.issuer}` : ''}${cert.year ? ` (${cert.year})` : ''}`;
      for (const line of wrapLinesPt(lineText, colWidth, smallSize, false)) {
        if (cmds) pushText(cmds, line, colX, y + smallSize - 1, smallSize, 'F1', inkRgb);
        y += lineStep - 0.6;
      }
      return y - startTopY + 4;
    }

    case 'achievements': {
      const ach = achievements[block.itemIndex];
      if (!ach) return 0;
      const lineText = `${ach.title}${ach.detail ? ` — ${ach.detail}` : ''}`;
      for (const line of wrapLinesPt(lineText, colWidth, smallSize, false)) {
        if (cmds) pushText(cmds, line, colX, y + smallSize - 1, smallSize, 'F1', inkRgb);
        y += lineStep - 0.6;
      }
      return y - startTopY + 4;
    }

    default:
      return 0;
  }
}

function serializePdfDocument(pages: PdfPageCanvas[], avatarJpeg: Uint8Array | null): Blob {
  const encoder = new TextEncoder();
  const pageCount = Math.max(1, pages.length);

  // Object numbering:
  // 1 = Catalog, 2 = Pages, 3 = F1 Helvetica, 4 = F2 HelvBold, 5 = F3 HelvOblique,
  // 6 = F4 Times, 7 = F5 TimesBold, 8 = F6 TimesItalic, Optional 9 = Image XObject (Im1)
  const firstPageObjId = avatarJpeg ? 10 : 9;
  const xObjectEntry = avatarJpeg ? ' /XObject << /Im1 9 0 R >>' : '';
  const pageIds: number[] = [];
  for (let i = 0; i < pageCount; i += 1) {
    pageIds.push(firstPageObjId + i * 2);
  }

  const objects: Array<{ id: number; bytes: Uint8Array }> = [
    { id: 1, bytes: encoder.encode('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n') },
    {
      id: 2,
      bytes: encoder.encode(
        `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >> endobj\n`,
      ),
    },
    {
      id: 3,
      bytes: encoder.encode(
        '3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
    {
      id: 4,
      bytes: encoder.encode(
        '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
    {
      id: 5,
      bytes: encoder.encode(
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
    {
      id: 6,
      bytes: encoder.encode(
        '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
    {
      id: 7,
      bytes: encoder.encode(
        '7 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
    {
      id: 8,
      bytes: encoder.encode(
        '8 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
  ];

  if (avatarJpeg) {
    const imgHeader = encoder.encode(
      `9 0 obj << /Type /XObject /Subtype /Image /Width 128 /Height 128 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${avatarJpeg.byteLength} >> stream\n`,
    );
    const imgFooter = encoder.encode('\nendstream endobj\n');
    const combined = new Uint8Array(imgHeader.byteLength + avatarJpeg.byteLength + imgFooter.byteLength);
    combined.set(imgHeader, 0);
    combined.set(avatarJpeg, imgHeader.byteLength);
    combined.set(imgFooter, imgHeader.byteLength + avatarJpeg.byteLength);
    objects.push({ id: 9, bytes: combined });
  }

  pages.forEach((page, idx) => {
    const pageObjId = firstPageObjId + idx * 2;
    const streamObjId = pageObjId + 1;
    const streamText = page.cmds.join('\n');
    objects.push({
      id: pageObjId,
      bytes: encoder.encode(
        `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R /F6 8 0 R >>${xObjectEntry} >> /Contents ${streamObjId} 0 R >> endobj\n`,
      ),
    });
    objects.push({
      id: streamObjId,
      bytes: encoder.encode(
        `${streamObjId} 0 obj << /Length ${streamText.length} >> stream\n${streamText}\nendstream endobj\n`,
      ),
    });
  });

  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  let byteOffset = chunks[0].byteLength;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets[obj.id] = byteOffset;
    chunks.push(obj.bytes);
    byteOffset += obj.bytes.byteLength;
  }

  const totalObjs = objects.length;
  const xrefLines = [`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= totalObjs; id += 1) {
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(`trailer << /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${byteOffset}\n%%EOF`);
  chunks.push(encoder.encode(xrefLines.join('')));

  const totalLength = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const finalBytes = new Uint8Array(totalLength);
  let cursor = 0;
  for (const chunk of chunks) {
    finalBytes.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  return new Blob([finalBytes], { type: 'application/pdf' });
}

/**
 * Generates a multi-page vector A4 PDF matching all 10 Froggie templates, margins, colors, and avatars.
 */
export async function buildTemplateMatchedPdf(doc: ResumeDocument): Promise<Blob> {
  if (resolveResumeDocumentKind(doc) === 'cover-letter') {
    const resolved = resolveProjectSource(doc.files ?? [], doc.entryFile || COVER_LETTER_ENTRY_FILE);
    return buildLatexFaithfulPdf(resolved);
  }
  const meta = getTemplateMeta(doc.template);
  const metrics = getA4PageMetrics(doc.template);
  const { isDarkSidebar, isPlum, isHeaderBanner } = getTemplateStyleFlags(doc.template, meta);

  let avatarJpeg: Uint8Array | null = null;
  if (meta.supportsPhoto && doc.data.personal.photoUrl) {
    const avatarBg =
      isHeaderBanner || isDarkSidebar
        ? meta.accentHex
        : meta.secondaryHex ?? '#FFFFFF';
    avatarJpeg = await prepareAvatarJpegBytes(doc.data.personal.photoUrl, avatarBg, isPlum);
  }
  const hasAvatarImg = Boolean(avatarJpeg);

  const { isTwoCol, singleBlocks, leftBlocks, rightBlocks } = buildDocumentBlocks(doc);
  const heights: Record<string, number> = {};

  if (!isTwoCol) {
    for (const block of singleBlocks) {
      heights[block.key] = layoutOrDrawBlock(
        doc,
        block,
        1,
        metrics.margin,
        metrics.margin,
        metrics.innerWidth,
        null,
        hasAvatarImg,
      );
    }
    const singlePages = paginateBlocksByHeights(singleBlocks, heights, metrics.innerHeight);
    const pdfPages: PdfPageCanvas[] = singlePages.map((pageBlocks) => {
      const cmds: string[] = [];
      let y = metrics.margin;
      pageBlocks.forEach((block, idx) => {
        y += layoutOrDrawBlock(
          doc,
          block,
          idx,
          metrics.margin,
          y,
          metrics.innerWidth,
          cmds,
          hasAvatarImg,
        );
      });
      return { cmds };
    });
    return serializePdfDocument(pdfPages, avatarJpeg);
  }

  for (const block of leftBlocks) {
    heights[block.key] = layoutOrDrawBlock(
      doc,
      block,
      1,
      metrics.margin + 10,
      metrics.margin + 10,
      metrics.leftContentWidth,
      null,
      hasAvatarImg,
      { onDark: isDarkSidebar, headingHex: meta.accentHex },
    );
  }
  for (const block of rightBlocks) {
    heights[block.key] = layoutOrDrawBlock(
      doc,
      block,
      1,
      metrics.margin + metrics.leftColWidth + metrics.colGap,
      metrics.margin,
      metrics.rightColWidth,
      null,
      hasAvatarImg,
    );
  }

  const leftPages = paginateBlocksByHeights(leftBlocks, heights, metrics.innerHeight - 20);
  const rightPages = paginateBlocksByHeights(rightBlocks, heights, metrics.innerHeight);
  const totalPages = Math.max(1, leftPages.length, rightPages.length);
  const pdfPages: PdfPageCanvas[] = [];

  for (let p = 0; p < totalPages; p += 1) {
    const cmds: string[] = [];
    const lBlocks = leftPages[p] ?? [];
    const rBlocks = rightPages[p] ?? [];

    if (lBlocks.length > 0) {
      const panelRgb = hexToRgb(isDarkSidebar ? meta.accentHex : meta.secondaryHex ?? '#EEF2FF');
      pushRoundedRect(
        cmds,
        metrics.margin,
        metrics.margin,
        metrics.leftColWidth,
        metrics.innerHeight,
        4,
        panelRgb,
      );
      let ly = metrics.margin + 10;
      lBlocks.forEach((b, idx) => {
        ly += layoutOrDrawBlock(
          doc,
          b,
          idx,
          metrics.margin + 10,
          ly,
          metrics.leftContentWidth,
          cmds,
          hasAvatarImg,
          { onDark: isDarkSidebar, headingHex: meta.accentHex },
        );
      });

      let ry = metrics.margin;
      const rx = metrics.margin + metrics.leftColWidth + metrics.colGap;
      rBlocks.forEach((b, idx) => {
        ry += layoutOrDrawBlock(doc, b, idx, rx, ry, metrics.rightColWidth, cmds, hasAvatarImg);
      });
    } else {
      let ry = metrics.margin;
      rBlocks.forEach((b, idx) => {
        ry += layoutOrDrawBlock(
          doc,
          b,
          idx,
          metrics.margin,
          ry,
          metrics.innerWidth,
          cmds,
          hasAvatarImg,
        );
      });
    }
    pdfPages.push({ cmds });
  }

  return serializePdfDocument(pdfPages, avatarJpeg);
}

interface PdfFaithfulBlock {
  key: string;
  kind: 'header' | 'item';
  heading?: string;
  isFirstInSection?: boolean;
  item?: LatexSectionBlockItem;
}

function getFontPair(
  style: LatexStyleConfig,
): { reg: 'F1' | 'F4'; bold: 'F2' | 'F5'; italic: 'F3' | 'F6' } {
  return style.fontFamily === 'sans'
    ? { reg: 'F1', bold: 'F2', italic: 'F3' }
    : { reg: 'F4', bold: 'F5', italic: 'F6' };
}

function layoutOrDrawFaithfulHeader(
  headerLines: LatexHeaderLine[],
  style: LatexStyleConfig,
  colX: number,
  startY: number,
  colWidth: number,
  cmds: string[] | null,
): number {
  const fonts = getFontPair(style);
  const accentRgb = hexToRgb(style.accentHex);
  const inkRgb = hexToRgb('#1F2937');
  let y = startY;

  for (const hl of headerLines) {
    const font = hl.bold ? fonts.bold : hl.italic ? fonts.italic : fonts.reg;
    const rgb = hl.isName ? accentRgb : inkRgb;
    const step = hl.sizePt * 1.28;

    if (hl.leftText !== undefined || hl.rightText !== undefined) {
      const rightW = hl.rightText ? estimateTextWidthPt(hl.rightText, hl.sizePt, hl.bold) : 0;
      const leftLines = wrapLinesPt(
        hl.leftText ?? '',
        colWidth - (rightW ? rightW + 10 : 0),
        hl.sizePt,
        hl.bold,
      );
      leftLines.forEach((ll, idx) => {
        if (cmds) {
          pushText(cmds, ll, colX, y + hl.sizePt - 2, hl.sizePt, font, rgb);
          if (idx === 0 && hl.rightText) {
            pushText(cmds, hl.rightText, colX + colWidth - rightW, y + hl.sizePt - 2, hl.sizePt, font, rgb);
          }
        }
        y += step;
      });
      continue;
    }

    for (const wrapped of wrapLinesPt(hl.text, colWidth, hl.sizePt, hl.bold)) {
      const w = estimateTextWidthPt(wrapped, hl.sizePt, hl.bold);
      const x =
        hl.align === 'center'
          ? colX + Math.max(0, (colWidth - w) / 2)
          : hl.align === 'right'
            ? colX + Math.max(0, colWidth - w)
            : colX;
      if (cmds) pushText(cmds, wrapped, x, y + hl.sizePt - 2, hl.sizePt, font, rgb);
      y += step;
    }
  }

  return y - startY + 8;
}

function layoutOrDrawFaithfulBlock(
  block: PdfFaithfulBlock,
  idxOnPage: number,
  headerLines: LatexHeaderLine[],
  style: LatexStyleConfig,
  colX: number,
  startY: number,
  colWidth: number,
  cmds: string[] | null,
): number {
  if (block.kind === 'header') {
    return layoutOrDrawFaithfulHeader(headerLines, style, colX, startY, colWidth, cmds);
  }

  const fonts = getFontPair(style);
  const accentRgb = hexToRgb(style.accentHex);
  const inkRgb = hexToRgb('#111827');
  const mutedRgb = hexToRgb('#374151');
  const bodySize = Math.max(8.5, Math.min(11, style.baseFontPt - 0.3));
  const smallSize = Math.max(8, bodySize - 0.6);
  const lineStep = bodySize * 1.32;
  let y = startY;

  if (block.heading && (block.isFirstInSection || idxOnPage === 0)) {
    const baseLabel = style.sectionUppercase || style.sectionSmallCaps
      ? block.heading.toUpperCase()
      : block.heading;
    const display =
      !block.isFirstInSection && idxOnPage === 0 ? `${baseLabel} (cont.)` : baseLabel;
    const hSize = bodySize + 1.1;
    const hw = estimateTextWidthPt(display, hSize, true);
    const hx = style.sectionCentered ? colX + Math.max(0, (colWidth - hw) / 2) : colX;
    if (cmds) {
      pushText(cmds, display, hx, y + hSize, hSize, fonts.bold, accentRgb);
      if (style.sectionRule) {
        pushStrokeLine(cmds, colX, y + hSize + 3, colX + colWidth, y + hSize + 3, accentRgb, 0.7);
      }
    }
    y += hSize + (style.sectionRule ? 9 : 6);
  }

  const item = block.item;
  if (!item) return y - startY;

  const drawList = (bullets: string[], numbered: boolean) => {
    bullets.forEach((b, bi) => {
      const marker = numbered ? `${bi + 1}.` : '•';
      const indent = numbered ? 13 : 11;
      const lines = wrapLinesPt(b, colWidth - indent, smallSize, false);
      lines.forEach((bl, lIdx) => {
        if (cmds) {
          if (lIdx === 0) pushText(cmds, marker, colX + 2, y + smallSize - 1, smallSize, fonts.reg, inkRgb);
          pushText(cmds, bl, colX + indent, y + smallSize - 1, smallSize, fonts.reg, inkRgb);
        }
        y += smallSize * 1.32;
      });
    });
  };

  switch (item.kind) {
    case 'rule':
      if (cmds) pushStrokeLine(cmds, colX, y + 3, colX + colWidth, y + 3, accentRgb, 0.7);
      return y - startY + 8;

    case 'subheading4': {
      const trW = item.topRight ? estimateTextWidthPt(item.topRight, bodySize, true) : 0;
      wrapLinesPt(item.topLeft, colWidth - (trW ? trW + 10 : 0), bodySize, true).forEach((tl, i) => {
        if (cmds) {
          pushText(cmds, tl, colX, y + bodySize - 1, bodySize, fonts.bold, inkRgb);
          if (i === 0 && item.topRight) {
            pushText(cmds, item.topRight, colX + colWidth - trW, y + bodySize - 1, bodySize, fonts.bold, inkRgb);
          }
        }
        y += lineStep;
      });
      if (item.bottomLeft || item.bottomRight) {
        const brW = item.bottomRight ? estimateTextWidthPt(item.bottomRight, smallSize, false) : 0;
        wrapLinesPt(item.bottomLeft, colWidth - (brW ? brW + 10 : 0), smallSize, false).forEach((bl, i) => {
          if (cmds) {
            pushText(cmds, bl, colX, y + smallSize - 1, smallSize, fonts.italic, mutedRgb);
            if (i === 0 && item.bottomRight) {
              pushText(cmds, item.bottomRight, colX + colWidth - brW, y + smallSize - 1, smallSize, fonts.italic, mutedRgb);
            }
          }
          y += smallSize * 1.32;
        });
      }
      drawList(item.bullets, item.numbered);
      return y - startY + 5;
    }

    case 'heading2col': {
      const rw = item.rightText ? estimateTextWidthPt(item.rightText, bodySize, false) : 0;
      wrapLinesPt(item.leftText, colWidth - (rw ? rw + 10 : 0), bodySize, true).forEach((ll, i) => {
        if (cmds) {
          pushText(cmds, ll, colX, y + bodySize - 1, bodySize, fonts.bold, inkRgb);
          if (i === 0 && item.rightText) {
            pushText(cmds, item.rightText, colX + colWidth - rw, y + bodySize - 1, bodySize, fonts.reg, inkRgb);
          }
        }
        y += lineStep;
      });
      if (item.subtitleLeft || item.subtitleRight) {
        const srw = item.subtitleRight ? estimateTextWidthPt(item.subtitleRight, smallSize, false) : 0;
        wrapLinesPt(item.subtitleLeft ?? '', colWidth - (srw ? srw + 10 : 0), smallSize, false).forEach((sl, i) => {
          if (cmds) {
            pushText(cmds, sl, colX, y + smallSize - 1, smallSize, fonts.reg, mutedRgb);
            if (i === 0 && item.subtitleRight) {
              pushText(cmds, item.subtitleRight, colX + colWidth - srw, y + smallSize - 1, smallSize, fonts.reg, mutedRgb);
            }
          }
          y += smallSize * 1.32;
        });
      }
      drawList(item.bullets, item.numbered);
      return y - startY + 5;
    }

    case 'bullets':
      drawList(item.bullets, item.numbered);
      return y - startY + 4;

    case 'key-value':
      wrapLinesPt(`${item.label} ${item.value}`, colWidth, smallSize, false).forEach((kl) => {
        if (cmds) pushText(cmds, kl, colX, y + smallSize - 1, smallSize, fonts.reg, inkRgb);
        y += smallSize * 1.34;
      });
      return y - startY + 2;

    case 'paragraph': {
      const f = item.bold ? fonts.bold : item.italic ? fonts.italic : fonts.reg;
      wrapLinesPt(item.text, colWidth, bodySize, Boolean(item.bold)).forEach((pl) => {
        if (cmds) pushText(cmds, pl, colX, y + bodySize - 1, bodySize, f, inkRgb);
        y += lineStep;
      });
      return y - startY + 4;
    }
  }
}

function buildFaithfulBlockList(
  sections: LatexStructuredSection[],
  includeHeader: boolean,
  prefix: string,
): PdfFaithfulBlock[] {
  const blocks: PdfFaithfulBlock[] = includeHeader ? [{ key: `${prefix}:h`, kind: 'header' }] : [];
  for (const sec of sections) {
    if (sec.items.length === 0) {
      blocks.push({
        key: `${prefix}:${sec.id}:0`,
        kind: 'item',
        heading: sec.heading,
        isFirstInSection: true,
        item: { kind: 'paragraph', text: '' },
      });
      continue;
    }
    sec.items.forEach((item, idx) => {
      blocks.push({
        key: `${prefix}:${sec.id}:${idx}`,
        kind: 'item',
        heading: sec.heading,
        isFirstInSection: idx === 0,
        item,
      });
    });
  }
  return blocks;
}

/**
 * Generates an A4 multi-page vector PDF strictly faithful to written LaTeX geometry, serif/sans font, color, headers, and columns.
 */
export async function buildLatexFaithfulPdf(latexSource: string): Promise<Blob> {
  const structured = parseLatexToStructuredDoc(latexSource);
  const { style } = structured;
  const innerWidth = A4_WIDTH_PT - style.marginLeft - style.marginRight;
  const innerHeight = A4_HEIGHT_PT - style.marginTop - style.marginBottom;
  const colGap = 16;
  const leftWidth = Math.round((innerWidth - colGap) * structured.leftColumnWidthRatio);
  const rightWidth = innerWidth - colGap - leftWidth;

  if (!structured.isTwoColumn) {
    const blocks = buildFaithfulBlockList(structured.singleSections, true, 's');
    const heights: Record<string, number> = {};
    for (const b of blocks) {
      heights[b.key] = layoutOrDrawFaithfulBlock(
        b,
        1,
        structured.headerLines,
        style,
        style.marginLeft,
        style.marginTop,
        innerWidth,
        null,
      );
    }
    const pages = paginateBlocksByHeights(blocks, heights, innerHeight, 20);
    const pdfPages: PdfPageCanvas[] = pages.map((pageBlocks) => {
      const cmds: string[] = [];
      let y = style.marginTop;
      pageBlocks.forEach((b, idx) => {
        y += layoutOrDrawFaithfulBlock(
          b,
          idx,
          structured.headerLines,
          style,
          style.marginLeft,
          y,
          innerWidth,
          cmds,
        );
      });
      return { cmds };
    });
    return serializePdfDocument(pdfPages, null);
  }

  const hasTopBannerHeader = structured.leftSections.length > 0 && structured.headerLines.length > 0;
  const topHeaderH = hasTopBannerHeader
    ? layoutOrDrawFaithfulHeader(
        structured.headerLines,
        style,
        style.marginLeft,
        style.marginTop,
        innerWidth,
        null,
      )
    : 0;
  const firstPageLimit = Math.max(120, innerHeight - topHeaderH);

  const lBlocks = buildFaithfulBlockList(structured.leftSections, false, 'l');
  const rBlocks = buildFaithfulBlockList(
    structured.rightSections,
    !hasTopBannerHeader && structured.headerLines.length > 0,
    'r',
  );
  const heights: Record<string, number> = {};

  for (const b of lBlocks) {
    heights[b.key] = layoutOrDrawFaithfulBlock(
      b,
      1,
      structured.headerLines,
      style,
      style.marginLeft,
      style.marginTop,
      leftWidth,
      null,
    );
  }
  for (const b of rBlocks) {
    heights[b.key] = layoutOrDrawFaithfulBlock(
      b,
      1,
      structured.headerLines,
      style,
      style.marginLeft + leftWidth + colGap,
      style.marginTop,
      rightWidth,
      null,
    );
  }

  const leftPages = paginateBlocksByHeights(lBlocks, heights, innerHeight, 20, firstPageLimit);
  const rightPages = paginateBlocksByHeights(rBlocks, heights, innerHeight, 20, firstPageLimit);
  const totalPages = Math.max(1, leftPages.length, rightPages.length);
  const pdfPages: PdfPageCanvas[] = [];

  for (let p = 0; p < totalPages; p += 1) {
    const cmds: string[] = [];
    let startY = style.marginTop;
    if (p === 0 && hasTopBannerHeader) {
      startY += layoutOrDrawFaithfulHeader(
        structured.headerLines,
        style,
        style.marginLeft,
        startY,
        innerWidth,
        cmds,
      );
    }

    let ly = startY;
    (leftPages[p] ?? []).forEach((b, idx) => {
      ly += layoutOrDrawFaithfulBlock(
        b,
        idx,
        structured.headerLines,
        style,
        style.marginLeft,
        ly,
        leftWidth,
        cmds,
      );
    });

    let ry = startY;
    (rightPages[p] ?? []).forEach((b, idx) => {
      ry += layoutOrDrawFaithfulBlock(
        b,
        idx,
        structured.headerLines,
        style,
        style.marginLeft + leftWidth + colGap,
        ry,
        rightWidth,
        cmds,
      );
    });

    pdfPages.push({ cmds });
  }

  return serializePdfDocument(pdfPages, null);
}
