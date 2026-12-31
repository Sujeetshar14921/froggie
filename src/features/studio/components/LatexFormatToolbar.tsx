import { useMemo, useRef, useState } from 'react';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import type { ProjectFile } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import {
  applyHeadingCommand,
  buildLatexTableSnippet,
  extractProjectCitations,
  extractProjectLabels,
  insertHyperlink,
  insertLatexList,
  insertOrWrapMath,
  insertReviewCommentNote,
  insertSnippetAtSelection,
  isPackageLoadedInProject,
  toggleLatexLineComments,
  wrapOrToggleCommand,
  type HeadingStyle,
  type MathInsertMode,
  type TableStyle,
  type TextEditResult,
} from '@/features/studio/utils/latexEditorCommands';
import { isProjectImageFile } from '@/features/studio/utils/latexProject';
import { Button } from '@/shared/ui/Button';

type PopoverId =
  | 'heading'
  | 'math'
  | 'symbols'
  | 'link'
  | 'comment'
  | 'label'
  | 'cite'
  | 'image'
  | 'table'
  | 'list';

interface SelectionSnapshot {
  start: number;
  end: number;
  selectedText: string;
}

export interface LatexFormatToolbarProps {
  disabled?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  files: ProjectFile[];
  entryFile: string;
  currentContent: string;
  getSelectionSnapshot: () => SelectionSnapshot;
  onUndo: () => void;
  onRedo: () => void;
  onApplyEdit: (
    transform: (content: string, start: number, end: number) => TextEditResult,
    options?: {
      snapshot?: SelectionSnapshot;
      requiredPackages?: string[];
      toastMessage?: string;
    },
  ) => void;
  onUploadImage?: (file: File) => Promise<string | null>;
}

const HEADING_OPTIONS: Array<{ style: HeadingStyle; label: string; preview: string }> = [
  { style: 'normal', label: 'Normal text', preview: 'Plain text' },
  { style: 'section', label: 'Section', preview: '\\section{...}' },
  { style: 'section*', label: 'Unnumbered Section', preview: '\\section*{...}' },
  { style: 'subsection', label: 'Subsection', preview: '\\subsection{...}' },
  { style: 'subsubsection', label: 'Subsubsection', preview: '\\subsubsection{...}' },
  { style: 'paragraph', label: 'Paragraph', preview: '\\paragraph{...}' },
  { style: 'large', label: 'Large Bold', preview: '\\textbf{\\large ...}' },
];

const MATH_OPTIONS: Array<{ mode: MathInsertMode; label: string; preview: string; mathOnly?: boolean }> = [
  { mode: 'inline', label: 'Inline math', preview: '$ ... $' },
  { mode: 'display', label: 'Display math', preview: '\\[ ... \\]' },
  { mode: 'equation', label: 'Equation block', preview: '\\begin{equation}' },
  { mode: 'frac', label: 'Fraction', preview: '\\frac{a}{b}', mathOnly: true },
  { mode: 'sum', label: 'Summation', preview: '\\sum_{i=1}^{n}', mathOnly: true },
  { mode: 'sqrt', label: 'Square root', preview: '\\sqrt{x}', mathOnly: true },
];

interface SymbolItem {
  glyph: string;
  latex: string;
  label: string;
  mathMode?: boolean;
}

const SYMBOL_GROUPS: Array<{ title: string; items: SymbolItem[] }> = [
  {
    title: 'Resume & Text',
    items: [
      { glyph: '•', latex: '\\textbullet{} ', label: 'Bullet (\\textbullet{})' },
      { glyph: '–', latex: '--', label: 'En-dash (--)' },
      { glyph: '—', latex: '---', label: 'Em-dash (---)' },
      { glyph: '|', latex: '\\textbar{} ', label: 'Vertical bar (\\textbar{})' },
      { glyph: '&', latex: '\\&', label: 'Ampersand (\\&)' },
      { glyph: '%', latex: '\\%', label: 'Percent (\\%)' },
      { glyph: '$', latex: '\\$', label: 'Dollar (\\$)' },
      { glyph: '#', latex: '\\#', label: 'Hash (\\#)' },
      { glyph: '_', latex: '\\_', label: 'Underscore (\\_)' },
      { glyph: '°', latex: '^{\\circ}', label: 'Degree', mathMode: true },
      { glyph: '©', latex: '\\copyright{}', label: 'Copyright' },
      { glyph: '™', latex: '\\texttrademark{}', label: 'Trademark' },
    ],
  },
  {
    title: 'Math & Arrows',
    items: [
      { glyph: '×', latex: '\\times', label: 'Multiply (\\times)', mathMode: true },
      { glyph: '÷', latex: '\\div', label: 'Divide (\\div)', mathMode: true },
      { glyph: '±', latex: '\\pm', label: 'Plus-minus (\\pm)', mathMode: true },
      { glyph: '≤', latex: '\\leq', label: 'Less or equal (\\leq)', mathMode: true },
      { glyph: '≥', latex: '\\geq', label: 'Greater or equal (\\geq)', mathMode: true },
      { glyph: '≠', latex: '\\neq', label: 'Not equal (\\neq)', mathMode: true },
      { glyph: '≈', latex: '\\approx', label: 'Approximately (\\approx)', mathMode: true },
      { glyph: '∞', latex: '\\infty', label: 'Infinity (\\infty)', mathMode: true },
      { glyph: '→', latex: '\\rightarrow', label: 'Right arrow (\\rightarrow)', mathMode: true },
      { glyph: '⇒', latex: '\\Rightarrow', label: 'Implies (\\Rightarrow)', mathMode: true },
      { glyph: '↔', latex: '\\leftrightarrow', label: 'Bidirectional (\\leftrightarrow)', mathMode: true },
      { glyph: '·', latex: '\\cdot', label: 'Center dot (\\cdot)', mathMode: true },
    ],
  },
  {
    title: 'Greek',
    items: [
      { glyph: 'α', latex: '\\alpha', label: 'Alpha (\\alpha)', mathMode: true },
      { glyph: 'β', latex: '\\beta', label: 'Beta (\\beta)', mathMode: true },
      { glyph: 'γ', latex: '\\gamma', label: 'Gamma (\\gamma)', mathMode: true },
      { glyph: 'δ', latex: '\\delta', label: 'Delta (\\delta)', mathMode: true },
      { glyph: 'θ', latex: '\\theta', label: 'Theta (\\theta)', mathMode: true },
      { glyph: 'λ', latex: '\\lambda', label: 'Lambda (\\lambda)', mathMode: true },
      { glyph: 'μ', latex: '\\mu', label: 'Mu (\\mu)', mathMode: true },
      { glyph: 'π', latex: '\\pi', label: 'Pi (\\pi)', mathMode: true },
      { glyph: 'σ', latex: '\\sigma', label: 'Sigma (\\sigma)', mathMode: true },
      { glyph: 'Σ', latex: '\\Sigma', label: 'Capital Sigma (\\Sigma)', mathMode: true },
      { glyph: 'Δ', latex: '\\Delta', label: 'Capital Delta (\\Delta)', mathMode: true },
      { glyph: 'Ω', latex: '\\Omega', label: 'Omega (\\Omega)', mathMode: true },
    ],
  },
];

function isCursorInsideMath(content: string, cursor: number): boolean {
  const before = content.slice(0, Math.max(0, cursor));
  let unescapedDollars = 0;
  for (let i = 0; i < before.length; i += 1) {
    if (before[i] === '\\') {
      i += 1;
      continue;
    }
    if (before[i] === '$') unescapedDollars += 1;
  }
  if (unescapedDollars % 2 === 1) return true;

  const lastOpenBracket = before.lastIndexOf('\\[');
  const lastCloseBracket = before.lastIndexOf('\\]');
  if (lastOpenBracket > lastCloseBracket) return true;

  const lastBeginEq = Math.max(before.lastIndexOf('\\begin{equation'), before.lastIndexOf('\\begin{align'));
  const lastEndEq = Math.max(before.lastIndexOf('\\end{equation'), before.lastIndexOf('\\end{align'));
  return lastBeginEq > lastEndEq;
}

function ToolbarButton({
  active = false,
  disabled = false,
  title,
  ariaLabel,
  onClick,
  children,
  className,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  ariaLabel: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      onClick={onClick}
      className={cn(
        'h-8 sm:h-7 min-w-8 sm:min-w-7 px-1.5 shrink-0 rounded inline-flex items-center justify-center gap-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
        active
          ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
          : 'hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface',
        disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
        className,
      )}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return (
    <span
      aria-hidden="true"
      className="mx-1 h-4 w-px bg-light-outline-variant/80 dark:bg-dark-outline-variant/80 shrink-0"
    />
  );
}

export function LatexFormatToolbar({
  disabled = false,
  canUndo,
  canRedo,
  files,
  currentContent,
  getSelectionSnapshot,
  onUndo,
  onRedo,
  onApplyEdit,
  onUploadImage,
}: LatexFormatToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const savedSnapshotRef = useRef<SelectionSnapshot>({ start: 0, end: 0, selectedText: '' });

  const [openPopover, setOpenPopover] = useState<PopoverId | null>(null);

  // Link popover state
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');
  const [ensureHyperref, setEnsureHyperref] = useState(true);

  // Comment note popover state
  const [commentNote, setCommentNote] = useState('');

  // Label / Cross-reference popover state
  const [newLabelName, setNewLabelName] = useState('sec:');

  // Citation popover state
  const [citeKey, setCiteKey] = useState('');

  // Figure / Image popover state
  const [imagePathInput, setImagePathInput] = useState('avatar.png');
  const [imageWidth, setImageWidth] = useState('0.28\\textwidth');
  const [wrapFigureEnv, setWrapFigureEnv] = useState(false);
  const [ensureGraphicx, setEnsureGraphicx] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Table builder popover state
  const [hoverTableCell, setHoverTableCell] = useState<{ rows: number; cols: number }>({
    rows: 3,
    cols: 3,
  });
  const [tableStyle, setTableStyle] = useState<TableStyle>('bordered');
  const [tableIncludeHeader, setTableIncludeHeader] = useState(true);
  const [tableWrapEnv, setTableWrapEnv] = useState(false);

  useClickOutside(toolbarRef, openPopover !== null, () => setOpenPopover(null));

  const projectImages = useMemo(() => files.filter((f) => isProjectImageFile(f)), [files]);
  const projectLabels = useMemo(() => extractProjectLabels(files), [files]);
  const projectCitations = useMemo(() => extractProjectCitations(files), [files]);

  const togglePopover = (id: PopoverId) => {
    if (disabled) return;
    if (openPopover === id) {
      setOpenPopover(null);
      return;
    }

    const snap = getSelectionSnapshot();
    savedSnapshotRef.current = snap;

    if (id === 'link') {
      const sel = snap.selectedText.trim();
      const looksLikeUrl = /^(?:https?:\/\/|mailto:|tel:|www\.|github\.com|linkedin\.com)/i.test(sel);
      setLinkUrl(looksLikeUrl ? (sel.startsWith('http') || sel.startsWith('mailto:') || sel.startsWith('tel:') ? sel : `https://${sel}`) : 'https://');
      setLinkLabel(looksLikeUrl ? '' : sel);
      setEnsureHyperref(!isPackageLoadedInProject(files, 'hyperref'));
    } else if (id === 'comment') {
      setCommentNote('');
    } else if (id === 'label') {
      const slug = snap.selectedText
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      setNewLabelName(slug ? `sec:${slug}` : 'sec:');
    } else if (id === 'cite') {
      setCiteKey(snap.selectedText.trim() || projectCitations[0]?.key || '');
    } else if (id === 'image') {
      const firstImage = projectImages[0]?.path;
      setImagePathInput(snap.selectedText.trim() || firstImage || 'assets/image.png');
      setEnsureGraphicx(!isPackageLoadedInProject(files, 'graphicx'));
    }

    setOpenPopover(id);
  };

  const applyWithSavedSelection = (
    transform: (content: string, start: number, end: number) => TextEditResult,
    options?: { requiredPackages?: string[]; toastMessage?: string },
  ) => {
    onApplyEdit(transform, {
      snapshot: savedSnapshotRef.current,
      requiredPackages: options?.requiredPackages,
      toastMessage: options?.toastMessage,
    });
    setOpenPopover(null);
  };

  const insertImageDirective = (imgPath: string) => {
    const cleanPath = imgPath.trim() || 'assets/image.png';
    const rawGraphic = `\\includegraphics[width=${imageWidth}]{${cleanPath}}`;
    const snippet = wrapFigureEnv
      ? [
          '\\begin{figure}[htbp]',
          '  \\centering',
          `  ${rawGraphic}`,
          '  \\caption{Figure caption}',
          `  \\label{fig:${cleanPath.split('/').pop()?.replace(/\.[^.]+$/, '') || 'image'}}`,
          '\\end{figure}',
        ].join('\n')
      : rawGraphic;

    applyWithSavedSelection((c, s, e) => insertSnippetAtSelection(c, s, e, snippet), {
      requiredPackages: ensureGraphicx ? ['graphicx'] : undefined,
      toastMessage: `Inserted ${cleanPath}`,
    });
  };

  const insertTableBySize = (rows: number, cols: number) => {
    const { snippet, requiredPackage } = buildLatexTableSnippet(rows, cols, {
      style: tableStyle,
      includeHeader: tableIncludeHeader,
      wrapTableEnv: tableWrapEnv,
    });
    applyWithSavedSelection((c, s, e) => insertSnippetAtSelection(c, s, e, snippet), {
      requiredPackages: requiredPackage ? [requiredPackage] : undefined,
      toastMessage: `Inserted ${rows}×${cols} table`,
    });
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="LaTeX formatting toolbar"
      className="relative shrink-0 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
    >
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-0.5 overflow-x-auto no-scrollbar px-gutter-sm lg:px-gutter-lg py-1">
      {/* 1. Undo / Redo */}
      <ToolbarButton
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        ariaLabel="Undo"
        onClick={onUndo}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          undo
        </span>
      </ToolbarButton>
      <ToolbarButton
        disabled={!canRedo}
        title="Redo (Ctrl+Y)"
        ariaLabel="Redo"
        onClick={onRedo}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          redo
        </span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* 2. Text / Heading style dropdown (TT v) */}
      <ToolbarButton
        active={openPopover === 'heading'}
        disabled={disabled}
        title="Heading / Section style"
        ariaLabel="Heading and section style"
        onClick={() => togglePopover('heading')}
        className="px-2"
      >
        <span className="inline-flex items-baseline font-serif font-bold leading-none select-none">
          <span className="text-[11px]">T</span>
          <span className="text-[15px] -ml-0.5">T</span>
        </span>
        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
          expand_more
        </span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* 3. Bold & Italic */}
      <ToolbarButton
        disabled={disabled}
        title="Bold (\textbf{...}) — Ctrl+B"
        ariaLabel="Bold"
        onClick={() => onApplyEdit((c, s, e) => wrapOrToggleCommand(c, s, e, 'textbf'))}
      >
        <span className="font-serif font-bold text-[15px] leading-none">B</span>
      </ToolbarButton>
      <ToolbarButton
        disabled={disabled}
        title="Italic (\textit{...}) — Ctrl+I"
        ariaLabel="Italic"
        onClick={() => onApplyEdit((c, s, e) => wrapOrToggleCommand(c, s, e, 'textit'))}
      >
        <span className="font-serif italic font-semibold text-[15px] leading-none">I</span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* 4. Math & Special Symbols (Ω) */}
      <ToolbarButton
        active={openPopover === 'math'}
        disabled={disabled}
        title="Insert math / equation"
        ariaLabel="Insert math or equation"
        onClick={() => togglePopover('math')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          calculate
        </span>
      </ToolbarButton>
      <ToolbarButton
        active={openPopover === 'symbols'}
        disabled={disabled}
        title="Insert special LaTeX symbol"
        ariaLabel="Insert special LaTeX symbol"
        onClick={() => togglePopover('symbols')}
      >
        <span className="font-serif font-semibold text-[15px] leading-none">Ω</span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* 5. Link, Comment, Cross-Ref/Label, Citation, Image/Figure, Table */}
      <ToolbarButton
        active={openPopover === 'link'}
        disabled={disabled}
        title="Insert hyperlink (\href{url}{text})"
        ariaLabel="Insert link"
        onClick={() => togglePopover('link')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          add_link
        </span>
      </ToolbarButton>

      <ToolbarButton
        active={openPopover === 'comment'}
        disabled={disabled}
        title="Comment / toggle % line comment (Ctrl+/)"
        ariaLabel="Add or toggle comment"
        onClick={() => togglePopover('comment')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          add_comment
        </span>
      </ToolbarButton>

      <ToolbarButton
        active={openPopover === 'label'}
        disabled={disabled}
        title="Insert cross-reference (\ref / \label)"
        ariaLabel="Insert cross-reference or label"
        onClick={() => togglePopover('label')}
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          sell
        </span>
      </ToolbarButton>

      <ToolbarButton
        active={openPopover === 'cite'}
        disabled={disabled}
        title="Insert citation (\cite{...})"
        ariaLabel="Insert citation"
        onClick={() => togglePopover('cite')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          menu_book
        </span>
      </ToolbarButton>

      <ToolbarButton
        active={openPopover === 'image'}
        disabled={disabled}
        title="Insert figure / image (\includegraphics)"
        ariaLabel="Insert image or figure"
        onClick={() => togglePopover('image')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          add_photo_alternate
        </span>
      </ToolbarButton>

      <ToolbarButton
        active={openPopover === 'table'}
        disabled={disabled}
        title="Insert LaTeX table (\begin{tabular})"
        ariaLabel="Insert table"
        onClick={() => togglePopover('table')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          table_chart
        </span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* 6. Lists */}
      <ToolbarButton
        active={openPopover === 'list'}
        disabled={disabled}
        title="Insert bulleted or numbered list"
        ariaLabel="Insert list"
        onClick={() => togglePopover('list')}
      >
        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
          format_list_bulleted
        </span>
      </ToolbarButton>
      </div>

      {/* --- Popovers --- */}
      {openPopover === 'heading' ? (
        <div
          role="menu"
          aria-label="Section styles"
          className="absolute top-full left-1 mt-1.5 z-30 w-60 max-w-[calc(100%-8px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg py-1"
        >
          {HEADING_OPTIONS.map((opt) => (
            <button
              key={opt.style}
              type="button"
              role="menuitem"
              onClick={() =>
                applyWithSavedSelection((c, s, e) => applyHeadingCommand(c, s, e, opt.style))
              }
              className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                {opt.label}
              </span>
              <code className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {opt.preview}
              </code>
            </button>
          ))}
        </div>
      ) : null}

      {openPopover === 'math' ? (
        <div
          role="menu"
          aria-label="Math snippets"
          className="absolute top-full left-2 mt-1.5 z-30 w-64 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg py-1"
        >
          {MATH_OPTIONS.map((opt) => (
            <button
              key={opt.mode}
              type="button"
              role="menuitem"
              onClick={() =>
                applyWithSavedSelection((c, s, e) => {
                  const res = insertOrWrapMath(c, s, e, opt.mode);
                  if (opt.mathOnly && !isCursorInsideMath(c, s)) {
                    const insertedLen = res.content.length - (c.length - (e - s));
                    const inserted = res.content.slice(s, s + insertedLen);
                    return {
                      content: `${c.slice(0, s)}$${inserted}$${c.slice(e)}`,
                      selectionStart: res.selectionStart + 1,
                      selectionEnd: res.selectionEnd + 1,
                    };
                  }
                  return res;
                })
              }
              className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                {opt.label}
              </span>
              <code className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {opt.preview}
              </code>
            </button>
          ))}
        </div>
      ) : null}

      {openPopover === 'symbols' ? (
        <div
          role="dialog"
          aria-label="Special LaTeX symbols"
          className="absolute top-full left-2 mt-1.5 z-30 w-80 max-w-[calc(100%-16px)] max-h-72 overflow-y-auto rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-2.5 flex flex-col gap-2.5"
        >
          {SYMBOL_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                {group.title}
              </div>
              <div className="grid grid-cols-6 gap-1">
                {group.items.map((item) => (
                  <button
                    key={item.latex}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    onClick={() =>
                      applyWithSavedSelection((c, s, e) => {
                        const needsDollar = Boolean(item.mathMode) && !isCursorInsideMath(c, s);
                        const snippet = needsDollar ? `$${item.latex}$` : item.latex;
                        return insertSnippetAtSelection(c, s, e, snippet);
                      })
                    }
                    className="h-8 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-secondary-container/40 dark:hover:bg-dark-secondary-container/40 font-serif text-[15px] flex items-center justify-center"
                  >
                    {item.glyph}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {openPopover === 'link' ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            applyWithSavedSelection(
              (c, s, e) => insertHyperlink(c, s, e, linkUrl, linkLabel),
              { requiredPackages: ensureHyperref ? ['hyperref'] : undefined },
            );
          }}
          className="absolute top-full left-2 mt-1.5 z-30 w-72 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2"
        >
          <div className="font-label text-label-md font-semibold">Insert Hyperlink</div>
          <label className="flex flex-col gap-1 text-label-sm">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              URL
            </span>
            <input
              type="text"
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://github.com/username"
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 font-mono text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-label-sm">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Display text (optional for \url)
            </span>
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="GitHub Profile"
              className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={ensureHyperref}
              onChange={(e) => setEnsureHyperref(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span>Ensure \usepackage{'{hyperref}'}</span>
          </label>
          <div className="flex justify-end gap-1.5 pt-1">
            <Button size="sm" variant="ghost" onClick={() => setOpenPopover(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit">
              Insert
            </Button>
          </div>
        </form>
      ) : null}

      {openPopover === 'comment' ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            applyWithSavedSelection((c, s, e) => insertReviewCommentNote(c, s, e, commentNote));
          }}
          className="absolute top-full left-2 mt-1.5 z-30 w-72 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2"
        >
          <Button
            size="sm"
            variant="outline"
            icon="code"
            onClick={() => applyWithSavedSelection(toggleLatexLineComments)}
            className="w-full justify-between"
          >
            <span>Toggle % line comment</span>
            <kbd className="font-mono text-[10px] opacity-75">Ctrl+/</kbd>
          </Button>
          <div className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-2 flex flex-col gap-1.5">
            <label className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Insert % Note at cursor
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                autoFocus
                value={commentNote}
                onChange={(e) => setCommentNote(e.target.value)}
                placeholder="TODO: update metric..."
                className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <Button size="sm" variant="primary" type="submit">
                Add
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {openPopover === 'label' ? (
        <div
          role="dialog"
          aria-label="Cross-reference and label"
          className="absolute top-full left-2 mt-1.5 z-30 w-72 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2.5"
        >
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const clean = newLabelName.trim() || 'sec:section';
              applyWithSavedSelection((c, s, e) =>
                insertSnippetAtSelection(c, s, e, `\\label{${clean}}`),
              );
            }}
            className="flex flex-col gap-1.5"
          >
            <div className="font-label text-label-md font-semibold">Add \label or Insert \ref</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                autoFocus
                value={newLabelName}
                onChange={(e) => setNewLabelName(e.target.value)}
                placeholder="sec:experience"
                className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 font-mono text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <Button size="sm" variant="primary" type="submit">
                \label
              </Button>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {['sec:', 'fig:', 'tab:', 'eq:'].map((prefix) => (
                <button
                  key={prefix}
                  type="button"
                  onClick={() =>
                    setNewLabelName((prev) =>
                      `${prefix}${prev.replace(/^(?:sec|fig|tab|eq):/, '')}`,
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container font-mono text-[11px] hover:bg-light-secondary-container/50"
                >
                  {prefix}
                </button>
              ))}
            </div>
          </form>

          <div className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-2">
            <div className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
              Existing Project Labels
            </div>
            {projectLabels.length === 0 ? (
              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No \label{'{...}'} found in project yet.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                {projectLabels.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      applyWithSavedSelection((c, s, e) =>
                        insertSnippetAtSelection(c, s, e, `\\ref{${item.label}}`),
                      )
                    }
                    className="w-full text-left px-2 py-1 rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center justify-between gap-2"
                  >
                    <code className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                      \ref{'{'}
                      {item.label}
                      {'}'}
                    </code>
                    <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      {item.filePath.split('/').pop()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {openPopover === 'cite' ? (
        <div
          role="dialog"
          aria-label="Insert citation"
          className="absolute top-full left-2 mt-1.5 z-30 w-72 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2"
        >
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const clean = citeKey.trim() || 'ref2025';
              applyWithSavedSelection((c, s, e) =>
                insertSnippetAtSelection(c, s, e, `\\cite{${clean}}`),
              );
            }}
            className="flex flex-col gap-1.5"
          >
            <div className="font-label text-label-md font-semibold">Insert Citation</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                autoFocus
                value={citeKey}
                onChange={(e) => setCiteKey(e.target.value)}
                placeholder="author2025title"
                className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 font-mono text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <Button size="sm" variant="primary" type="submit">
                \cite
              </Button>
            </div>
          </form>

          {projectCitations.length > 0 ? (
            <div className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-2">
              <div className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                Detected Bibliography Keys
              </div>
              <div className="max-h-32 overflow-y-auto flex flex-col gap-1">
                {projectCitations.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      applyWithSavedSelection((c, s, e) =>
                        insertSnippetAtSelection(c, s, e, `\\cite{${item.key}}`),
                      )
                    }
                    className="w-full text-left px-2 py-1 rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center justify-between gap-2"
                  >
                    <code className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                      {item.key}
                    </code>
                    <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      {item.filePath.split('/').pop()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Need a bibliography section?
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  applyWithSavedSelection((c, s, e) =>
                    insertSnippetAtSelection(
                      c,
                      s,
                      e,
                      `\\begin{thebibliography}{9}\n  \\bibitem{${citeKey.trim() || 'ref1'}} Author, Title, 2025.\n\\end{thebibliography}`,
                    ),
                  )
                }
              >
                Insert Bib
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {openPopover === 'image' ? (
        <div
          role="dialog"
          aria-label="Insert image or figure"
          className="absolute top-full right-2 mt-1.5 z-30 w-80 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md font-semibold">Insert Figure / Image</span>
            {onUploadImage ? (
              <>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  aria-label="Upload and insert image"
                  onChange={async (e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = '';
                    if (!selected) return;
                    setUploadingImage(true);
                    try {
                      const uploadedPath = await onUploadImage(selected);
                      if (uploadedPath) {
                        insertImageDirective(uploadedPath);
                      }
                    } finally {
                      setUploadingImage(false);
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  icon="upload"
                  disabled={uploadingImage}
                  onClick={() => uploadInputRef.current?.click()}
                >
                  {uploadingImage ? 'Uploading...' : 'Upload'}
                </Button>
              </>
            ) : null}
          </div>

          {projectImages.length > 0 ? (
            <div className="max-h-32 overflow-y-auto grid grid-cols-2 gap-1.5">
              {projectImages.map((img) => (
                <button
                  key={img.path}
                  type="button"
                  onClick={() => insertImageDirective(img.path)}
                  className="flex items-center gap-2 p-1.5 rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 hover:border-light-primary dark:hover:border-dark-primary text-left bg-light-surface-container-low dark:bg-dark-surface-container"
                >
                  {img.content.startsWith('data:image/') ? (
                    <img
                      src={img.content}
                      alt={img.path}
                      className="w-7 h-7 rounded object-cover shrink-0 border border-light-outline-variant/40"
                    />
                  ) : null}
                  <span className="font-mono text-[11px] truncate">{img.path}</span>
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              insertImageDirective(imagePathInput);
            }}
            className="flex flex-col gap-2"
          >
            <div className="flex gap-1.5">
              <input
                type="text"
                value={imagePathInput}
                onChange={(e) => setImagePathInput(e.target.value)}
                placeholder="assets/photo.png"
                className="flex-1 min-w-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1 font-mono text-[12px] focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <select
                aria-label="Image width"
                value={imageWidth}
                onChange={(e) => setImageWidth(e.target.value)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-1.5 py-1 font-mono text-[11px]"
              >
                <option value="0.2\\textwidth">20%</option>
                <option value="0.28\\textwidth">28%</option>
                <option value="0.45\\textwidth">45%</option>
                <option value="0.7\\textwidth">70%</option>
                <option value="\\linewidth">100%</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wrapFigureEnv}
                  onChange={(e) => setWrapFigureEnv(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span>Wrap in figure</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ensureGraphicx}
                  onChange={(e) => setEnsureGraphicx(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span>Ensure graphicx</span>
              </label>
            </div>
            <Button size="sm" variant="primary" type="submit" className="w-full">
              Insert \includegraphics
            </Button>
          </form>
        </div>
      ) : null}

      {openPopover === 'table' ? (
        <div
          role="dialog"
          aria-label="Insert LaTeX table"
          className="absolute top-full right-2 mt-1.5 z-30 w-64 max-w-[calc(100%-16px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg p-3 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md font-semibold">Insert Table</span>
            <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary tabular-nums">
              {hoverTableCell.rows} × {hoverTableCell.cols}
            </span>
          </div>

          <div
            className="grid grid-cols-6 gap-1 p-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
            aria-label="Select table dimensions"
          >
            {Array.from({ length: 6 }, (_, rIdx) =>
              Array.from({ length: 6 }, (_, cIdx) => {
                const rows = rIdx + 1;
                const cols = cIdx + 1;
                const isSelected = rows <= hoverTableCell.rows && cols <= hoverTableCell.cols;
                return (
                  <button
                    key={`${rows}x${cols}`}
                    type="button"
                    aria-label={`${rows} by ${cols} table`}
                    onMouseEnter={() => setHoverTableCell({ rows, cols })}
                    onFocus={() => setHoverTableCell({ rows, cols })}
                    onClick={() => insertTableBySize(rows, cols)}
                    className={cn(
                      'h-5 rounded-sm border transition-colors',
                      isSelected
                        ? 'border-light-primary bg-light-primary/25 dark:border-dark-primary dark:bg-dark-primary/30'
                        : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-low',
                    )}
                  />
                );
              }),
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Style
            </span>
            <select
              aria-label="Table style"
              value={tableStyle}
              onChange={(e) => setTableStyle(e.target.value as TableStyle)}
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-0.5 text-[11px]"
            >
              <option value="bordered">Bordered (|c|c|)</option>
              <option value="clean">Clean (l l)</option>
              <option value="fullwidth">Full width (tabularx)</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={tableIncludeHeader}
                onChange={(e) => setTableIncludeHeader(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span>Header row</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={tableWrapEnv}
                onChange={(e) => setTableWrapEnv(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span>Table env</span>
            </label>
          </div>

          <Button
            size="sm"
            variant="primary"
            onClick={() => insertTableBySize(hoverTableCell.rows, hoverTableCell.cols)}
            className="w-full"
          >
            Insert {hoverTableCell.rows} × {hoverTableCell.cols} Table
          </Button>
        </div>
      ) : null}

      {openPopover === 'list' ? (
        <div
          role="menu"
          aria-label="List options"
          className="absolute top-full right-1 mt-1.5 z-30 w-56 max-w-[calc(100%-8px)] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-lg py-1"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() =>
              applyWithSavedSelection((c, s, e) => insertLatexList(c, s, e, 'itemize'))
            }
            className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                format_list_bulleted
              </span>
              <span>Bulleted list</span>
            </span>
            <code className="font-mono text-[11px] opacity-70">itemize</code>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() =>
              applyWithSavedSelection((c, s, e) => insertLatexList(c, s, e, 'enumerate'))
            }
            className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                format_list_numbered
              </span>
              <span>Numbered list</span>
            </span>
            <code className="font-mono text-[11px] opacity-70">enumerate</code>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() =>
              applyWithSavedSelection((c, s, e) => insertLatexList(c, s, e, 'item'))
            }
            className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              <span>Add list item</span>
            </span>
            <code className="font-mono text-[11px] opacity-70">\item</code>
          </button>
        </div>
      ) : null}

      <span className="sr-only">{currentContent.length} chars</span>
    </div>
  );
}
