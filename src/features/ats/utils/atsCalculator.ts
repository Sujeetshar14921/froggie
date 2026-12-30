import { getTemplateMeta } from '@/features/templates/constants/templates';
import type { AtsAnalysis, AtsCheckItem, ResumeFormValues } from '@/features/studio/types/resume';

export interface AtsCalculationContext {
  latexSource?: string;
  templateId?: string;
  supportsPhoto?: boolean;
  hasSyntaxError?: boolean;
}

const ACTION_VERB_REGEX =
  /^(?:architected|automated|built|created|decreased|delivered|designed|developed|drove|engineered|enhanced|established|executed|expanded|headed|implemented|improved|increased|integrated|launched|led|maintained|managed|mentored|migrated|optimized|orchestrated|owned|pioneered|published|reduced|refactored|scaled|shipped|simplified|spearheaded|streamlined|tested|upgraded)\b/i;

const METRIC_REGEX =
  /(?:\b\d+(?:\.\d+)?\s*(?:%|\+)|\b\d+(?:\.\d+)?\s*(?:x|k|m|b|ms|s|hrs?|hours?|days?|users?|reqs?|requests?|clients?|engineers?)\b|\$\s*\d[\d,.]*(?:[kmb])?)/i;

const PLACEHOLDER_PATTERNS = [
  /^your name$/i,
  /^summarize your domain expertise/i,
  /^describe a concrete technical deliverable/i,
  /^explain the architecture solved/i,
  /^start\s*[–-]\s*end$/i,
  /^university \/ institute$/i,
  /^degree & major$/i,
  /^job title \/ role$/i,
  /^company name$/i,
  /^project name$/i,
];

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

function stripLatexToPlainText(rawLatex: string): string {
  return rawLatex
    .replace(/(^|[^\\])%.*$/gm, '$1')
    .replace(/\\(?:documentclass|usepackage|definecolor|colorlet|hypersetup|setlist|geometry|pagenumbering|pagestyle|thispagestyle|setlength|addtolength|newcommand|renewcommand|titleformat|titlespacing)[^\n]*/g, ' ')
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, '$1')
    .replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, '\n')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/[{}~]/g, ' ')
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\\$/g, '$')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function splitBullets(raw: string): string[] {
  return raw
    .split(/\n+|•|▪/)
    .map((line) => line.replace(/^[-*]\s*/, '').trim())
    .filter((line) => line.length >= 6 && !isPlaceholder(line));
}

function extractLatexBullets(uncommentedLatex: string): string[] {
  const bullets: string[] = [];
  const itemMatches = uncommentedLatex.matchAll(/\\(?:item|resumeItem)\b(?:\{([^\n{}]+)\}|([^\n\\]+))/g);
  for (const m of itemMatches) {
    const clean = stripLatexToPlainText((m[1] ?? m[2] ?? '').trim());
    if (clean.length >= 6 && !isPlaceholder(clean)) {
      bullets.push(clean);
    }
  }
  return bullets;
}

/**
 * Evaluates universal ATS resume parameters (0-100) without requiring a Job Description:
 * 1. Contact & Header Reachability (20 pts)
 * 2. ATS-Safe Layout & Parseability (20 pts)
 * 3. Standard Resume Section Coverage (20 pts)
 * 4. Quantified Impact & Action Verbs (20 pts)
 * 5. Readability, Bullet Structure & Length Balance (20 pts)
 */
export function calculateAtsAnalysis(
  data: ResumeFormValues,
  context?: AtsCalculationContext,
): AtsAnalysis {
  const rawLatex = context?.latexSource ?? '';
  const uncommentedLatex = rawLatex.replace(/(^|[^\\])%.*$/gm, '$1');
  const plainFromLatex = uncommentedLatex ? stripLatexToPlainText(uncommentedLatex) : '';

  // 1. Contact & Header Reachability (20 pts)
  const trimmedName = data.personal.fullName.trim();
  const hasAnyName = trimmedName.length > 1;
  const hasRealName = hasAnyName && !/^your name$/i.test(trimmedName);

  const hasEmail =
    /@/.test(data.personal.email) ||
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(uncommentedLatex);

  const hasPhone =
    data.personal.phone.replace(/\D/g, '').length >= 7 ||
    /(?:\+?\d[\d\s\-()]{6,}\d)/.test(plainFromLatex);

  const hasLocationOrLink =
    data.personal.location.trim().length >= 2 ||
    data.links.length > 0 ||
    /linkedin\.com|github\.com|https?:\/\//i.test(uncommentedLatex);

  const contactPoints =
    (hasRealName ? 5 : hasAnyName ? 2 : 0) +
    (hasEmail ? 5 : 0) +
    (hasPhone ? 5 : 0) +
    (hasLocationOrLink ? 5 : 0);

  const missingContactParts: string[] = [];
  if (!hasRealName) missingContactParts.push(hasAnyName ? 'replace "Your Name" placeholder' : 'full name');
  if (!hasEmail) missingContactParts.push('email');
  if (!hasPhone) missingContactParts.push('phone number');
  if (!hasLocationOrLink) missingContactParts.push('location or GitHub/LinkedIn link');

  const contactPassed = contactPoints >= 17;

  // 2. ATS-Safe Layout & Parseability (20 pts)
  const templateMeta = context?.templateId ? getTemplateMeta(context.templateId) : undefined;
  const templateSupportsPhoto = context?.supportsPhoto ?? templateMeta?.supportsPhoto ?? false;
  const hasLatexMultiColumnOrGraphic =
    /\\begin\{(?:minipage|multicols|tabular\*?)\}|\\includegraphics/i.test(uncommentedLatex) ||
    Boolean(context?.templateId && /two-col|photo/i.test(context.templateId)) ||
    templateSupportsPhoto;

  const sectionCommandCount = (
    uncommentedLatex.match(/\\(?:section\*?|cvsection|rSection|begin\{rSection\})\{/g) ?? []
  ).length;
  const populatedFormSectionCount = [
    data.summary.trim().length >= 20,
    data.experience.length > 0,
    data.projects.length > 0,
    Boolean(data.skills.languages || data.skills.frameworks || data.skills.tools),
    data.education.length > 0,
  ].filter(Boolean).length;

  const hasStandardHeadings =
    uncommentedLatex.trim().length > 0
      ? sectionCommandCount >= 3 || populatedFormSectionCount >= 3
      : populatedFormSectionCount >= 3;

  const hasSyntaxError = Boolean(context?.hasSyntaxError);
  const layoutPoints =
    (hasSyntaxError ? 0 : 6) +
    (hasLatexMultiColumnOrGraphic ? 5 : 8) +
    (hasStandardHeadings ? 6 : 2);

  const layoutPassed =
    !hasSyntaxError && !hasLatexMultiColumnOrGraphic && hasStandardHeadings && layoutPoints >= 16;
  const layoutMessage = hasSyntaxError
    ? 'Fix LaTeX syntax errors so ATS parsers can extract text cleanly.'
    : hasLatexMultiColumnOrGraphic
      ? 'Multi-column/photo layout detected — single-column text-only format scores highest in strict ATS.'
      : hasStandardHeadings
        ? 'Single-column text layout with standard section headings parses cleanly across ATS tools.'
        : 'Use standard section headings (Experience, Education, Skills, Projects) for ATS indexing.';

  // 3. Standard Resume Section Coverage (20 pts)
  const hasSummary =
    (data.summary.trim().length >= 25 && !isPlaceholder(data.summary)) ||
    /\\section\*?\{(?:summary|profile|objective)\}/i.test(uncommentedLatex);

  const realExperiences = data.experience.filter(
    (ex) => !isPlaceholder(ex.role) || !isPlaceholder(ex.company) || !isPlaceholder(ex.bullets),
  );
  const realProjects = data.projects.filter(
    (pr) => !isPlaceholder(pr.name) || !isPlaceholder(pr.bullets),
  );
  const hasWorkOrProjects = realExperiences.length > 0 || realProjects.length > 0;

  const hasSkills =
    Boolean(
      data.skills.languages.trim() ||
        data.skills.frameworks.trim() ||
        data.skills.tools.trim(),
    ) || /\\section\*?\{(?:technical\s+)?skills/i.test(uncommentedLatex);

  const hasEducation =
    data.education.some((ed) => !isPlaceholder(ed.school) || !isPlaceholder(ed.degree)) ||
    /\\section\*?\{education\}/i.test(uncommentedLatex);

  const sectionsPoints =
    (hasSummary ? 4 : 1) +
    (hasWorkOrProjects ? 6 : 2) +
    (hasSkills ? 5 : 0) +
    (hasEducation ? 5 : 0);

  const missingSections: string[] = [];
  if (!hasSummary) missingSections.push('Summary');
  if (!hasWorkOrProjects) missingSections.push('Experience/Projects');
  if (!hasSkills) missingSections.push('Skills');
  if (!hasEducation) missingSections.push('Education');
  const sectionsPassed = missingSections.length === 0;

  // 4. Quantified Impact & Action Verbs (20 pts)
  const formBullets = [
    ...data.experience.flatMap((ex) => splitBullets(ex.bullets)),
    ...data.projects.flatMap((pr) => splitBullets(pr.bullets)),
    ...data.achievements.map((a) => `${a.title} ${a.detail}`.trim()).filter(Boolean),
  ];
  const latexBullets = uncommentedLatex ? extractLatexBullets(uncommentedLatex) : [];
  const allBullets = Array.from(new Set([...formBullets, ...latexBullets]));

  const metricBulletCount = allBullets.filter((b) => METRIC_REGEX.test(b)).length;
  const actionVerbCount = allBullets.filter((b) => ACTION_VERB_REGEX.test(b.trim())).length;

  const metricPoints = metricBulletCount >= 2 ? 10 : metricBulletCount === 1 ? 6 : 2;
  const verbPoints = actionVerbCount >= 3 ? 10 : actionVerbCount >= 1 ? 6 : 2;
  const impactPoints = metricPoints + verbPoints;
  const impactPassed = impactPoints >= 16;

  // 5. Bullet Clarity, Dates & Word Count Balance (20 pts)
  const assembledFormText = [
    data.personal.fullName,
    data.personal.headline,
    data.summary,
    ...data.education.map((e) => `${e.school} ${e.degree} ${e.period}`),
    ...data.experience.map((e) => `${e.role} ${e.company} ${e.period} ${e.bullets}`),
    ...data.projects.map((p) => `${p.name} ${p.stack} ${p.bullets}`),
    data.skills.languages,
    data.skills.frameworks,
    data.skills.tools,
    ...data.certifications.map((c) => `${c.name} ${c.issuer}`),
    ...data.achievements.map((a) => `${a.title} ${a.detail}`),
  ]
    .join(' ')
    .trim();

  const textForWordCount =
    plainFromLatex.length > assembledFormText.length ? plainFromLatex : assembledFormText;
  const wordCount = textForWordCount ? textForWordCount.split(/\s+/).filter(Boolean).length : 0;

  const wordCountPoints =
    wordCount >= 140 && wordCount <= 850
      ? 8
      : wordCount >= 90 && wordCount <= 1050
        ? 5
        : 2;

  const bulletStructurePoints = allBullets.length >= 4 ? 6 : allBullets.length >= 2 ? 4 : 1;

  const allDates = [
    ...data.experience.map((e) => e.period),
    ...data.education.map((e) => e.period),
  ];
  const hasClearDates =
    allDates.some((d) => /\b(?:19|20)\d{2}\b|present/i.test(d) && !isPlaceholder(d)) ||
    /\b(?:19|20)\d{2}\b/.test(plainFromLatex);
  const datePoints = hasClearDates ? 6 : 2;

  const structurePoints = wordCountPoints + bulletStructurePoints + datePoints;
  const structurePassed = structurePoints >= 16;

  const checks: AtsCheckItem[] = [
    {
      id: 'contact-header',
      label: 'Contact & Header',
      passed: contactPassed,
      message: contactPassed
        ? 'Name, email, phone, and location/links are present for ATS contact parsing.'
        : `Complete your header: add ${missingContactParts.join(', ')}.`,
      pointsAwarded: contactPoints,
      maxPoints: 20,
    },
    {
      id: 'ats-formatting',
      label: 'ATS-Safe Format',
      passed: layoutPassed,
      message: layoutMessage,
      pointsAwarded: layoutPoints,
      maxPoints: 20,
    },
    {
      id: 'standard-sections',
      label: 'Core Sections',
      passed: sectionsPassed,
      message: sectionsPassed
        ? 'Standard Summary, Experience/Projects, Skills, and Education sections are populated.'
        : `Populate or replace placeholders in: ${missingSections.join(', ')}.`,
      pointsAwarded: sectionsPoints,
      maxPoints: 20,
    },
    {
      id: 'impact-verbs',
      label: 'Impact & Action Verbs',
      passed: impactPassed,
      message: impactPassed
        ? `${metricBulletCount} quantified metrics and ${actionVerbCount} action-verb bullets detected.`
        : `Add measurable numbers/% (found ${metricBulletCount}) and start bullets with strong action verbs (found ${actionVerbCount}).`,
      pointsAwarded: impactPoints,
      maxPoints: 20,
    },
    {
      id: 'length-structure',
      label: 'Readability & Dates',
      passed: structurePassed,
      message: structurePassed
        ? `${wordCount} words across ${allBullets.length} scannable bullets with clear timeline dates.`
        : wordCount < 140
          ? `Resume length is light (${wordCount} words) — aim for 140–850 words, 4+ bullets, and clear year dates.`
          : `Resume has ${wordCount} words and ${allBullets.length} bullets — refine bullet density and timeline dates.`,
      pointsAwarded: structurePoints,
      maxPoints: 20,
    },
  ];

  const score = Math.min(
    100,
    checks.reduce((acc, item) => acc + item.pointsAwarded, 0),
  );

  const weakestCheck = [...checks]
    .filter((c) => !c.passed)
    .sort((a, b) => a.pointsAwarded - b.pointsAwarded)[0];

  const topTip = weakestCheck
    ? weakestCheck.message
    : 'Your resume meets all universal ATS formatting & content parameters!';

  return { score, checks, topTip };
}
