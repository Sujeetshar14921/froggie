import { getTemplateMeta } from '../constants/templates';
import type { ServerTemplateItem, TemplateId, TemplateMeta } from '../types/resume';

/** Projects imported or written by hand, so their theme comes from the LaTeX itself. */
const CUSTOM_IDS = ['custom-latex', 'custom-cover-letter'];
const DEFAULT_ACCENT = '#171D16';

const toHex = (parts: number[]) =>
    `#${parts.map((n) => Math.min(255, Math.round(n)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** Reads the accent colour from \definecolor declarations (HTML, RGB or rgb). */
function detectAccentHex(source = ''): string | undefined {
    const rx = /\\definecolor\s*\{([^}]+)\}\s*\{(HTML|RGB|rgb)\}\s*\{([^}]+)\}/g;
    const colors = Array.from(source.matchAll(rx), ([, name, model, value]) => {
        if (model === 'HTML') return { name, hex: `#${value.trim().toUpperCase()}` };
        const nums = value.split(',').map(Number);
        return { name, hex: toHex(model === 'rgb' ? nums.map((n) => n * 255) : nums) };
    }).filter((c) => /^#[0-9A-F]{6}$/.test(c.hex));

    const named = colors.find((c) => /accent|primary|theme|header|heading|main/i.test(c.name));
    const colorful = colors.find(({ hex }) => {
        const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        return Math.max(...rgb) - Math.min(...rgb) > 40;
    });
    return (named ?? colorful)?.hex;
}

/** One theme resolver for the preview pane and the gallery thumbnails. */
export function resolveTemplateMeta(
    templateId: TemplateId,
    server?: ServerTemplateItem,
    source?: string,
): TemplateMeta {
    const base = getTemplateMeta(templateId);
    const isCustom = CUSTOM_IDS.includes(String(templateId));
    if (!server && !isCustom) return base;

    const accentHex =
        server?.accentHex || (isCustom && detectAccentHex(source)) || base.accentHex || DEFAULT_ACCENT;

    return {
        ...base,
        id: templateId,
        name: server?.name || base.name,
        selectLabel: server?.name || base.selectLabel,
        description: server?.description || base.description,
        entryFile: server?.entryFile || base.entryFile,
        supportsPhoto: Boolean(
            server?.supportsPhoto ??
            (isCustom ? /\\(?:includegraphics|photo)\b/.test(source ?? '') : base.supportsPhoto),
        ),
        hasColor: Boolean(accentHex && accentHex !== DEFAULT_ACCENT),
        accentHex,
        secondaryHex: server?.secondaryHex ?? (isCustom ? undefined : base.secondaryHex),
    };
}