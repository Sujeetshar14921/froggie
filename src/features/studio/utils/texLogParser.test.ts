import { describe, expect, it } from 'vitest';
import { parseTexCompileLogs } from './texLogParser';

describe('parseTexCompileLogs', () => {
  it('extracts Tectonic file/line errors and typography hbox notices accurately', () => {
    const files = [
      { path: 'resume.tex', content: '\\documentclass{article}\n\\input{sections/experience}\n' },
      { path: 'sections/experience.tex', content: '\\section{Experience}\n\\badMacro\n' },
    ];
    const compileLog = [
      'error: ./sections/experience.tex:2: Undefined control sequence.',
      'Overfull \\hbox (12.4pt too wide) in paragraph at lines 2--3',
    ].join('\n');

    const parsed = parseTexCompileLogs({
      compileLog,
      issues: [],
      globalDiagnostic: null,
      activeFilePath: 'resume.tex',
      files,
      entryFile: 'resume.tex',
    });

    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].filePath).toBe('sections/experience.tex');
    expect(parsed.errors[0].line).toBe(2);
    expect(parsed.errors[0].title).toContain('Undefined control sequence');

    expect(parsed.infos).toHaveLength(1);
    expect(parsed.infos[0].level).toBe('info');
    expect(parsed.infos[0].title).toContain('Overfull \\hbox');
  });
});
