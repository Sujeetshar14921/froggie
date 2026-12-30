import { runLatexCompilation } from '@/features/studio/api/resumeStorageService';
import type { ExportFormat, ResumeDocument, SectionId } from '@/features/studio/types/resume';
import { DEFAULT_ENTRY_FILE, resolveProjectSource } from './latexProject';
import {
  extractCustomItemId,
  getSectionDisplayLabel,
  isCustomSectionId,
} from './sectionStatus';

function sanitizeFilename(title: string): string {
  const cleaned = title.trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  return cleaned || 'Froggie_Resume';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function extractResumeLines(doc: ResumeDocument): Array<{ text: string; kind: 'h1' | 'h2' | 'meta' | 'body' }> {
  const { personal, links, summary, education, experience, projects, skills, certifications, achievements, custom } =
    doc.data;

  const lines: Array<{ text: string; kind: 'h1' | 'h2' | 'meta' | 'body' }> = [
    { text: personal.fullName || 'Untitled Resume', kind: 'h1' },
    { text: personal.headline, kind: 'meta' },
    {
      text: [personal.email, personal.phone, personal.location, ...links.map((l) => `${l.label}: ${l.url}`)]
        .filter(Boolean)
        .join(' | '),
      kind: 'meta',
    },
  ];

  const pushSection = (id: SectionId) => {
    const label = getSectionDisplayLabel(id, doc).toUpperCase();

    if (isCustomSectionId(id)) {
      const item = custom.find((c) => c.id === extractCustomItemId(id));
      if (!item || (!item.heading.trim() && !item.items.trim())) return;
      lines.push({ text: label, kind: 'h2' });
      item.items
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .forEach((line) => lines.push({ text: line, kind: 'body' }));
      return;
    }

    switch (id) {
      case 'personal':
      case 'links':
        return;
      case 'summary':
        if (!summary.trim()) return;
        lines.push({ text: label, kind: 'h2' }, { text: summary.trim(), kind: 'body' });
        return;
      case 'education':
        if (!education.length) return;
        lines.push({ text: label, kind: 'h2' });
        education.forEach((e) => {
          lines.push({ text: `${e.school} (${e.period})`, kind: 'body' });
          lines.push({ text: `${e.degree}${e.gpa ? ` - GPA: ${e.gpa}` : ''}`, kind: 'body' });
        });
        return;
      case 'experience':
        if (!experience.length) return;
        lines.push({ text: label, kind: 'h2' });
        experience.forEach((ex) => {
          lines.push({ text: `${ex.role} - ${ex.company} (${ex.period})`, kind: 'body' });
          ex.bullets
            .split('\n')
            .map((b) => b.trim())
            .filter(Boolean)
            .forEach((b) => lines.push({ text: `- ${b}`, kind: 'body' }));
        });
        return;
      case 'projects':
        if (!projects.length) return;
        lines.push({ text: label, kind: 'h2' });
        projects.forEach((pr) => {
          lines.push({ text: `${pr.name} [${pr.stack}]`, kind: 'body' });
          if (pr.bullets) {
            pr.bullets
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .forEach((line) => lines.push({ text: `- ${line}`, kind: 'body' }));
          }
        });
        return;
      case 'skills':
        lines.push({ text: label, kind: 'h2' });
        if (skills.languages) lines.push({ text: `Languages: ${skills.languages}`, kind: 'body' });
        if (skills.frameworks) lines.push({ text: `Frameworks: ${skills.frameworks}`, kind: 'body' });
        if (skills.tools) lines.push({ text: `Tools: ${skills.tools}`, kind: 'body' });
        return;
      case 'certifications':
        if (!certifications.length) return;
        lines.push({ text: label, kind: 'h2' });
        certifications.forEach((c) => lines.push({ text: `${c.name} - ${c.issuer} (${c.year})`, kind: 'body' }));
        return;
      case 'achievements':
        if (!achievements.length) return;
        lines.push({ text: label, kind: 'h2' });
        achievements.forEach((a) => lines.push({ text: `${a.title} - ${a.detail}`, kind: 'body' }));
    }
  };

  doc.sectionOrder.forEach(pushSection);
  return lines.filter((l) => l.text.trim().length > 0);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function decodeDataUrlToBytes(content: string): Uint8Array | null {
  const match = content.match(/^data:[^;]+;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  try {
    const bin = atob(match[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function createStoredZip(
  files: Array<{ name: string; content: string }>,
  mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = decodeDataUrlToBytes(file.content) ?? encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts = [...localParts, ...centralParts, eocd];
  const totalBytes = allParts.reduce((sum, part) => sum + part.byteLength, 0);
  const archive = new ArrayBuffer(totalBytes);
  const view = new Uint8Array(archive);
  let cursor = 0;
  for (const part of allParts) {
    view.set(part, cursor);
    cursor += part.byteLength;
  }

  return new Blob([archive], {
    type: mimeType,
  });
}

/**
 * Bundles every file in a LaTeX project (or its entry .tex fallback) into a clean .zip archive.
 */
export function buildLatexProjectZipBlob(doc: ResumeDocument, fallbackLatex?: string): Blob {
  const entryName = (doc.entryFile || 'resume.tex').replace(/^\/+/, '');
  const seen = new Set<string>();
  const archiveEntries: Array<{ name: string; content: string }> = [];

  for (const file of doc.files ?? []) {
    const cleanPath = file.path.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!cleanPath || seen.has(cleanPath)) continue;
    seen.add(cleanPath);
    archiveEntries.push({
      name: cleanPath,
      content: (file.content ?? '').replace(/\r\n?/g, '\n'),
    });
  }

  if (archiveEntries.length === 0) {
    archiveEntries.push({
      name: entryName || 'resume.tex',
      content: (fallbackLatex ?? '').replace(/\r\n?/g, '\n'),
    });
  }

  return createStoredZip(archiveEntries, 'application/zip');
}

function buildMinimalDocx(doc: ResumeDocument): Blob {
  const lines = extractResumeLines(doc);
  const paragraphs = lines
    .map((entry) => {
      const bold = entry.kind === 'h1' || entry.kind === 'h2' ? '<w:b/>' : '';
      const sz = entry.kind === 'h1' ? '32' : entry.kind === 'h2' ? '22' : '20';
      return `<w:p><w:r><w:rPr>${bold}<w:sz w:val="${sz}"/></w:rPr><w:t>${escapeXml(entry.text)}</w:t></w:r></w:p>`;
    })
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphs}</w:body>
</w:document>`;

  return createStoredZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rels },
    { name: 'word/document.xml', content: documentXml },
  ]);
}

export async function performResumeExport(
  format: ExportFormat,
  doc: ResumeDocument,
  latexSource: string,
): Promise<string> {
  const baseName = sanitizeFilename(doc.title);

  if (format === 'ZIP') {
    const filename = `${baseName}_latex.zip`;
    triggerBlobDownload(buildLatexProjectZipBlob(doc, latexSource), filename);
    return filename;
  }

  if (format === 'TEX') {
    const filename = `${baseName}.tex`;
    triggerBlobDownload(new Blob([latexSource], { type: 'application/x-tex;charset=utf-8' }), filename);
    return filename;
  }

  if (format === 'DOCX') {
    const filename = `${baseName}.docx`;
    triggerBlobDownload(buildMinimalDocx(doc), filename);
    return filename;
  }

  const filename = `${baseName}.pdf`;
  const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
  const effectiveSource =
    doc.files && doc.files.length > 0 ? resolveProjectSource(doc.files, entryFile) : latexSource;

  const compiled = await runLatexCompilation(effectiveSource, entryFile, doc.files, true);
  if (!compiled.success || !compiled.pdfBase64) {
    throw new Error(compiled.diagnostic?.title || 'LaTeX compilation failed; fix errors before exporting PDF.');
  }

  const binary = atob(compiled.pdfBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), filename);
  return filename;
}
