import { describe, expect, it } from 'vitest';
import { resolveRouteSeo } from './seo';

describe('resolveRouteSeo', () => {
  it('resolves landing, workspace tool routes, and /jobs without falling back to 404 metadata', () => {
    const home = resolveRouteSeo('/');
    expect(home.robots).toContain('index');
    expect(home.canonicalPath).toBe('/');

    const jobs = resolveRouteSeo('/jobs');
    expect(jobs.title).toContain('Job Tracker');
    expect(jobs.canonicalPath).toBe('/jobs');
    expect(jobs.robots).toContain('index');

    const studio = resolveRouteSeo('/resume');
    expect(studio.canonicalPath).toBe('/resume');

    for (const legalPath of ['/about', '/privacy']) {
      const legalSeo = resolveRouteSeo(legalPath);
      expect(legalSeo.canonicalPath).toBe(legalPath);
      expect(legalSeo.robots).toContain('index');
    }
  });

  it('marks auth-only recovery routes noindex and falls back cleanly on unknown URLs', () => {
    const settings = resolveRouteSeo('/settings');
    expect(settings.robots).toBe('noindex, nofollow');

    const notFound = resolveRouteSeo('/totally-nonexistent-page');
    expect(notFound.title).toContain('404');
    expect(notFound.robots).toBe('noindex, nofollow');
    expect(notFound.canonicalPath).toBe('/404');
  });
});
