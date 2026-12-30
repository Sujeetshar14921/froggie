import type { AtsSuggestion } from '@/features/ats/types';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { buildProjectFilesFromResume } from '@/features/studio/utils/latexProject';

export const DEFAULT_JOB_DESCRIPTION = `Software Engineer (Full Stack / Backend)
Build reliable web services, APIs, and scalable data pipelines.
Requirements:
- B.Tech / B.E. in Computer Science or equivalent practical experience
- Experience with TypeScript, Node.js or Go, REST APIs, PostgreSQL, Docker, and CI/CD
- Nice to have: React, Redis, Kubernetes, system design, automated testing`;

export interface UploadedResumeContext {
  fileName: string;
  extractedText: string;
}

const KNOWN_KEYWORDS: Array<{ term: string; synonyms?: string[] }> = [
  { term: 'TypeScript', synonyms: ['TS'] },
  { term: 'JavaScript', synonyms: ['JS', 'ES6'] },
  { term: 'React', synonyms: ['React.js', 'ReactJS'] },
  { term: 'Next.js', synonyms: ['NextJS'] },
  { term: 'Tailwind CSS', synonyms: ['Tailwind'] },
  { term: 'Redux', synonyms: ['Redux Toolkit', 'RTK'] },
  { term: 'Node.js', synonyms: ['NodeJS', 'Node'] },
  { term: 'Express', synonyms: ['Express.js'] },
  { term: 'Go', synonyms: ['Golang'] },
  { term: 'Python' },
  { term: 'Java' },
  { term: 'C++' },
  { term: 'Rust' },
  { term: 'SQL', synonyms: ['PostgreSQL', 'MySQL'] },
  { term: 'PostgreSQL', synonyms: ['Postgres', 'SQL'] },
  { term: 'Supabase' },
  { term: 'MongoDB' },
  { term: 'Redis' },
  { term: 'REST APIs', synonyms: ['REST API', 'RESTful', 'HTTP APIs', 'APIs'] },
  { term: 'GraphQL' },
  { term: 'gRPC' },
  { term: 'OpenAPI', synonyms: ['Swagger'] },
  { term: 'Docker', synonyms: ['Containerized', 'Containers'] },
  { term: 'Kubernetes', synonyms: ['K8s'] },
  { term: 'AWS', synonyms: ['Amazon Web Services'] },
  { term: 'GCP', synonyms: ['Google Cloud'] },
  { term: 'Terraform' },
  { term: 'CI/CD', synonyms: ['GitHub Actions', 'GitLab CI', 'Jenkins'] },
  { term: 'Distributed systems', synonyms: ['Raft', 'microservices', 'distributed'] },
  { term: 'Microservices', synonyms: ['Microservice'] },
  { term: 'Kafka' },
  { term: 'Linux' },
  { term: 'Git' },
  { term: 'System Design', synonyms: ['Architecture', 'Scalability'] },
  { term: 'Playwright', synonyms: ['Cypress', 'Jest', 'Testing'] },
  { term: 'AI', synonyms: ['LLM', 'Groq', 'OpenAI', 'Gemini', 'Machine Learning'] },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(corpus: string, term: string, synonyms: string[] = []): boolean {
  const candidates = [term, ...synonyms];
  return candidates.some((word) => {
    const clean = word.trim();
    if (!clean) return false;
    const pattern = new RegExp(
      `(?<![A-Za-z0-9])${escapeRegex(clean)}(?![A-Za-z0-9])`,
      'i',
    );
    return pattern.test(corpus);
  });
}

export function extractPlainTextFromResume(doc: ResumeDocument): string {
  const { personal, links, summary, experience, projects, skills, education, certifications, achievements, custom } =
    doc.data;
  const lines: string[] = [
    personal.fullName.toUpperCase() || 'UNTITLED CANDIDATE',
    personal.headline,
    [personal.email, personal.phone, personal.location].filter(Boolean).join(' | '),
    links.map((l) => `${l.label}: ${l.url}`).join(' | '),
    '',
    'SUMMARY',
    summary,
    '',
    'EXPERIENCE',
    ...experience.flatMap((exp) => [
      `${exp.role} — ${exp.company} (${exp.period})`,
      ...exp.bullets
        .split('\n')
        .map((b) => b.trim())
        .filter(Boolean)
        .map((b) => `• ${b}`),
    ]),
    '',
    'PROJECTS',
    ...projects.flatMap((proj) => [
      `${proj.name} [${proj.stack}] ${proj.link}`,
      ...proj.bullets
        .split('\n')
        .map((b) => b.trim())
        .filter(Boolean)
        .map((b) => `• ${b}`),
    ]),
    '',
    'SKILLS',
    `Languages: ${skills.languages}`,
    `Frameworks: ${skills.frameworks}`,
    `Tools: ${skills.tools}`,
    '',
    'EDUCATION',
    ...education.map((edu) => `${edu.school} — ${edu.degree} (${edu.period}) ${edu.gpa}`),
  ];

  if (certifications.length > 0) {
    lines.push('', 'CERTIFICATIONS', ...certifications.map((c) => `${c.name} (${c.issuer}, ${c.year})`));
  }
  if (achievements.length > 0) {
    lines.push('', 'ACHIEVEMENTS', ...achievements.map((a) => `${a.title}: ${a.detail}`));
  }
  if (custom.length > 0) {
    for (const c of custom) {
      lines.push('', c.heading.toUpperCase(), c.items);
    }
  }

  return lines.filter((line) => line !== undefined).join('\n').trim();
}

export function detectJdSkillsCount(jobDescription: string): number {
  if (!jobDescription.trim()) return 0;
  return KNOWN_KEYWORDS.filter((entry) =>
    containsTerm(jobDescription, entry.term, entry.synonyms),
  ).length;
}

export function detectTargetRoleFromJd(jobDescription: string): string {
  const firstLine = jobDescription
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 3);
  if (!firstLine) return 'Target Role';
  return firstLine.slice(0, 68);
}

export function applySuggestionToResume(
  doc: ResumeDocument,
  suggestion: AtsSuggestion,
): ResumeDocument {
  const next = structuredClone(doc);
  const beforeTrimmed = suggestion.beforeText.trim();
  const afterTrimmed = suggestion.afterText.trim();

  if (suggestion.targetSection === 'summary') {
    if (afterTrimmed) {
      next.data.summary =
        beforeTrimmed && next.data.summary.includes(beforeTrimmed)
          ? next.data.summary.replace(beforeTrimmed, afterTrimmed)
          : afterTrimmed;
    }
  } else if (suggestion.targetSection === 'experience' && next.data.experience.length > 0) {
    let applied = false;
    if (beforeTrimmed && afterTrimmed) {
      for (const exp of next.data.experience) {
        if (exp.bullets.includes(beforeTrimmed)) {
          exp.bullets = exp.bullets.replace(beforeTrimmed, afterTrimmed);
          applied = true;
          break;
        }
      }
    }
    if (!applied && afterTrimmed && !containsTerm(next.data.experience[0].bullets, suggestion.highlightTerm)) {
      const existing = next.data.experience[0].bullets.trim();
      next.data.experience[0].bullets = existing ? `${existing}\n${afterTrimmed}` : afterTrimmed;
    }
  } else if (suggestion.targetSection === 'projects' && next.data.projects.length > 0) {
    let applied = false;
    if (beforeTrimmed && afterTrimmed) {
      for (const proj of next.data.projects) {
        if (proj.bullets.includes(beforeTrimmed)) {
          proj.bullets = proj.bullets.replace(beforeTrimmed, afterTrimmed);
          applied = true;
          break;
        }
      }
    }
    if (!applied && afterTrimmed) {
      const existing = next.data.projects[0].bullets.trim();
      next.data.projects[0].bullets = existing ? `${existing}\n${afterTrimmed}` : afterTrimmed;
    }
  } else {
    const skillName = suggestion.highlightTerm.trim();
    if (
      skillName &&
      !containsTerm(next.data.skills.tools, skillName) &&
      !containsTerm(next.data.skills.frameworks, skillName) &&
      !containsTerm(next.data.skills.languages, skillName)
    ) {
      next.data.skills.tools = next.data.skills.tools.trim()
        ? `${next.data.skills.tools.trim()}, ${skillName}`
        : skillName;
    }
  }

  const built = buildProjectFilesFromResume(next);
  return {
    ...next,
    folders: built.folders,
    files: built.files,
    updatedAt: new Date().toISOString(),
  };
}
