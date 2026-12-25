import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankResumeDocument } from '../../constants/initialResume';
import {
  getTemplateMeta,
  getTemplateStyleFlags,
  resolveTemplateDocumentKind,
} from '../../constants/templates';
import type { ServerTemplateItem, TemplateMeta } from '../../types/resume';
import { parseLatexToResumeDocument } from '../../utils/latexGenerator';
import { DEFAULT_ENTRY_FILE, resolveProjectSource } from '../../utils/latexProject';
import { A4_HEIGHT_PT, A4_WIDTH_PT } from '../../utils/resumeLayout';
import { parseCoverLetterSource } from '../resume/CoverLetterPreviewSheet';

const SAMPLE_PERSONAS = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@email.com', github: 'github.com/aaravsharma' },
  { name: 'Priya Nair', email: 'priya.nair@email.com', github: 'github.com/priyanair' },
  { name: 'Rohan Verma', email: 'rohan.verma@email.com', github: 'github.com/rohanverma' },
  { name: 'Ananya Iyer', email: 'ananya.iyer@email.com', github: 'github.com/ananyaiyer' },
  { name: 'Kabir Mehta', email: 'kabir.mehta@email.com', github: 'github.com/kabirmehta' },
  { name: 'Neha Kulkarni', email: 'neha.kulkarni@email.com', github: 'github.com/nehakulkarni' },
];

function pickSamplePersona(templateId: string) {
  let hash = 0;
  for (let i = 0; i < templateId.length; i += 1) {
    hash = (hash * 31 + templateId.charCodeAt(i)) >>> 0;
  }
  return SAMPLE_PERSONAS[hash % SAMPLE_PERSONAS.length];
}

function PortraitIllustration({
  accent,
  secondary,
  shape = 'circle',
  onDark = false,
}: {
  accent: string;
  secondary?: string;
  shape?: 'circle' | 'rounded';
  onDark?: boolean;
}) {
  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';
  return (
    <div
      className={`w-16 h-16 shrink-0 ${shapeClass} border-2 overflow-hidden flex items-end justify-center`}
      style={{
        borderColor: onDark ? 'rgba(255,255,255,0.9)' : accent,
        background: onDark
          ? 'linear-gradient(145deg, rgba(255,255,255,0.28), rgba(255,255,255,0.08))'
          : `linear-gradient(145deg, ${secondary || `${accent}18`}, ${accent}28)`,
      }}
    >
      <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
        <circle
          cx="32"
          cy="23"
          r="11"
          fill={onDark ? 'rgba(255,255,255,0.92)' : accent}
          fillOpacity={onDark ? 1 : 0.88}
        />
        <path
          d="M12 58c0-11 9-18 20-18s20 7 20 18"
          fill={onDark ? 'rgba(255,255,255,0.88)' : accent}
          fillOpacity={onDark ? 0.95 : 0.78}
        />
      </svg>
    </div>
  );
}

interface TemplateLivePreviewProps {
  tpl: ServerTemplateItem;
}

export const TemplateLivePreview = memo(function TemplateLivePreview({
  tpl,
}: TemplateLivePreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState<number>(300);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const syncWidth = () => {
      if (node.clientWidth > 0) setHostWidth(node.clientWidth);
    };
    syncWidth();
    const obs = new ResizeObserver(syncWidth);
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const scale = Math.max(0.24, hostWidth / A4_WIDTH_PT);

  const meta = useMemo<TemplateMeta>(() => {
    const base = getTemplateMeta(tpl.id);
    const accentHex = tpl.accentHex || base.accentHex || '#171D16';
    return {
      ...base,
      id: tpl.id,
      name: tpl.name || base.name,
      entryFile: tpl.entryFile || base.entryFile,
      accentHex,
      secondaryHex: tpl.secondaryHex ?? base.secondaryHex,
      supportsPhoto: Boolean(tpl.supportsPhoto ?? base.supportsPhoto),
      hasColor: Boolean(accentHex !== '#171D16'),
    };
  }, [tpl]);

  const flags = getTemplateStyleFlags(tpl.id, meta);
  const docKind = resolveTemplateDocumentKind(tpl);
  const accent = meta.accentHex || '#171D16';
  const secondary = meta.secondaryHex || `${accent}14`;
  const fontFamily = flags.isSerif
    ? 'Georgia, Cambria, "Times New Roman", serif'
    : 'Inter, ui-sans-serif, system-ui, sans-serif';

  const persona = useMemo(() => pickSamplePersona(tpl.id), [tpl.id]);

  const resolvedSource = useMemo(() => {
    if (Array.isArray(tpl.files) && tpl.files.length > 0) {
      return resolveProjectSource(tpl.files, tpl.entryFile || DEFAULT_ENTRY_FILE);
    }
    return tpl.texSource ?? '';
  }, [tpl.files, tpl.entryFile, tpl.texSource]);

  const sampleDoc = useMemo(() => {
    const blank = createBlankResumeDocument({
      id: `preview-${tpl.id}`,
      title: tpl.name,
      template: tpl.id,
      entryFile: tpl.entryFile || DEFAULT_ENTRY_FILE,
      fullName: persona.name,
      email: persona.email,
    });
    if (docKind !== 'resume' || !resolvedSource.trim()) {
      return blank;
    }
    const parsed = parseLatexToResumeDocument(resolvedSource, blank);
    const rawName = parsed.data.personal.fullName.trim();
    const isPlaceholderName = !rawName || /^your\s+name$/i.test(rawName);
    const rawEmail = parsed.data.personal.email.trim();
    const isPlaceholderEmail = !rawEmail || rawEmail === 'you@example.com';

    return {
      ...parsed,
      data: {
        ...parsed.data,
        personal: {
          ...parsed.data.personal,
          fullName: isPlaceholderName ? persona.name : rawName,
          email: isPlaceholderEmail ? persona.email : rawEmail,
          phone: parsed.data.personal.phone || '+91-98765-43210',
          location: parsed.data.personal.location || 'Bengaluru, India',
        },
        links:
          parsed.data.links.length > 0
            ? parsed.data.links
            : [{ label: persona.github, url: `https://${persona.github}` }],
      },
    };
  }, [docKind, persona, resolvedSource, tpl.entryFile, tpl.id, tpl.name]);

  const coverLetterParsed = useMemo(() => {
    if (docKind !== 'cover-letter') return null;
    const cl = parseCoverLetterSource(resolvedSource, sampleDoc.data);
    const headlineMatch = resolvedSource.match(/\\small\s+([^}\n]+)/);
    const rawHeadline = headlineMatch
      ? headlineMatch[1].replace(/\\&/g, '&').replace(/\\textbar\{\}/g, '|').trim()
      : '';
    return {
      ...cl,
      senderName: /^your\s+name$/i.test(cl.senderName) ? persona.name : cl.senderName,
      senderRole: rawHeadline || cl.senderRole || 'Software Engineer',
      contactItems: [persona.email, '+91-98765-43210', 'Bengaluru, India'],
      signature: /^your\s+name$/i.test(cl.signature) ? persona.name : cl.signature,
    };
  }, [docKind, persona.email, persona.name, resolvedSource, sampleDoc.data]);

  const contactJoined = [
    sampleDoc.data.personal.email,
    sampleDoc.data.personal.phone,
    sampleDoc.data.personal.location,
    sampleDoc.data.links[0]?.label,
  ]
    .filter(Boolean)
    .join('  •  ');

  const renderResumeSectionHeading = (title: string, onDark = false) => (
    <h4
      className={
        flags.isCompact
          ? 'text-[9.5px] font-bold uppercase tracking-wider pb-[2px] mb-[4px] border-b'
          : tpl.id === 'finance-consulting'
            ? 'text-[10.5px] font-bold uppercase tracking-wider pb-[3px] mb-[5px] border-b-2'
            : 'text-[10.5px] font-bold uppercase tracking-wider pb-[3px] mb-[5px] border-b'
      }
      style={{
        color: onDark ? '#FFFFFF' : accent,
        borderColor: onDark ? 'rgba(255,255,255,0.32)' : `${accent}45`,
      }}
    >
      {title}
    </h4>
  );

  const renderResumeCanvas = () => {
    const { personal, summary, experience, projects, skills, education, custom } = sampleDoc.data;

    if (flags.isTwoColLayout) {
      return (
        <div className="grid h-full grid-cols-12">
          <aside
            className="col-span-4 px-5 py-6 flex flex-col gap-4"
            style={{
              backgroundColor: flags.isDarkSidebar ? accent : secondary,
              color: flags.isDarkSidebar ? '#FFFFFF' : '#0F172A',
              borderRight: !flags.isDarkSidebar ? `1px solid ${accent}28` : undefined,
            }}
          >
            {meta.supportsPhoto ? (
              <div className="flex justify-center pt-1">
                <PortraitIllustration
                  accent={accent}
                  secondary="#FFFFFF"
                  onDark={flags.isDarkSidebar}
                />
              </div>
            ) : null}

            <div className="text-[8.5px] leading-[1.45] flex flex-col gap-1">
              {renderResumeSectionHeading('Contact', flags.isDarkSidebar)}
              <span className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-600'}>
                {personal.email}
              </span>
              <span className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-600'}>
                {personal.phone}
              </span>
              <span className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-600'}>
                {personal.location}
              </span>
              {sampleDoc.data.links[0] ? (
                <span className={flags.isDarkSidebar ? 'text-white/85' : 'text-slate-600'}>
                  {sampleDoc.data.links[0].label}
                </span>
              ) : null}
            </div>

            {skills.languages || skills.frameworks || skills.tools ? (
              <div className="text-[8.8px] leading-[1.42] space-y-1">
                {renderResumeSectionHeading('Technical Skills', flags.isDarkSidebar)}
                {skills.languages ? (
                  <p className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-700'}>
                    <strong>Languages:</strong> {skills.languages}
                  </p>
                ) : null}
                {skills.frameworks ? (
                  <p className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-700'}>
                    <strong>Frameworks:</strong> {skills.frameworks}
                  </p>
                ) : null}
                {skills.tools ? (
                  <p className={flags.isDarkSidebar ? 'text-white/90' : 'text-slate-700'}>
                    <strong>Tools:</strong> {skills.tools}
                  </p>
                ) : null}
              </div>
            ) : null}

            {education.length > 0 ? (
              <div className="text-[8.8px] leading-[1.4]">
                {renderResumeSectionHeading('Education', flags.isDarkSidebar)}
                {education.slice(0, 2).map((edu, idx) => (
                  <div key={idx} className="mb-1.5">
                    <div className="font-semibold">{edu.school}</div>
                    <div className={flags.isDarkSidebar ? 'text-white/85' : 'text-slate-600'}>
                      {edu.degree}
                    </div>
                    <div className={flags.isDarkSidebar ? 'text-white/75' : 'text-slate-500'}>
                      {edu.period}
                      {edu.gpa ? ` • ${edu.gpa}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </aside>

          <main className="col-span-8 px-6 py-6 flex flex-col gap-3.5">
            <header className="pb-2.5 border-b-2" style={{ borderColor: `${accent}45` }}>
              <h3 className="text-[20px] font-bold tracking-tight leading-tight" style={{ color: accent }}>
                {personal.fullName}
              </h3>
              {personal.headline ? (
                <p className="text-[10px] text-slate-600 mt-0.5">{personal.headline}</p>
              ) : null}
            </header>

            {summary ? (
              <div>
                {renderResumeSectionHeading('Summary')}
                <p className="text-[9.5px] leading-[1.42] text-slate-700">{summary}</p>
              </div>
            ) : null}

            {experience.length > 0 ? (
              <div>
                {renderResumeSectionHeading('Experience')}
                {experience.slice(0, 2).map((exp, idx) => (
                  <div key={idx} className="mb-2.5">
                    <div className="flex justify-between font-semibold text-[9.5px] gap-2">
                      <span>
                        {exp.role}
                        {exp.company ? ` — ${exp.company}` : ''}
                      </span>
                      <span className="font-normal text-slate-500 shrink-0">{exp.period}</span>
                    </div>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[9px] leading-[1.38] text-slate-700">
                      {exp.bullets
                        .split('\n')
                        .map((b) => b.trim())
                        .filter(Boolean)
                        .slice(0, 3)
                        .map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}

            {projects.length > 0 ? (
              <div>
                {renderResumeSectionHeading('Projects')}
                {projects.slice(0, 2).map((proj, idx) => (
                  <div key={idx} className="mb-2">
                    <div className="flex justify-between font-semibold text-[9.5px] gap-2">
                      <span>{proj.name}</span>
                      <span className="font-normal text-slate-500 shrink-0">{proj.stack}</span>
                    </div>
                    {proj.bullets ? (
                      <p className="text-[9px] leading-[1.38] text-slate-700 mt-0.5">
                        {proj.bullets}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {custom.slice(0, 1).map((c) => (
              <div key={c.id}>
                {renderResumeSectionHeading(c.heading)}
                <p className="text-[9px] leading-[1.38] text-slate-700 whitespace-pre-line">
                  {c.items}
                </p>
              </div>
            ))}
          </main>
        </div>
      );
    }

    const isFullBleedSingle =
      flags.isHeaderBanner || flags.isPlum || flags.isSlatePhoto || flags.isEmeraldStripe;

    return (
      <div className="w-full h-full flex flex-col">
        {flags.isHeaderBanner ? (
          <header
            className="px-9 py-5 text-white flex items-center justify-between gap-4 shrink-0"
            style={{ backgroundColor: accent }}
          >
            <div className="min-w-0">
              <h3 className="text-[20px] font-bold tracking-tight leading-tight">
                {personal.fullName}
              </h3>
              {personal.headline ? (
                <p className="text-[10px] text-white/90 mt-1">{personal.headline}</p>
              ) : null}
              <p className="text-[8.8px] text-white/85 mt-1.5">{contactJoined}</p>
            </div>
            {meta.supportsPhoto ? (
              <PortraitIllustration accent={accent} onDark />
            ) : null}
          </header>
        ) : flags.isPlum || flags.isSlatePhoto ? (
          <header
            className="px-9 py-5 border-b flex items-center justify-between gap-4 shrink-0"
            style={{
              backgroundColor: secondary,
              borderColor: `${accent}40`,
              borderLeft: flags.isPlum ? `5px solid ${accent}` : undefined,
            }}
          >
            <div className="min-w-0">
              <h3 className="text-[19.5px] font-bold tracking-tight leading-tight" style={{ color: accent }}>
                {personal.fullName}
              </h3>
              {personal.headline ? (
                <p className="text-[10px] text-slate-600 mt-1">{personal.headline}</p>
              ) : null}
              <p className="text-[8.8px] text-slate-500 mt-1.5">{contactJoined}</p>
            </div>
            {meta.supportsPhoto ? (
              <PortraitIllustration
                accent={accent}
                secondary="#FFFFFF"
                shape={flags.isPlum ? 'rounded' : 'circle'}
              />
            ) : null}
          </header>
        ) : flags.isEmeraldStripe ? (
          <div className="w-full shrink-0">
            <div className="h-[9px] w-full" style={{ backgroundColor: accent }} />
            <header
              className="px-9 pt-4 pb-3.5 border-b"
              style={{ backgroundColor: secondary, borderColor: `${accent}35` }}
            >
              <h3 className="text-[19.5px] font-bold tracking-tight leading-tight" style={{ color: accent }}>
                {personal.fullName}
              </h3>
              {personal.headline ? (
                <p className="text-[10px] text-slate-700 mt-0.5">{personal.headline}</p>
              ) : null}
              <p className="text-[8.8px] text-slate-600 mt-1">{contactJoined}</p>
            </header>
          </div>
        ) : (
          <div className={flags.isCompact ? 'px-7 pt-6' : 'px-9 pt-8'}>
            <header
              className={[
                'pb-2.5 mb-1',
                tpl.id === 'finance-consulting' ? 'border-b-2' : 'border-b',
                flags.isMinimal || tpl.id === 'fresher-clean'
                  ? 'text-left p-3 rounded-[4px]'
                  : 'text-center',
              ].join(' ')}
              style={{
                borderColor: tpl.id === 'finance-consulting' ? accent : `${accent}45`,
                backgroundColor:
                  tpl.id === 'minimal' || tpl.id === 'fresher-clean' ? secondary : undefined,
              }}
            >
              <h3
                className={flags.isCompact ? 'text-[17px] font-bold' : 'text-[19.5px] font-bold'}
                style={{ color: accent }}
              >
                {personal.fullName}
              </h3>
              {personal.headline ? (
                <p className="text-[10px] text-slate-600 mt-0.5">{personal.headline}</p>
              ) : null}
              <p className="text-[8.8px] text-slate-500 mt-1">{contactJoined}</p>
            </header>
          </div>
        )}

        <div
          className="flex-1 flex flex-col gap-3"
          style={{
            padding: isFullBleedSingle
              ? '18px 36px 28px'
              : flags.isCompact
                ? '12px 28px 24px'
                : '14px 36px 28px',
          }}
        >
          {summary ? (
            <div>
              {renderResumeSectionHeading('Summary')}
              <p className="text-[9.5px] leading-[1.42] text-slate-700">{summary}</p>
            </div>
          ) : null}

          {experience.length > 0 ? (
            <div>
              {renderResumeSectionHeading('Experience')}
              {experience.slice(0, 2).map((exp, idx) => (
                <div key={idx} className="mb-2">
                  <div className="flex justify-between font-semibold text-[9.5px] gap-2">
                    <span>
                      {exp.role}
                      {exp.company ? ` — ${exp.company}` : ''}
                    </span>
                    <span className="font-normal text-slate-500 shrink-0">{exp.period}</span>
                  </div>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[9px] leading-[1.38] text-slate-700">
                    {exp.bullets
                      .split('\n')
                      .map((b) => b.trim())
                      .filter(Boolean)
                      .slice(0, 3)
                      .map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}

          {projects.length > 0 ? (
            <div>
              {renderResumeSectionHeading('Projects')}
              {projects.slice(0, 2).map((proj, idx) => (
                <div key={idx}>
                  <div className="flex justify-between font-semibold text-[9.5px] gap-2">
                    <span>{proj.name}</span>
                    <span className="font-normal text-slate-500 shrink-0">{proj.stack}</span>
                  </div>
                  {proj.bullets ? (
                    <p className="text-[9px] leading-[1.38] text-slate-700 mt-0.5">
                      {proj.bullets}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {skills.languages || skills.frameworks || skills.tools ? (
            <div>
              {renderResumeSectionHeading('Technical Skills')}
              <div className="text-[9px] leading-[1.42] text-slate-700 space-y-0.5">
                {skills.languages ? (
                  <div>
                    <strong>Languages:</strong> {skills.languages}
                  </div>
                ) : null}
                {skills.frameworks ? (
                  <div>
                    <strong>Frameworks:</strong> {skills.frameworks}
                  </div>
                ) : null}
                {skills.tools ? (
                  <div>
                    <strong>Tools:</strong> {skills.tools}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {education.length > 0 ? (
            <div>
              {renderResumeSectionHeading('Education')}
              {education.slice(0, 1).map((edu, idx) => (
                <div key={idx}>
                  <div className="flex justify-between font-semibold text-[9.5px] gap-2">
                    <span>{edu.school}</span>
                    <span className="font-normal text-slate-500 shrink-0">{edu.period}</span>
                  </div>
                  <div className="flex justify-between text-[9px] text-slate-600 mt-0.5">
                    <span>{edu.degree}</span>
                    {edu.gpa ? <span>CGPA: {edu.gpa}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {custom.slice(0, 1).map((c) => (
            <div key={c.id}>
              {renderResumeSectionHeading(c.heading)}
              <p className="text-[9px] leading-[1.38] text-slate-700 whitespace-pre-line">
                {c.items}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderCoverLetterCanvas = () => {
    const cl = coverLetterParsed;
    if (!cl) return null;

    const renderBody = () => (
      <div className="flex flex-col gap-3.5 text-[11pt] leading-[1.58] text-slate-800">
        {cl.recipientLines.length > 0 ? (
          <div className="text-[9.8pt] text-slate-500 leading-snug border-b border-slate-100 pb-3">
            {cl.recipientLines.map((line, i) => (
              <div key={i} className={i === 0 ? 'font-semibold text-slate-700' : ''}>
                {line}
              </div>
            ))}
          </div>
        ) : null}

        <p
          className="font-semibold text-slate-900"
          style={{ color: accent !== '#171D16' ? accent : undefined }}
        >
          {cl.salutation}
        </p>

        {cl.paragraphs.map((p, idx) => (
          <p key={idx} className="text-slate-700">
            {p}
          </p>
        ))}

        <div className="pt-4">
          <p className="text-slate-700">{cl.closing}</p>
          <p className="mt-3 font-bold text-[11.5pt]" style={{ color: accent }}>
            {cl.signature}
          </p>
        </div>
      </div>
    );

    if (flags.isTwoColLayout) {
      return (
        <div className="grid grid-cols-12 h-full">
          <aside
            className="col-span-4 p-8 flex flex-col gap-5"
            style={{
              backgroundColor: flags.isDarkSidebar ? accent : secondary,
              color: flags.isDarkSidebar ? '#FFFFFF' : '#0F172A',
              borderRight: !flags.isDarkSidebar ? `1px solid ${accent}25` : undefined,
            }}
          >
            {meta.supportsPhoto ? (
              <div className="flex justify-center pt-1">
                <PortraitIllustration
                  accent={accent}
                  secondary="#FFFFFF"
                  onDark={flags.isDarkSidebar}
                />
              </div>
            ) : null}
            <div>
              <h3 className="text-[16pt] font-bold leading-tight">{cl.senderName}</h3>
              <p
                className="mt-1 text-[9.5pt]"
                style={{ color: flags.isDarkSidebar ? 'rgba(255,255,255,0.85)' : accent }}
              >
                {cl.senderRole}
              </p>
            </div>
            <div
              className="border-t pt-4 space-y-2 text-[9pt]"
              style={{
                borderColor: flags.isDarkSidebar ? 'rgba(255,255,255,0.2)' : `${accent}25`,
              }}
            >
              <div className="text-[8pt] font-bold uppercase tracking-wider opacity-75">
                Contact
              </div>
              {cl.contactItems.map((c, idx) => (
                <div key={idx} className="break-all opacity-90">
                  {c}
                </div>
              ))}
            </div>
          </aside>
          <main className="col-span-8 p-10">{renderBody()}</main>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full">
        {flags.isEmeraldStripe ? (
          <div className="h-2.5 w-full shrink-0" style={{ backgroundColor: accent }} />
        ) : null}

        {flags.isHeaderBanner ? (
          <header
            className="px-11 py-8 text-white flex items-center justify-between gap-6"
            style={{ backgroundColor: accent }}
          >
            <div className="min-w-0">
              <h3 className="text-[20pt] font-bold leading-tight">{cl.senderName}</h3>
              <p className="text-[10.5pt] text-white/85 mt-1">{cl.senderRole}</p>
              <p className="text-[9pt] text-white/80 mt-2">{cl.contactItems.join('  •  ')}</p>
            </div>
            {meta.supportsPhoto ? <PortraitIllustration accent={accent} onDark /> : null}
          </header>
        ) : (
          <header
            className="px-11 pt-9 pb-5 border-b flex items-center justify-between gap-6"
            style={{
              backgroundColor: flags.isPlum ? secondary : undefined,
              borderColor: accent !== '#171D16' ? `${accent}45` : '#CBD5E1',
            }}
          >
            <div className="min-w-0">
              <h3 className="text-[20pt] font-bold leading-tight" style={{ color: accent }}>
                {cl.senderName}
              </h3>
              <p className="text-[10.5pt] text-slate-600 mt-0.5">{cl.senderRole}</p>
              <p className="text-[9pt] text-slate-500 mt-2">{cl.contactItems.join('  •  ')}</p>
            </div>
            {meta.supportsPhoto ? (
              <PortraitIllustration
                accent={accent}
                secondary={secondary}
                shape={flags.isPlum ? 'rounded' : 'circle'}
              />
            ) : null}
          </header>
        )}

        <main className="flex-1 px-11 py-8">{renderBody()}</main>
      </div>
    );
  };

  return (
    <div ref={hostRef} className="relative h-full w-full overflow-hidden bg-white">
      <div
        style={{
          width: `${A4_WIDTH_PT}px`,
          height: `${A4_HEIGHT_PT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily,
        }}
        className="bg-white text-slate-900 pointer-events-none select-none overflow-hidden"
      >
        {docKind === 'cover-letter' ? renderCoverLetterCanvas() : renderResumeCanvas()}
      </div>
    </div>
  );
});
