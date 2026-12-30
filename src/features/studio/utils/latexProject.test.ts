import { describe, expect, it } from 'vitest';
import { resolveBuiltInTemplateDocumentKind } from './documentKind';
import {
  insertInputIntoMain,
  normalizeProjectPath,
  removeInputFromMain,
  resolveDocumentKindFromEntryFile,
  updateIncludeGraphicsInLatex,
  updateInputInMain,
} from './latexProject';

describe('latexProject utilities', () => {
  it('normalizes project relative paths cleanly across Windows/POSIX slashes', () => {
    expect(normalizeProjectPath('.\\sections//experience.tex')).toBe('sections/experience.tex');
    expect(normalizeProjectPath('/assets/avatar.png')).toBe('assets/avatar.png');
  });

  it('infers document kind strictly from entry filenames', () => {
    expect(resolveDocumentKindFromEntryFile('resume.tex')).toBe('resume');
    expect(resolveDocumentKindFromEntryFile('cover-letter.tex')).toBe('cover-letter');
    expect(resolveDocumentKindFromEntryFile('certificate.tex')).toBe('certificate');
  });

  it('inserts, renames, and removes \\input directives cleanly before \\end{document}', () => {
    const starter = '\\begin{document}\n\\input{sections/summary}\n\\end{document}';
    const inserted = insertInputIntoMain(starter, 'sections/skills.tex');
    expect(inserted).toContain('\\input{sections/skills}');
    expect(inserted.indexOf('\\input{sections/skills}')).toBeLessThan(
      inserted.indexOf('\\end{document}'),
    );

    const renamed = updateInputInMain(inserted, 'sections/skills.tex', 'sections/tech_skills.tex');
    expect(renamed).toContain('\\input{sections/tech_skills}');
    expect(renamed).not.toContain('\\input{sections/skills}');

    const removed = removeInputFromMain(renamed, 'sections/tech_skills.tex');
    expect(removed).not.toContain('\\input{sections/tech_skills}');
  });

  it('rewrites \\includegraphics directives when an uploaded image asset is renamed', () => {
    const tex = '\\includegraphics[width=2cm]{assets/photo.png}';
    expect(updateIncludeGraphicsInLatex(tex, 'assets/photo.png', 'assets/avatar.jpg')).toBe(
      '\\includegraphics[width=2cm]{assets/avatar.jpg}',
    );
  });

  it('infers documentKind for directly DB-inserted templates across plural categories and TeX macros', () => {
    expect(
      resolveBuiltInTemplateDocumentKind({
        id: 'my-book-1',
        category: 'Books',
        documentKind: 'resume',
        entryFile: 'main.tex',
      }),
    ).toBe('book');

    expect(
      resolveBuiltInTemplateDocumentKind({
        id: 'custom-slides',
        category: 'Engineering',
        documentKind: 'resume',
        texSource: '\\documentclass{beamer}\\begin{document}\\begin{frame}Slide\\end{frame}\\end{document}',
      }),
    ).toBe('presentation');

    expect(
      resolveBuiltInTemplateDocumentKind({
        id: 'award-2026',
        category: 'Certificates',
        documentKind: 'document',
      }),
    ).toBe('certificate');
  });
});
