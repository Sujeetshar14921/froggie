import { memo, useEffect, useMemo, useState } from 'react';
import { createBlankResumeDocument } from '../../constants/initialResume';
import { resolveTemplateDocumentKind } from '../../constants/templates';
import type { ServerTemplateItem } from '../../types/resume';
import { parseLatexToResumeDocument } from '../../utils/latexGenerator';
import { DEFAULT_ENTRY_FILE, resolveProjectSource } from '../../utils/latexProject';
import { A4PreviewSheet } from '../resume/A4PreviewSheet';
import { CoverLetterPreviewSheet } from '../resume/CoverLetterPreviewSheet';
import { resolveTemplateMeta } from '../../services/templateMeta';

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

/** Mounts the page only when the card is near the viewport. */
function useNearViewport() {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    // inert keeps links inside the thumbnail out of the tab order
    node?.setAttribute('inert', '');
    if (!node || seen) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setSeen(true),
      { rootMargin: '300px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, seen]);
  return [setNode, seen] as const;
}

function ThumbnailPage({ tpl }: { tpl: ServerTemplateItem }) {
  const docKind = resolveTemplateDocumentKind(tpl);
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

  const meta = useMemo(
    () => resolveTemplateMeta(tpl.id, tpl, resolvedSource),
    [tpl, resolvedSource],
  );

  return docKind === 'cover-letter' ? (
    <CoverLetterPreviewSheet
      thumbnail
      latexSource={resolvedSource}
      data={sampleDoc.data}
      template={tpl.id}
      templateMeta={meta}
    />
  ) : (
    <A4PreviewSheet
      thumbnail
      zoom={100}
      data={sampleDoc.data}
      sectionOrder={sampleDoc.sectionOrder}
      sectionLabels={sampleDoc.sectionLabels}
      template={tpl.id}
      templateMeta={meta}
      latexSource={resolvedSource}
      projectFiles={tpl.files}
    />
  );
}

export const TemplateLivePreview = memo(function TemplateLivePreview({
  tpl,
}: {
  tpl: ServerTemplateItem;
}) {
  const [ref, visible] = useNearViewport();
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none relative h-full w-full select-none overflow-hidden bg-white"
    >
      {visible ? <ThumbnailPage tpl={tpl} /> : null}
    </div>
  );
});