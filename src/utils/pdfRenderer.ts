import {
  getTemplateMeta,
  getTemplateStyleFlags,
  resolveResumeDocumentKind,
} from '../constants/templates';
import type {
  ProjectFile,
  ResumeDocument,
  SectionId,
  TemplateId,
  TemplateMeta,
} from '../types/resume';
import {
  buildProjectImageMap,
  COVER_LETTER_ENTRY_FILE,
  normalizeProjectPath,
  resolveAvatarPhotoUrl,
  resolveProjectSource,
} from './latexProject';
import { type LatexInlineIcon, type LatexInlineRun } from './latexRichText';
import {
  adaptStructuredDocForTemplate,
  parseLatexToStructuredDoc,
  type AdaptedTemplateLayout,
  type LatexHeaderImage,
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
    } else if (code === 0x2122) {
      out += '\\231'; // trademark ™
    } else if (code === 0x20ac) {
      out += '\\200'; // euro €
    } else if (code === 0x00b7) {
      out += '\\267'; // middle dot ·
    } else if (code === 0x2192) {
      out += '->';
    } else if (code === 0x2190) {
      out += '<-';
    } else if (code === 0x2194) {
      out += '<->';
    } else if (code === 0x21d2) {
      out += '=>';
    } else if (code === 0x2264) {
      out += '<=';
    } else if (code === 0x2265) {
      out += '>=';
    } else if (code === 0x2260) {
      out += '!=';
    } else if (code === 0x2248) {
      out += '~=';
    } else if (code === 0x2605) {
      out += '*';
    } else if (code === 0x25e6) {
      out += 'o';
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

interface PdfLinkAnnotation {
  x1: number;
  topY1: number;
  x2: number;
  topY2: number;
  url: string;
}

interface PdfEmbeddedImage {
  resName: string;
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

interface PdfPageCanvas {
  cmds: string[];
  links?: PdfLinkAnnotation[];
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
  fontRef: PdfFontRef,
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

function toPdfUriLiteral(url: string): string {
  return url
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '');
}

function serializePdfDocument(
  pages: PdfPageCanvas[],
  images: Uint8Array | PdfEmbeddedImage[] | null,
): Blob {
  const encoder = new TextEncoder();
  const pageCount = Math.max(1, pages.length);

  const imageList: PdfEmbeddedImage[] =
    images instanceof Uint8Array
      ? [{ resName: 'Im1', jpegBytes: images, width: 128, height: 128 }]
      : Array.isArray(images)
        ? images
        : [];

  // Fixed core object IDs:
  // 1 = Catalog, 2 = Pages, 3 = F1 Helvetica, 4 = F2 HelvBold, 5 = F3 HelvOblique,
  // 6 = F4 Times, 7 = F5 TimesBold, 8 = F6 TimesItalic, 9 = F7 Courier
  let nextId = 10;
  const imageAssignments = imageList.map((img) => ({
    ...img,
    objId: nextId++,
  }));

  const xObjectEntry =
    imageAssignments.length > 0
      ? ` /XObject << ${imageAssignments.map((im) => `/${im.resName} ${im.objId} 0 R`).join(' ')} >>`
      : '';

  const pageAssignments = pages.map((page) => {
    const pageObjId = nextId++;
    const streamObjId = nextId++;
    const linkItems = (page.links ?? []).filter((l) => l.url && l.x2 > l.x1);
    const annotIds = linkItems.map(() => nextId++);
    return { page, pageObjId, streamObjId, linkItems, annotIds };
  });

  const pageIds = pageAssignments.map((p) => p.pageObjId);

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
    {
      id: 9,
      bytes: encoder.encode(
        '9 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >> endobj\n',
      ),
    },
  ];

  for (const img of imageAssignments) {
    const imgHeader = encoder.encode(
      `${img.objId} 0 obj << /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpegBytes.byteLength} >> stream\n`,
    );
    const imgFooter = encoder.encode('\nendstream endobj\n');
    const combined = new Uint8Array(
      imgHeader.byteLength + img.jpegBytes.byteLength + imgFooter.byteLength,
    );
    combined.set(imgHeader, 0);
    combined.set(img.jpegBytes, imgHeader.byteLength);
    combined.set(imgFooter, imgHeader.byteLength + img.jpegBytes.byteLength);
    objects.push({ id: img.objId, bytes: combined });
  }

  for (const item of pageAssignments) {
    const streamBytes = encoder.encode(item.page.cmds.join('\n'));
    const annotsEntry =
      item.annotIds.length > 0
        ? ` /Annots [${item.annotIds.map((id) => `${id} 0 R`).join(' ')}]`
        : '';

    objects.push({
      id: item.pageObjId,
      bytes: encoder.encode(
        `${item.pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R /F6 8 0 R /F7 9 0 R >>${xObjectEntry} >>${annotsEntry} /Contents ${item.streamObjId} 0 R >> endobj\n`,
      ),
    });

    const streamHeader = encoder.encode(
      `${item.streamObjId} 0 obj << /Length ${streamBytes.byteLength} >> stream\n`,
    );
    const streamFooter = encoder.encode('\nendstream endobj\n');
    const streamObjBytes = new Uint8Array(
      streamHeader.byteLength + streamBytes.byteLength + streamFooter.byteLength,
    );
    streamObjBytes.set(streamHeader, 0);
    streamObjBytes.set(streamBytes, streamHeader.byteLength);
    streamObjBytes.set(streamFooter, streamHeader.byteLength + streamBytes.byteLength);
    objects.push({ id: item.streamObjId, bytes: streamObjBytes });

    item.linkItems.forEach((link, li) => {
      const annotId = item.annotIds[li];
      const y1 = py(link.topY2);
      const y2 = py(link.topY1);
      objects.push({
        id: annotId,
        bytes: encoder.encode(
          `${annotId} 0 obj << /Type /Annot /Subtype /Link /Rect [${link.x1.toFixed(2)} ${y1.toFixed(2)} ${link.x2.toFixed(2)} ${y2.toFixed(2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${toPdfUriLiteral(link.url)}) >> >> endobj\n`,
        ),
      });
    });
  }

  objects.sort((a, b) => a.id - b.id);
  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  let byteOffset = chunks[0].byteLength;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets[obj.id] = byteOffset;
    chunks.push(obj.bytes);
    byteOffset += obj.bytes.byteLength;
  }

  const totalObjs = nextId - 1;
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
  const meta = getTemplateMeta(doc.template);
  const resolved = resolveProjectSource(
    doc.files ?? [],
    doc.entryFile ||
      (resolveResumeDocumentKind(doc) === 'cover-letter' ? COVER_LETTER_ENTRY_FILE : 'resume.tex'),
  );
  const hasCustomStruct =
    resolveResumeDocumentKind(doc) === 'cover-letter' ||
    (doc.files ?? []).some((f) => /\.(cls|sty|def|lco)$/i.test(f.path)) ||
    /\\begin\{(?:tabular\*?|tabularx|longtable|paracol|multicols|tcolorbox)\}|\\includegraphics|\\(?:cvitem|cvline|cvdoubleitem|cventry|datedsubsection|datedline|makecvtitle|makecvheader|newpage|pagebreak|clearpage)\b/.test(
      resolved,
    ) ||
    (doc.data.experience.length === 0 &&
      doc.data.education.length === 0 &&
      doc.data.projects.length === 0 &&
      doc.data.custom.length === 0 &&
      Boolean(resolved.trim()));

  const effectivePhotoUrl = resolveAvatarPhotoUrl(doc.files ?? [], doc.data.personal.photoUrl);

  if (hasCustomStruct) {
    return buildLatexFaithfulPdf(resolved, doc.files, effectivePhotoUrl, {
      template: doc.template,
      meta,
    });
  }
  const metrics = getA4PageMetrics(doc.template);
  const { isDarkSidebar, isPlum, isHeaderBanner } = getTemplateStyleFlags(doc.template, meta);

  let avatarJpeg: Uint8Array | null = null;
  if (meta.supportsPhoto && effectivePhotoUrl) {
    const avatarBg =
      isHeaderBanner || isDarkSidebar
        ? meta.accentHex
        : meta.secondaryHex ?? '#FFFFFF';
    avatarJpeg = await prepareAvatarJpegBytes(effectivePhotoUrl, avatarBg, isPlum);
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
  kind: 'header' | 'sidebar-header' | 'main-header' | 'item';
  heading?: string;
  isFirstInSection?: boolean;
  listStartNum?: number;
  splitRole?: 'first' | 'middle' | 'last';
  item?: LatexSectionBlockItem;
}

type PdfFontRef = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7';

interface PdfImageDrawContext {
  assetsByPath: Record<string, PdfEmbeddedImage>;
  fallbackPhoto?: PdfEmbeddedImage | null;
}

const PDF_ICON_LABEL: Record<LatexInlineIcon, string> = {
  phone: '[Tel]',
  email: '[Mail]',
  linkedin: '[in]',
  github: '[GH]',
  globe: '[Web]',
  location: '[Loc]',
  calendar: '[Date]',
  link: '[Link]',
};

async function prepareImageAssetForPdf(
  dataUrl: string,
  resName: string,
): Promise<PdfEmbeddedImage | null> {
  if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.max(16, Math.min(640, img.naturalWidth || 128));
        const h = Math.max(16, Math.min(640, img.naturalHeight || 128));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
        const b64 = jpegUrl.split(',')[1];
        if (!b64) {
          resolve(null);
          return;
        }
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) {
          bytes[i] = bin.charCodeAt(i);
        }
        resolve({ resName, jpegBytes: bytes, width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function getFontPair(
  style: LatexStyleConfig,
): { reg: PdfFontRef; bold: PdfFontRef; italic: PdfFontRef } {
  return style.fontFamily === 'sans'
    ? { reg: 'F1', bold: 'F2', italic: 'F3' }
    : { reg: 'F4', bold: 'F5', italic: 'F6' };
}

interface RichWordToken {
  text: string;
  font: PdfFontRef;
  isBold: boolean;
  fontSize: number;
  rgb: [number, number, number];
  underline: boolean;
  href?: string;
}

function pickRunFont(
  run: LatexInlineRun,
  fonts: { reg: PdfFontRef; bold: PdfFontRef; italic: PdfFontRef },
  baseBold: boolean,
  baseItalic: boolean,
): { font: PdfFontRef; isBold: boolean } {
  if (run.mono) return { font: 'F7', isBold: Boolean(run.bold || baseBold) };
  if (run.bold || baseBold) return { font: fonts.bold, isBold: true };
  if (run.italic || baseItalic) return { font: fonts.italic, isBold: false };
  return { font: fonts.reg, isBold: false };
}

function normalizeRunsForPdf(
  runs: LatexInlineRun[] | undefined,
  fallbackText: string,
  baseColorHex: string,
  style: LatexStyleConfig,
  baseSize: number,
  baseBold: boolean,
  baseItalic: boolean,
  onDark = false,
): RichWordToken[][] {
  const effectiveRuns: LatexInlineRun[] =
    runs && runs.length > 0
      ? runs
      : fallbackText
        ? [{ text: fallbackText, bold: baseBold, italic: baseItalic }]
        : [];
  const fonts = getFontPair(style);
  const words: RichWordToken[] = [];

  for (let i = 0; i < effectiveRuns.length; i += 1) {
    const run = effectiveRuns[i];
    if (run.icon) {
      // Only emit fallback ASCII tag when an icon is standalone/link-only
      const nextHasText = Boolean(effectiveRuns[i + 1]?.text.trim());
      if (nextHasText) continue;
      const lbl = PDF_ICON_LABEL[run.icon];
      const rgb = hexToRgb(onDark ? '#FFFFFF' : run.color ?? (run.href ? style.linkHex : baseColorHex));
      const { font, isBold } = pickRunFont(run, fonts, baseBold, baseItalic);
      words.push({
        text: lbl,
        font,
        isBold,
        fontSize: baseSize,
        rgb,
        underline: Boolean(run.underline || run.href),
        href: run.href,
      });
      continue;
    }

    const sz =
      run.scale === 'sm'
        ? baseSize * 0.88
        : run.scale === 'lg'
          ? baseSize * 1.15
          : run.scale === 'xl'
            ? baseSize * 1.38
            : baseSize;
    const rgb = hexToRgb(onDark ? '#FFFFFF' : run.color ?? (run.href ? style.linkHex : baseColorHex));
    const { font, isBold } = pickRunFont(run, fonts, baseBold, baseItalic);
    const pieces = run.text.split(/(\s+)/);
    for (const p of pieces) {
      if (!p) continue;
      words.push({
        text: p,
        font,
        isBold,
        fontSize: sz,
        rgb,
        underline: Boolean(run.underline || run.href),
        href: run.href,
      });
    }
  }

  return [words];
}

function wrapRichRunsLines(
  runs: LatexInlineRun[] | undefined,
  fallbackText: string,
  maxWidthPt: number,
  style: LatexStyleConfig,
  baseSize: number,
  opts: { bold?: boolean; italic?: boolean; colorHex?: string; onDark?: boolean } = {},
): RichWordToken[][] {
  const safeMax = Math.max(36, maxWidthPt);
  const rawTokens = normalizeRunsForPdf(
    runs,
    fallbackText,
    opts.colorHex ?? '#111827',
    style,
    baseSize,
    Boolean(opts.bold),
    Boolean(opts.italic),
    Boolean(opts.onDark),
  )[0];

  const lines: RichWordToken[][] = [];
  let currentLine: RichWordToken[] = [];
  let currentW = 0;

  for (const tok of rawTokens) {
    if (tok.text.includes('\n')) {
      if (currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = [];
        currentW = 0;
      }
      continue;
    }
    const isSpace = /^\s+$/.test(tok.text);
    if (isSpace && currentLine.length === 0) continue;

    const tokW = estimateTextWidthPt(tok.text, tok.fontSize, tok.isBold);
    if (!isSpace && currentLine.length > 0 && currentW + tokW > safeMax) {
      while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
        currentLine.pop();
      }
      lines.push(currentLine);
      currentLine = [tok];
      currentW = tokW;
    } else {
      currentLine.push(tok);
      currentW += tokW;
    }
  }

  while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
    currentLine.pop();
  }
  if (currentLine.length > 0) lines.push(currentLine);
  return lines;
}

function measureRichLineWidth(tokens: RichWordToken[]): number {
  return tokens.reduce(
    (sum, tok) => sum + estimateTextWidthPt(tok.text, tok.fontSize, tok.isBold),
    0,
  );
}

function layoutOrDrawRichRuns(
  runs: LatexInlineRun[] | undefined,
  fallbackText: string,
  style: LatexStyleConfig,
  colX: number,
  startY: number,
  maxWidth: number,
  baseSize: number,
  opts: {
    bold?: boolean;
    italic?: boolean;
    colorHex?: string;
    onDark?: boolean;
    align?: 'left' | 'center' | 'right';
    lineStepMultiplier?: number;
  },
  canvas: PdfPageCanvas | null,
): number {
  const lines = wrapRichRunsLines(runs, fallbackText, maxWidth, style, baseSize, opts);
  const step = baseSize * (opts.lineStepMultiplier ?? 1.32);
  let y = startY;

  for (const tokens of lines) {
    const lineW = measureRichLineWidth(tokens);
    let cx =
      opts.align === 'center'
        ? colX + Math.max(0, (maxWidth - lineW) / 2)
        : opts.align === 'right'
          ? colX + Math.max(0, maxWidth - lineW)
          : colX;

    if (canvas) {
      const baselineY = y + baseSize - 1;
      let activeHref: string | undefined;
      let hrefStartX = cx;

      const flushHrefAnnot = (endX: number) => {
        if (activeHref && endX > hrefStartX) {
          canvas.links = canvas.links ?? [];
          canvas.links.push({
            x1: hrefStartX,
            topY1: baselineY - baseSize * 0.88,
            x2: endX,
            topY2: baselineY + baseSize * 0.28,
            url: activeHref,
          });
        }
        activeHref = undefined;
      };

      // Coalesce adjacent tokens on the line with identical styling for clean PDF text extraction & smaller streams
      const coalesced: RichWordToken[] = [];
      for (const tok of tokens) {
        const prev = coalesced[coalesced.length - 1];
        if (
          prev &&
          prev.font === tok.font &&
          prev.fontSize === tok.fontSize &&
          prev.isBold === tok.isBold &&
          prev.underline === tok.underline &&
          prev.href === tok.href &&
          prev.rgb[0] === tok.rgb[0] &&
          prev.rgb[1] === tok.rgb[1] &&
          prev.rgb[2] === tok.rgb[2]
        ) {
          prev.text += tok.text;
        } else {
          coalesced.push({ ...tok });
        }
      }

      for (const tok of coalesced) {
        const tw = estimateTextWidthPt(tok.text, tok.fontSize, tok.isBold);
        if (tok.href !== activeHref) {
          flushHrefAnnot(cx);
          if (tok.href) {
            activeHref = tok.href;
            hrefStartX = cx;
          }
        }
        if (tok.text.trim()) {
          pushText(
            canvas.cmds,
            tok.text,
            cx,
            baselineY,
            tok.fontSize,
            tok.font,
            tok.rgb,
          );
          if (tok.underline) {
            pushStrokeLine(
              canvas.cmds,
              cx,
              baselineY + 1.5,
              cx + tw,
              baselineY + 1.5,
              tok.rgb,
              0.45,
            );
          }
        }
        cx += tw;
      }
      flushHrefAnnot(cx);
    }
    y += step;
  }

  return y - startY;
}

function layoutOrDrawFaithfulHeader(
  headerLines: LatexHeaderLine[],
  style: LatexStyleConfig,
  colX: number,
  startY: number,
  colWidth: number,
  canvas: PdfPageCanvas | null,
  headerImage?: LatexHeaderImage,
  imgCtx?: PdfImageDrawContext,
): number {
  const headerAsset = headerImage
    ? headerImage.isPlaceholder
      ? imgCtx?.fallbackPhoto ?? null
      : resolvePdfImageAsset(headerImage.srcPath, imgCtx)
    : null;
  const imgBoxW = headerAsset ? Math.min(72, Math.max(42, colWidth * (headerImage?.widthFraction ?? 0.16))) : 0;
  const textColW = headerAsset ? Math.max(120, colWidth - imgBoxW - 12) : colWidth;
  let y = startY;

  for (const hl of headerLines) {
    const colorHex = hl.isName ? style.accentHex : '#1F2937';

    if (hl.leftText !== undefined || hl.rightText !== undefined) {
      const rightLines = wrapRichRunsLines(
        hl.rightRuns,
        hl.rightText ?? '',
        textColW * 0.45,
        style,
        hl.sizePt,
        { bold: hl.bold, italic: hl.italic, colorHex },
      );
      const rightW = rightLines[0] ? measureRichLineWidth(rightLines[0]) : 0;
      if (hl.rightText && rightLines[0]) {
        layoutOrDrawRichRuns(
          hl.rightRuns,
          hl.rightText,
          style,
          colX + Math.max(0, textColW - rightW),
          y,
          rightW + 2,
          hl.sizePt,
          { bold: hl.bold, italic: hl.italic, colorHex, lineStepMultiplier: 1.28 },
          canvas,
        );
      }
      y += layoutOrDrawRichRuns(
        hl.leftRuns,
        hl.leftText ?? '',
        style,
        colX,
        y,
        Math.max(80, textColW - (rightW ? rightW + 10 : 0)),
        hl.sizePt,
        { bold: hl.bold, italic: hl.italic, colorHex, lineStepMultiplier: 1.28 },
        canvas,
      );
      continue;
    }

    y += layoutOrDrawRichRuns(
      hl.runs,
      hl.text,
      style,
      colX,
      y,
      textColW,
      hl.sizePt,
      {
        bold: hl.bold,
        italic: hl.italic,
        colorHex,
        align: headerAsset ? 'left' : hl.align,
        lineStepMultiplier: 1.28,
      },
      canvas,
    );
  }

  let totalH = y - startY + 8;
  if (headerAsset) {
    const aspect = headerAsset.height / Math.max(1, headerAsset.width);
    const drawH = Math.min(72, imgBoxW * aspect);
    const ix = colX + colWidth - imgBoxW;
    const iy = startY + 2;
    if (canvas) {
      canvas.cmds.push(
        `q ${imgBoxW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${ix.toFixed(2)} ${py(iy + drawH).toFixed(2)} cm /${headerAsset.resName} Do Q`,
      );
    }
    totalH = Math.max(totalH, drawH + 10);
  }

  return totalH;
}

const EXPLICIT_PDF_AVATAR_REF =
  /^(?:.*\/)?(?:portrait|avatar|headshot|profile[-_ ]?(?:photo|pic|img|image))(?:\.[^.]+)?$/i;

function resolvePdfImageAsset(
  srcPath: string,
  imgCtx?: PdfImageDrawContext,
): PdfEmbeddedImage | null {
  if (!imgCtx) return null;
  const clean = srcPath.trim().replace(/^["']|["']$/g, '');
  const norm = normalizeProjectPath(clean).toLowerCase();
  if (!norm) return imgCtx.fallbackPhoto ?? null;
  const noExt = norm.replace(/\.[^.]+$/, '');
  const base = norm.split('/').pop() ?? norm;
  const baseNoExt = base.replace(/\.[^.]+$/, '');
  for (const key of [norm, noExt, base, baseNoExt]) {
    if (imgCtx.assetsByPath[key]) return imgCtx.assetsByPath[key];
  }
  if (imgCtx.fallbackPhoto && EXPLICIT_PDF_AVATAR_REF.test(norm)) {
    return imgCtx.fallbackPhoto;
  }
  return null;
}

function buildJoinedContactRuns(contactItems: LatexInlineRun[][]): LatexInlineRun[] {
  const out: LatexInlineRun[] = [];
  contactItems.forEach((group, idx) => {
    if (idx > 0) out.push({ text: '  •  ' });
    out.push(...group);
  });
  return out;
}

function layoutOrDrawTemplateBannerHeader(
  adapted: AdaptedTemplateLayout,
  style: LatexStyleConfig,
  canvas: PdfPageCanvas | null,
  imgCtx?: PdfImageDrawContext,
): number {
  const { headerParts, accentHex, secondaryHex, isHeaderBanner, isPlum, isEmeraldStripe, supportsPhoto } = adapted;
  const accentRgb = hexToRgb(accentHex);
  const secondaryRgb = hexToRgb(secondaryHex);
  const textColor = isHeaderBanner ? '#FFFFFF' : '#334155';
  const padX = 36;
  const topPad = isEmeraldStripe ? 24 : 20;
  const avatarPhoto = supportsPhoto ? imgCtx?.fallbackPhoto ?? null : null;
  const textMaxW = A4_WIDTH_PT - padX * 2 - (supportsPhoto ? 74 : 0);

  let cy = topPad;
  const nameH = layoutOrDrawRichRuns(
    undefined,
    headerParts.fullName,
    style,
    padX,
    cy,
    textMaxW,
    18.5,
    { bold: true, colorHex: isHeaderBanner ? '#FFFFFF' : accentHex, onDark: isHeaderBanner, lineStepMultiplier: 1.2 },
    null,
  );
  cy += nameH;
  if (headerParts.headline) {
    cy += layoutOrDrawRichRuns(
      undefined,
      headerParts.headline,
      style,
      padX,
      cy + 2,
      textMaxW,
      9.8,
      { colorHex: textColor, onDark: isHeaderBanner, lineStepMultiplier: 1.3 },
      null,
    );
  }
  const joinedContact = buildJoinedContactRuns(headerParts.contactItems);
  if (joinedContact.length > 0) {
    cy += layoutOrDrawRichRuns(
      joinedContact,
      '',
      style,
      padX,
      cy + 4,
      textMaxW,
      8.8,
      { colorHex: textColor, onDark: isHeaderBanner, lineStepMultiplier: 1.35 },
      null,
    );
  }
  const bannerH = Math.max(supportsPhoto ? 86 : 58, cy + 16);

  if (canvas) {
    if (isHeaderBanner) {
      pushFillRect(canvas.cmds, 0, 0, A4_WIDTH_PT, bannerH, accentRgb);
    } else {
      pushFillRect(canvas.cmds, 0, 0, A4_WIDTH_PT, bannerH, secondaryRgb);
      if (isEmeraldStripe) {
        pushFillRect(canvas.cmds, 0, 0, A4_WIDTH_PT, 9, accentRgb);
      }
      if (isPlum) {
        pushFillRect(canvas.cmds, 0, 0, 5, bannerH, accentRgb);
      }
      pushStrokeLine(canvas.cmds, 0, bannerH, A4_WIDTH_PT, bannerH, accentRgb, 0.75);
    }

    let dy = topPad;
    dy += layoutOrDrawRichRuns(
      undefined,
      headerParts.fullName,
      style,
      padX,
      dy,
      textMaxW,
      18.5,
      { bold: true, colorHex: isHeaderBanner ? '#FFFFFF' : accentHex, onDark: isHeaderBanner, lineStepMultiplier: 1.2 },
      canvas,
    );
    if (headerParts.headline) {
      dy += layoutOrDrawRichRuns(
        undefined,
        headerParts.headline,
        style,
        padX,
        dy + 2,
        textMaxW,
        9.8,
        { colorHex: textColor, onDark: isHeaderBanner, lineStepMultiplier: 1.3 },
        canvas,
      );
    }
    if (joinedContact.length > 0) {
      layoutOrDrawRichRuns(
        joinedContact,
        '',
        style,
        padX,
        dy + 4,
        textMaxW,
        8.8,
        { colorHex: textColor, onDark: isHeaderBanner, lineStepMultiplier: 1.35 },
        canvas,
      );
    }

    if (avatarPhoto) {
      const avSize = 54;
      const ax = A4_WIDTH_PT - padX - avSize;
      const ay = Math.max(12, (bannerH - avSize) / 2);
      canvas.cmds.push(
        `q ${avSize.toFixed(2)} 0 0 ${avSize.toFixed(2)} ${ax.toFixed(2)} ${py(ay + avSize).toFixed(2)} cm /${avatarPhoto.resName} Do Q`,
      );
    }
  }

  return bannerH;
}

function layoutOrDrawFaithfulBlock(
  block: PdfFaithfulBlock,
  idxOnPage: number,
  headerLines: LatexHeaderLine[],
  style: LatexStyleConfig,
  colX: number,
  startY: number,
  colWidth: number,
  canvas: PdfPageCanvas | null,
  imgCtx?: PdfImageDrawContext,
  adapted?: AdaptedTemplateLayout,
  onDark = false,
): number {
  const fonts = getFontPair(style);
  const accentRgb = hexToRgb(onDark ? '#FFFFFF' : style.accentHex);
  const inkHex = onDark ? '#FFFFFF' : '#111827';
  const mutedHex = onDark ? '#F1F5F9' : '#374151';
  const inkRgb = hexToRgb(inkHex);

  if (block.kind === 'sidebar-header' && adapted) {
    let y = startY;
    const avatarPhoto = adapted.supportsPhoto ? imgCtx?.fallbackPhoto ?? null : null;
    if (avatarPhoto) {
      const avSize = 54;
      const ax = colX + Math.max(0, (colWidth - avSize) / 2);
      if (canvas) {
        canvas.cmds.push(
          `q ${avSize.toFixed(2)} 0 0 ${avSize.toFixed(2)} ${ax.toFixed(2)} ${py(y + avSize).toFixed(2)} cm /${avatarPhoto.resName} Do Q`,
        );
      }
      y += avSize + 10;
    }
    const hSize = 9.5;
    if (canvas) {
      pushText(canvas.cmds, 'CONTACT', colX, y + hSize, hSize, fonts.bold, accentRgb);
      pushStrokeLine(canvas.cmds, colX, y + hSize + 3, colX + colWidth, y + hSize + 3, accentRgb, 0.7);
    }
    y += hSize + 9;
    for (const runs of adapted.headerParts.contactItems) {
      y += layoutOrDrawRichRuns(
        runs,
        '',
        style,
        colX,
        y,
        colWidth,
        8.5,
        { colorHex: inkHex, onDark, lineStepMultiplier: 1.35 },
        canvas,
      );
      y += 2;
    }
    return y - startY + 8;
  }

  if (block.kind === 'main-header' && adapted) {
    let y = startY;
    y += layoutOrDrawRichRuns(
      undefined,
      adapted.headerParts.fullName,
      style,
      colX,
      y,
      colWidth,
      19,
      { bold: true, colorHex: style.accentHex, lineStepMultiplier: 1.2 },
      canvas,
    );
    if (adapted.headerParts.headline) {
      y += layoutOrDrawRichRuns(
        undefined,
        adapted.headerParts.headline,
        style,
        colX,
        y + 2,
        colWidth,
        9.8,
        { colorHex: '#475569', lineStepMultiplier: 1.3 },
        canvas,
      );
    }
    if (canvas) {
      pushStrokeLine(canvas.cmds, colX, y + 6, colX + colWidth, y + 6, hexToRgb(style.accentHex), 1);
    }
    return y - startY + 14;
  }

  if (block.kind === 'header') {
    if (adapted?.isTemplateStyled) {
      let y = startY;
      const isLeft = adapted.isMinimal || adapted.template === 'fresher-clean';
      const hasTint = adapted.template === 'minimal' || adapted.template === 'fresher-clean';
      const innerX = hasTint ? colX + 10 : colX;
      const innerW = hasTint ? Math.max(40, colWidth - 20) : colWidth;
      const align = isLeft ? 'left' : 'center';
      const nameSz = adapted.isCompact ? 16 : 18.5;

      const calcH = (() => {
        let ty = startY + (hasTint ? 8 : 0);
        ty += layoutOrDrawRichRuns(
          undefined,
          adapted.headerParts.fullName,
          style,
          innerX,
          ty,
          innerW,
          nameSz,
          { bold: true, align, colorHex: style.accentHex, lineStepMultiplier: 1.2 },
          null,
        );
        if (adapted.headerParts.headline) {
          ty += layoutOrDrawRichRuns(
            undefined,
            adapted.headerParts.headline,
            style,
            innerX,
            ty + 2,
            innerW,
            9.5,
            { align, colorHex: '#475569', lineStepMultiplier: 1.3 },
            null,
          );
        }
        const contactJoined = buildJoinedContactRuns(adapted.headerParts.contactItems);
        if (contactJoined.length > 0) {
          ty += layoutOrDrawRichRuns(
            contactJoined,
            '',
            style,
            innerX,
            ty + 3,
            innerW,
            8.6,
            { align, colorHex: '#475569', lineStepMultiplier: 1.35 },
            null,
          );
        }
        return ty - startY + (hasTint ? 10 : 6);
      })();

      if (canvas) {
        if (hasTint) {
          pushFillRect(canvas.cmds, colX, startY, colWidth, calcH, hexToRgb(adapted.secondaryHex));
        }
        y = startY + (hasTint ? 8 : 0);
        y += layoutOrDrawRichRuns(
          undefined,
          adapted.headerParts.fullName,
          style,
          innerX,
          y,
          innerW,
          nameSz,
          { bold: true, align, colorHex: style.accentHex, lineStepMultiplier: 1.2 },
          canvas,
        );
        if (adapted.headerParts.headline) {
          y += layoutOrDrawRichRuns(
            undefined,
            adapted.headerParts.headline,
            style,
            innerX,
            y + 2,
            innerW,
            9.5,
            { align, colorHex: '#475569', lineStepMultiplier: 1.3 },
            canvas,
          );
        }
        const contactJoined = buildJoinedContactRuns(adapted.headerParts.contactItems);
        if (contactJoined.length > 0) {
          layoutOrDrawRichRuns(
            contactJoined,
            '',
            style,
            innerX,
            y + 3,
            innerW,
            8.6,
            { align, colorHex: '#475569', lineStepMultiplier: 1.35 },
            canvas,
          );
        }
        pushStrokeLine(
          canvas.cmds,
          colX,
          startY + calcH,
          colX + colWidth,
          startY + calcH,
          hexToRgb(style.accentHex),
          adapted.template === 'finance-consulting' ? 1.3 : 0.7,
        );
      }
      return calcH + 10;
    }

    return layoutOrDrawFaithfulHeader(
      headerLines,
      style,
      colX,
      startY,
      colWidth,
      canvas,
      adapted?.doc.headerImage,
      imgCtx,
    );
  }

  const bodySize = Math.max(8.5, Math.min(11, style.baseFontPt - 0.3));
  const smallSize = Math.max(8, bodySize - 0.6);
  let y = startY;

  if (block.heading && (block.isFirstInSection || idxOnPage === 0)) {
    const baseLabel =
      style.sectionUppercase || style.sectionSmallCaps
        ? block.heading.toUpperCase()
        : block.heading;
    const display =
      !block.isFirstInSection && idxOnPage === 0 ? `${baseLabel} (cont.)` : baseLabel;
    const hSize = bodySize + 1.1;
    const hw = estimateTextWidthPt(display, hSize, true);
    const hx = style.sectionCentered ? colX + Math.max(0, (colWidth - hw) / 2) : colX;
    if (canvas) {
      pushText(canvas.cmds, display, hx, y + hSize, hSize, fonts.bold, accentRgb);
      if (style.sectionRule) {
        pushStrokeLine(
          canvas.cmds,
          colX,
          y + hSize + 3,
          colX + colWidth,
          y + hSize + 3,
          accentRgb,
          adapted?.template === 'finance-consulting' ? 1.2 : 0.7,
        );
      }
    }
    y += hSize + (style.sectionRule ? 9 : 6);
  }

  const item = block.item;
  if (!item || item.kind === 'pagebreak') return y - startY;

  const drawList = (
    bullets: string[],
    bulletRuns: LatexInlineRun[][] | undefined,
    bulletLevels: number[] | undefined,
    numbered: boolean,
    startNum = 1,
  ) => {
    bullets.forEach((b, bi) => {
      const level = bulletLevels?.[bi] ?? 0;
      const leftPad = level * 12;
      const marker = numbered ? `${startNum + bi}.` : level > 0 ? 'o' : '•';
      const indent = numbered ? 13 : 11;
      if (canvas) {
        pushText(
          canvas.cmds,
          marker,
          colX + leftPad + 2,
          y + smallSize - 1,
          smallSize,
          fonts.reg,
          inkRgb,
        );
      }
      y += layoutOrDrawRichRuns(
        bulletRuns?.[bi],
        b,
        style,
        colX + leftPad + indent,
        y,
        Math.max(40, colWidth - leftPad - indent),
        smallSize,
        { colorHex: inkHex, onDark, lineStepMultiplier: 1.32 },
        canvas,
      );
    });
  };

  switch (item.kind) {
    case 'spacer':
      return y - startY + item.heightPt;

    case 'rule':
      if (canvas) pushStrokeLine(canvas.cmds, colX, y + 3, colX + colWidth, y + 3, accentRgb, 0.7);
      return y - startY + 8;

    case 'subsection': {
      const sz = item.level === 2 ? bodySize + 0.5 : bodySize;
      y += layoutOrDrawRichRuns(
        item.runs,
        item.title,
        style,
        colX,
        y + 2,
        colWidth,
        sz,
        { bold: true, colorHex: style.accentHex },
        canvas,
      );
      return y - startY + 4;
    }

    case 'image': {
      const asset = resolvePdfImageAsset(item.srcPath, imgCtx);
      const drawW = Math.max(28, Math.min(colWidth, colWidth * (item.widthFraction ?? 0.28)));
      const aspect = asset ? asset.height / Math.max(1, asset.width) : 0.75;
      const drawH = Math.min(150, drawW * aspect);
      const ix =
        item.align === 'center'
          ? colX + (colWidth - drawW) / 2
          : item.align === 'right'
            ? colX + (colWidth - drawW)
            : colX;
      if (canvas) {
        if (asset) {
          canvas.cmds.push(
            `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${ix.toFixed(2)} ${py(y + drawH).toFixed(2)} cm /${asset.resName} Do Q`,
          );
        } else {
          pushRoundedRect(
            canvas.cmds,
            ix,
            y,
            drawW,
            24,
            3,
            undefined,
            hexToRgb('#9CA3AF'),
            0.6,
          );
          pushText(
            canvas.cmds,
            `Image: ${item.srcPath}`,
            ix + 6,
            y + 14,
            smallSize - 0.5,
            fonts.italic,
            hexToRgb('#6B7280'),
          );
          return y - startY + 30;
        }
      }
      return y - startY + (asset ? drawH + 8 : 30);
    }

    case 'table': {
      const numCols = Math.max(
        item.colAligns.length,
        item.colWidthsPct?.length ?? 0,
        ...item.rows.map((r) => r.cells.length),
        1,
      );
      const weights =
        item.colWidthsPct && item.colWidthsPct.length === numCols
          ? item.colWidthsPct
          : Array.from({ length: numCols }, (_, ci) => {
              const maxLen = Math.max(
                4,
                ...item.rows.map((r) => (r.cells[ci]?.text ?? '').length),
              );
              return Math.min(40, maxLen);
            });
      const totalWeight = weights.reduce((a, b) => a + b, 0) || numCols;
      const colWidths = weights.map((w) => (colWidth * w) / totalWeight);
      const colXs: number[] = [];
      let cxCursor = colX;
      for (const cw of colWidths) {
        colXs.push(cxCursor);
        cxCursor += cw;
      }

      const tableStartY = y;
      for (const row of item.rows) {
        if (row.topRule && canvas) {
          pushStrokeLine(canvas.cmds, colX, y, colX + colWidth, y, hexToRgb('#374151'), 0.65);
        }
        const rowTop = y + 3;
        let maxCellH = smallSize * 1.32;

        row.cells.forEach((cell, ci) => {
          const cw = Math.max(24, (colWidths[ci] ?? colWidth / numCols) - 6);
          const ch = layoutOrDrawRichRuns(
            cell.runs,
            cell.text,
            style,
            (colXs[ci] ?? colX) + 3,
            rowTop,
            cw,
            smallSize,
            { align: cell.align, colorHex: inkHex, onDark, lineStepMultiplier: 1.28 },
            canvas,
          );
          if (ch > maxCellH) maxCellH = ch;
        });

        y = rowTop + maxCellH + 2;
        if (row.bottomRule && canvas) {
          pushStrokeLine(canvas.cmds, colX, y, colX + colWidth, y, hexToRgb('#374151'), 0.65);
        }
      }

      if (item.hasVerticalBorders && canvas) {
        const borderRgb = hexToRgb('#D1D5DB');
        for (let ci = 1; ci < colXs.length; ci += 1) {
          pushStrokeLine(canvas.cmds, colXs[ci], tableStartY, colXs[ci], y, borderRgb, 0.5);
        }
      }

      return y - startY + (block.splitRole === 'first' || block.splitRole === 'middle' ? 0 : 6);
    }

    case 'columns': {
      const gap = 10;
      const availW = Math.max(40, colWidth - gap * Math.max(0, item.columns.length - 1));
      let curX = colX;
      let maxColH = 0;

      item.columns.forEach((colItems, ci) => {
        const cw = Math.max(36, availW * (item.ratios[ci] ?? 1 / item.columns.length));
        let cy = y;
        colItems.forEach((subItem, si) => {
          cy += layoutOrDrawFaithfulBlock(
            {
              key: `${block.key}:col${ci}:${si}`,
              kind: 'item',
              item: subItem,
            },
            si,
            headerLines,
            style,
            curX,
            cy,
            cw,
            canvas,
            imgCtx,
          );
        });
        if (cy - y > maxColH) maxColH = cy - y;
        curX += cw + gap;
      });

      return y - startY + maxColH + 4;
    }

    case 'subheading4': {
      const rightLines = wrapRichRunsLines(
        item.topRightRuns,
        item.topRight,
        colWidth * 0.45,
        style,
        bodySize,
        { bold: true, colorHex: inkHex, onDark },
      );
      const trW = rightLines[0] ? measureRichLineWidth(rightLines[0]) : 0;
      if (item.topRight) {
        layoutOrDrawRichRuns(
          item.topRightRuns,
          item.topRight,
          style,
          colX + Math.max(0, colWidth - trW),
          y,
          trW + 2,
          bodySize,
          { bold: true, colorHex: inkHex, onDark },
          canvas,
        );
      }
      y += layoutOrDrawRichRuns(
        item.topLeftRuns,
        item.topLeft,
        style,
        colX,
        y,
        Math.max(60, colWidth - (trW ? trW + 10 : 0)),
        bodySize,
        { bold: true, colorHex: inkHex, onDark },
        canvas,
      );

      if (item.bottomLeft || item.bottomRight) {
        const brLines = wrapRichRunsLines(
          item.bottomRightRuns,
          item.bottomRight,
          colWidth * 0.45,
          style,
          smallSize,
          { italic: true, colorHex: mutedHex, onDark },
        );
        const brW = brLines[0] ? measureRichLineWidth(brLines[0]) : 0;
        if (item.bottomRight) {
          layoutOrDrawRichRuns(
            item.bottomRightRuns,
            item.bottomRight,
            style,
            colX + Math.max(0, colWidth - brW),
            y,
            brW + 2,
            smallSize,
            { italic: true, colorHex: mutedHex, onDark },
            canvas,
          );
        }
        y += layoutOrDrawRichRuns(
          item.bottomLeftRuns,
          item.bottomLeft,
          style,
          colX,
          y,
          Math.max(60, colWidth - (brW ? brW + 10 : 0)),
          smallSize,
          { italic: true, colorHex: mutedHex, onDark },
          canvas,
        );
      }

      drawList(item.bullets, item.bulletRuns, item.bulletLevels, item.numbered, 1);
      return y - startY + (block.splitRole === 'first' ? 1 : 5);
    }

    case 'heading2col': {
      const rightLines = wrapRichRunsLines(
        item.rightRuns,
        item.rightText,
        colWidth * 0.45,
        style,
        bodySize,
        { colorHex: mutedHex, onDark },
      );
      const rw = rightLines[0] ? measureRichLineWidth(rightLines[0]) : 0;
      if (item.rightText) {
        layoutOrDrawRichRuns(
          item.rightRuns,
          item.rightText,
          style,
          colX + Math.max(0, colWidth - rw),
          y,
          rw + 2,
          bodySize,
          { colorHex: mutedHex, onDark },
          canvas,
        );
      }
      y += layoutOrDrawRichRuns(
        item.leftRuns,
        item.leftText,
        style,
        colX,
        y,
        Math.max(60, colWidth - (rw ? rw + 10 : 0)),
        bodySize,
        { bold: true, colorHex: inkHex, onDark },
        canvas,
      );

      if (item.subtitleLeft || item.subtitleRight) {
        const srLines = wrapRichRunsLines(
          item.subtitleRightRuns,
          item.subtitleRight ?? '',
          colWidth * 0.45,
          style,
          smallSize,
          { colorHex: mutedHex, onDark },
        );
        const srw = srLines[0] ? measureRichLineWidth(srLines[0]) : 0;
        if (item.subtitleRight) {
          layoutOrDrawRichRuns(
            item.subtitleRightRuns,
            item.subtitleRight,
            style,
            colX + Math.max(0, colWidth - srw),
            y,
            srw + 2,
            smallSize,
            { colorHex: mutedHex, onDark },
            canvas,
          );
        }
        y += layoutOrDrawRichRuns(
          item.subtitleLeftRuns,
          item.subtitleLeft ?? '',
          style,
          colX,
          y,
          Math.max(60, colWidth - (srw ? srw + 10 : 0)),
          smallSize,
          { colorHex: mutedHex, onDark },
          canvas,
        );
      }

      drawList(item.bullets, item.bulletRuns, item.bulletLevels, item.numbered, 1);
      return y - startY + (block.splitRole === 'first' ? 1 : 5);
    }

    case 'bullets':
      drawList(
        item.bullets,
        item.bulletRuns,
        item.bulletLevels,
        item.numbered,
        block.listStartNum ?? 1,
      );
      return y - startY + (block.splitRole === 'middle' ? 1 : 4);

    case 'key-value': {
      const mergedRuns: LatexInlineRun[] = [
        ...(item.labelRuns && item.labelRuns.length > 0
          ? item.labelRuns
          : [{ text: item.label, bold: true }]),
        { text: ' ' },
        ...(item.valueRuns && item.valueRuns.length > 0
          ? item.valueRuns
          : [{ text: item.value }]),
      ];
      y += layoutOrDrawRichRuns(
        mergedRuns,
        `${item.label} ${item.value}`,
        style,
        colX,
        y,
        colWidth,
        smallSize,
        { colorHex: inkHex, onDark, lineStepMultiplier: 1.34 },
        canvas,
      );
      return y - startY + 2;
    }

    case 'paragraph': {
      if (!item.text && (!item.runs || item.runs.length === 0)) return y - startY;
      const boxPadX = item.boxed ? 6 : 0;
      const boxPadY = item.boxed ? 4 : 0;
      const textH = layoutOrDrawRichRuns(
        item.runs,
        item.text,
        style,
        colX + boxPadX,
        y + boxPadY,
        Math.max(40, colWidth - boxPadX * 2),
        bodySize,
        {
          bold: Boolean(item.bold),
          italic: Boolean(item.italic),
          align: item.align,
          colorHex: inkHex,
          onDark,
        },
        null,
      );
      if (canvas && item.boxed) {
        pushRoundedRect(
          canvas.cmds,
          colX,
          y,
          colWidth,
          textH + boxPadY * 2,
          3,
          item.bgHex ? hexToRgb(item.bgHex) : undefined,
          hexToRgb('#D1D5DB'),
          0.6,
        );
      }
      layoutOrDrawRichRuns(
        item.runs,
        item.text,
        style,
        colX + boxPadX,
        y + boxPadY,
        Math.max(40, colWidth - boxPadX * 2),
        bodySize,
        {
          bold: Boolean(item.bold),
          italic: Boolean(item.italic),
          align: item.align,
          colorHex: inkHex,
          onDark,
        },
        canvas,
      );
      y += textH + boxPadY * 2;
      return y - startY + 4;
    }
  }
}

function buildFaithfulBlockList(
  sections: LatexStructuredSection[],
  topHeaderKind: 'header' | 'sidebar-header' | 'main-header' | null,
  prefix: string,
): PdfFaithfulBlock[] {
  const blocks: PdfFaithfulBlock[] = topHeaderKind
    ? [{ key: `${prefix}:${topHeaderKind}`, kind: topHeaderKind }]
    : [];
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
    let emittedInSec = 0;
    const emitTrailingBullets = (
      secId: string,
      heading: string,
      idx: number,
      bullets: string[],
      bulletRuns: LatexInlineRun[][] | undefined,
      bulletLevels: number[] | undefined,
      numbered: boolean,
      startFrom: number,
    ) => {
      for (let bi = startFrom; bi < bullets.length; bi += 1) {
        const isLast = bi === bullets.length - 1;
        blocks.push({
          key: `${prefix}:${secId}:${idx}:b${bi}`,
          kind: 'item',
          heading,
          isFirstInSection: emittedInSec === 0,
          listStartNum: numbered ? bi + 1 : undefined,
          splitRole: isLast ? 'last' : 'middle',
          item: {
            kind: 'bullets',
            bullets: [bullets[bi]],
            bulletRuns: bulletRuns?.[bi] ? [bulletRuns[bi]] : undefined,
            bulletLevels: bulletLevels?.[bi] !== undefined ? [bulletLevels[bi]] : undefined,
            numbered,
          },
        });
        emittedInSec += 1;
      }
    };

    sec.items.forEach((item, idx) => {
      if (item.kind === 'bullets' && item.bullets.length > 1) {
        emitTrailingBullets(
          sec.id,
          sec.heading,
          idx,
          item.bullets,
          item.bulletRuns,
          item.bulletLevels,
          item.numbered,
          0,
        );
        return;
      }

      if (item.kind === 'table' && item.rows.length > 1) {
        item.rows.forEach((row, ri) => {
          const splitRole =
            ri === 0 ? 'first' : ri === item.rows.length - 1 ? 'last' : 'middle';
          blocks.push({
            key: `${prefix}:${sec.id}:${idx}:r${ri}`,
            kind: 'item',
            heading: sec.heading,
            isFirstInSection: emittedInSec === 0,
            splitRole,
            item: { ...item, rows: [row] },
          });
          emittedInSec += 1;
        });
        return;
      }

      if (
        (item.kind === 'subheading4' || item.kind === 'heading2col') &&
        item.bullets.length > 1
      ) {
        blocks.push({
          key: `${prefix}:${sec.id}:${idx}:head`,
          kind: 'item',
          heading: sec.heading,
          isFirstInSection: emittedInSec === 0,
          splitRole: 'first',
          item: {
            ...item,
            bullets: [item.bullets[0]],
            bulletRuns: item.bulletRuns?.[0] ? [item.bulletRuns[0]] : undefined,
            bulletLevels: item.bulletLevels?.[0] !== undefined ? [item.bulletLevels[0]] : undefined,
          },
        });
        emittedInSec += 1;
        emitTrailingBullets(
          sec.id,
          sec.heading,
          idx,
          item.bullets,
          item.bulletRuns,
          item.bulletLevels,
          item.numbered,
          1,
        );
        return;
      }

      blocks.push({
        key: `${prefix}:${sec.id}:${idx}`,
        kind: 'item',
        heading: sec.heading,
        isFirstInSection: emittedInSec === 0,
        item,
      });
      emittedInSec += 1;
    });
  }
  return blocks;
}

/**
 * Generates an A4 multi-page vector PDF strictly faithful to written LaTeX geometry,
 * serif/sans/mono fonts, colors, clickable URI link annotations, tables, images, and columns.
 */
export async function buildLatexFaithfulPdf(
  latexSource: string,
  projectFiles: ProjectFile[] = [],
  photoUrl = '',
  templateOverride?: {
    accentHex?: string;
    linkHex?: string;
    isSerif?: boolean;
    template?: TemplateId;
    meta?: TemplateMeta;
  },
): Promise<Blob> {
  const rawStructured = parseLatexToStructuredDoc(latexSource);
  const adapted = adaptStructuredDocForTemplate(
    rawStructured,
    templateOverride?.template,
    templateOverride?.meta,
  );
  const structured = adapted.doc;
  const style: LatexStyleConfig = templateOverride?.template
    ? adapted.style
    : templateOverride
      ? {
          ...structured.style,
          accentHex: templateOverride.accentHex || structured.style.accentHex,
          linkHex: templateOverride.linkHex || structured.style.linkHex,
          fontFamily:
            templateOverride.isSerif !== undefined
              ? templateOverride.isSerif
                ? 'serif'
                : 'sans'
              : structured.style.fontFamily,
        }
      : structured.style;
  const innerWidth = A4_WIDTH_PT - style.marginLeft - style.marginRight;
  const innerHeight = A4_HEIGHT_PT - style.marginTop - style.marginBottom;
  const colGap = adapted.colGap;
  const leftWidth = adapted.leftColWidth;
  const rightWidth = adapted.rightColWidth;

  // Prepare embedded JPEG XObjects for any image assets referenced in LaTeX
  const imageMap = buildProjectImageMap(projectFiles);
  const embeddedImages: PdfEmbeddedImage[] = [];
  const assetsByPath: Record<string, PdfEmbeddedImage> = {};
  const uniqueUrls = Array.from(new Set(Object.values(imageMap)));
  let imIndex = 1;
  for (const dataUrl of uniqueUrls) {
    const prepared = await prepareImageAssetForPdf(dataUrl, `Im${imIndex}`);
    if (prepared) {
      embeddedImages.push(prepared);
      for (const [k, v] of Object.entries(imageMap)) {
        if (v === dataUrl) assetsByPath[k] = prepared;
      }
      imIndex += 1;
    }
  }
  const effectivePhotoUrl = resolveAvatarPhotoUrl(projectFiles, photoUrl);
  let fallbackPhoto: PdfEmbeddedImage | null = null;
  if (effectivePhotoUrl) {
    const existing = uniqueUrls.find((u) => u === effectivePhotoUrl);
    if (existing) {
      fallbackPhoto =
        Object.entries(imageMap)
          .map(([k, v]) => (v === effectivePhotoUrl ? assetsByPath[k] : undefined))
          .find(Boolean) ?? null;
    } else {
      fallbackPhoto = await prepareImageAssetForPdf(effectivePhotoUrl, `Im${imIndex}`);
      if (fallbackPhoto) embeddedImages.push(fallbackPhoto);
    }
  }
  const imgCtx: PdfImageDrawContext = { assetsByPath, fallbackPhoto };

  if (!structured.isTwoColumn) {
    const bannerH = adapted.isFullBleedSingleHeader
      ? layoutOrDrawTemplateBannerHeader(adapted, style, null, imgCtx)
      : 0;
    const firstPageMax = adapted.isFullBleedSingleHeader
      ? Math.max(180, A4_HEIGHT_PT - bannerH - 16 - style.marginBottom)
      : innerHeight;

    const blocks = buildFaithfulBlockList(
      structured.singleSections,
      adapted.isFullBleedSingleHeader ? null : 'header',
      's',
    );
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
        imgCtx,
        adapted,
        false,
      );
    }
    const pages = paginateBlocksByHeights(blocks, heights, innerHeight, 26, firstPageMax);
    const pdfPages: PdfPageCanvas[] = pages.map((pageBlocks, pIdx) => {
      const pageCanvas: PdfPageCanvas = { cmds: [], links: [] };
      let y = style.marginTop;
      if (pIdx === 0 && adapted.isFullBleedSingleHeader) {
        const drawnH = layoutOrDrawTemplateBannerHeader(adapted, style, pageCanvas, imgCtx);
        y = drawnH + 16;
      }
      pageBlocks.forEach((b, idx) => {
        y += layoutOrDrawFaithfulBlock(
          b,
          idx,
          structured.headerLines,
          style,
          style.marginLeft,
          y,
          innerWidth,
          pageCanvas,
          imgCtx,
          adapted,
          false,
        );
      });
      return pageCanvas;
    });
    return serializePdfDocument(pdfPages, embeddedImages);
  }

  if (adapted.isTwoColSidebarTemplate) {
    const sidePadX = 18;
    const mainPadX = 24;
    const sideColInnerW = Math.max(90, leftWidth - sidePadX * 2);
    const mainColInnerW = Math.max(160, rightWidth - mainPadX * 2);
    const twoColMaxH = A4_HEIGHT_PT - 48;

    const lBlocks = buildFaithfulBlockList(structured.leftSections, 'sidebar-header', 'l');
    const rBlocks = buildFaithfulBlockList(structured.rightSections, 'main-header', 'r');
    const heights: Record<string, number> = {};

    for (const b of lBlocks) {
      heights[b.key] = layoutOrDrawFaithfulBlock(
        b,
        1,
        structured.headerLines,
        style,
        sidePadX,
        24,
        sideColInnerW,
        null,
        imgCtx,
        adapted,
        adapted.isDarkSidebar,
      );
    }
    for (const b of rBlocks) {
      heights[b.key] = layoutOrDrawFaithfulBlock(
        b,
        1,
        structured.headerLines,
        style,
        leftWidth + mainPadX,
        24,
        mainColInnerW,
        null,
        imgCtx,
        adapted,
        false,
      );
    }

    const leftPages = paginateBlocksByHeights(lBlocks, heights, twoColMaxH, 26);
    const rightPages = paginateBlocksByHeights(rBlocks, heights, twoColMaxH, 26);
    const totalPages = Math.max(1, leftPages.length, rightPages.length);
    const pdfPages: PdfPageCanvas[] = [];

    for (let p = 0; p < totalPages; p += 1) {
      const pageCanvas: PdfPageCanvas = { cmds: [], links: [] };
      const hasLeftOnPage = (leftPages[p] ?? []).length > 0;

      if (hasLeftOnPage) {
        const bgRgb = adapted.isDarkSidebar
          ? hexToRgb(adapted.accentHex)
          : hexToRgb(adapted.secondaryHex);
        pushFillRect(pageCanvas.cmds, 0, 0, leftWidth, A4_HEIGHT_PT, bgRgb);
        if (!adapted.isDarkSidebar) {
          pushStrokeLine(
            pageCanvas.cmds,
            leftWidth,
            0,
            leftWidth,
            A4_HEIGHT_PT,
            hexToRgb(adapted.accentHex),
            0.5,
          );
        }

        let ly = 24;
        (leftPages[p] ?? []).forEach((b, idx) => {
          ly += layoutOrDrawFaithfulBlock(
            b,
            idx,
            structured.headerLines,
            style,
            sidePadX,
            ly,
            sideColInnerW,
            pageCanvas,
            imgCtx,
            adapted,
            adapted.isDarkSidebar,
          );
        });

        let ry = 24;
        (rightPages[p] ?? []).forEach((b, idx) => {
          ry += layoutOrDrawFaithfulBlock(
            b,
            idx,
            structured.headerLines,
            style,
            leftWidth + mainPadX,
            ry,
            mainColInnerW,
            pageCanvas,
            imgCtx,
            adapted,
            false,
          );
        });
      } else {
        let ry = 24;
        (rightPages[p] ?? []).forEach((b, idx) => {
          ry += layoutOrDrawFaithfulBlock(
            b,
            idx,
            structured.headerLines,
            style,
            28,
            ry,
            A4_WIDTH_PT - 56,
            pageCanvas,
            imgCtx,
            adapted,
            false,
          );
        });
      }

      pdfPages.push(pageCanvas);
    }

    return serializePdfDocument(pdfPages, embeddedImages);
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
        structured.headerImage,
        imgCtx,
      )
    : 0;
  const firstPageLimit = Math.max(120, innerHeight - topHeaderH);

  const lBlocks = buildFaithfulBlockList(structured.leftSections, null, 'l');
  const rBlocks = buildFaithfulBlockList(
    structured.rightSections,
    !hasTopBannerHeader && structured.headerLines.length > 0 ? 'header' : null,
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
      imgCtx,
      adapted,
      false,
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
      imgCtx,
      adapted,
      false,
    );
  }

  const leftPages = paginateBlocksByHeights(lBlocks, heights, innerHeight, 26, firstPageLimit);
  const rightPages = paginateBlocksByHeights(rBlocks, heights, innerHeight, 26, firstPageLimit);
  const totalPages = Math.max(1, leftPages.length, rightPages.length);
  const pdfPages: PdfPageCanvas[] = [];

  for (let p = 0; p < totalPages; p += 1) {
    const pageCanvas: PdfPageCanvas = { cmds: [], links: [] };
    let startY = style.marginTop;
    if (p === 0 && hasTopBannerHeader) {
      startY += layoutOrDrawFaithfulHeader(
        structured.headerLines,
        style,
        style.marginLeft,
        startY,
        innerWidth,
        pageCanvas,
        structured.headerImage,
        imgCtx,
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
        pageCanvas,
        imgCtx,
        adapted,
        false,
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
        pageCanvas,
        imgCtx,
        adapted,
        false,
      );
    });

    pdfPages.push(pageCanvas);
  }

  return serializePdfDocument(pdfPages, embeddedImages);
}
