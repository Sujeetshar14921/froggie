import { describe, expect, it } from 'vitest';
import { INITIAL_RESUME_DOCUMENT } from '@/features/studio/constants/initialResume';
import {
  detectTargetRoleFromJd,
  extractPlainTextFromResume,
} from './atsMatcher';

describe('atsMatcher helpers', () => {
  it('extracts target role cleanly from job description text', () => {
    expect(detectTargetRoleFromJd('\n\nSenior Frontend Engineer (React)\n3+ years TS')).toBe(
      'Senior Frontend Engineer (React)',
    );
    expect(detectTargetRoleFromJd('   ')).toBe('Target Role');
  });

  it('builds structured plain text sections from a ResumeDocument', () => {
    const plain = extractPlainTextFromResume(INITIAL_RESUME_DOCUMENT);
    expect(plain).toContain('EXPERIENCE');
    expect(plain).toContain('PROJECTS');
    expect(plain).toContain('SKILLS');
    expect(plain).toContain('EDUCATION');
  });
});
