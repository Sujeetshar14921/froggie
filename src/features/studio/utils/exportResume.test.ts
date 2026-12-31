import { describe, expect, it } from 'vitest';
import { createBlankResumeDocument } from '@/features/studio/constants/initialResume';
import { buildLatexProjectZipBlob } from './exportResume';

describe('buildLatexProjectZipBlob', () => {
  it('bundles multi-file LaTeX sources with standard ZIP headers', async () => {
    const doc = createBlankResumeDocument({
      title: 'AdSense Ready Resume',
      entryFile: 'main.tex',
    });
    doc.files = [
      { path: '/main.tex', content: '\\documentclass{article}\r\n\\input{sections/bio}\n' },
      { path: 'sections\\bio.tex', content: 'Hello Froggie' },
    ];

    const blob = buildLatexProjectZipBlob(doc);
    expect(blob.type).toBe('application/zip');

    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('main.tex');
    expect(text).toContain('sections/bio.tex');
    expect(text).toContain('Hello Froggie');
  });

  it('falls back to entryFile and fallbackLatex when project files are empty', async () => {
    const doc = createBlankResumeDocument({ entryFile: 'resume.tex' });
    doc.files = [];

    const blob = buildLatexProjectZipBlob(doc, '\\section{Summary}\nReady.');
    const text = await blob.text();

    expect(text).toContain('resume.tex');
    expect(text).toContain('\\section{Summary}');
  });
});
