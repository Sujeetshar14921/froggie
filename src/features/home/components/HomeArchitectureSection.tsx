/**
 * Deep obsidian botanical band highlighting Froggie's Tectonic TeX compilation pipeline.
 */
export function HomeArchitectureSection() {
  return (
    <section className="relative bg-[#0B170F] text-[#E6F2E4] py-16 sm:py-24 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-0 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl"
      />

      <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 flex flex-col gap-4">
          <span className="font-label text-label-sm uppercase tracking-[0.18em] text-emerald-400">
            Real TeX Architecture
          </span>
          <h2 className="font-display text-[30px] sm:text-[38px] font-bold leading-tight tracking-tight">
            Zero HTML guesswork. True print-grade typography.
          </h2>
          <p className="font-body text-body-md text-[#B7C8B4] leading-relaxed max-w-xl">
            Unlike web-only resume builders that break margins when exported, Froggie compiles multi-file{' '}
            <span className="font-mono text-emerald-300">.tex</span>,{' '}
            <span className="font-mono text-emerald-300">.cls</span>, and portrait images through Tectonic — pinpointing exact log errors so you can fix them in one click.
          </p>

          <div className="pt-4 mt-2 border-t border-white/10 grid grid-cols-3 gap-4 max-w-md">
            <div>
              <div className="font-display text-title-lg font-bold text-white">A4 Exact</div>
              <div className="font-body text-[12px] text-[#98AE95]">Print-faithful PDF</div>
            </div>
            <div>
              <div className="font-display text-title-lg font-bold text-white">.zip Ready</div>
              <div className="font-body text-[12px] text-[#98AE95]">Overleaf compatible</div>
            </div>
            <div>
              <div className="font-display text-title-lg font-bold text-white">AI Fix</div>
              <div className="font-body text-[12px] text-[#98AE95]">Single-line surgical</div>
            </div>
          </div>
        </div>

        {/* Clean Architectural Flow Diagram */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                  Pipeline
                </span>
                <span className="font-display text-title-lg font-semibold text-white">
                  Overleaf ZIP / Multi-File Project
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 font-mono text-[11px]">
                210 × 297 mm
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 font-mono text-[12px]">
              <div className="flex-1 rounded-xl bg-white/[0.04] px-3.5 py-3 border border-white/10">
                <div className="text-emerald-300">resume.tex</div>
                <div className="text-[#98AE95] text-[11px] mt-0.5">+ classes + avatar.jpg</div>
              </div>
              <span
                className="material-symbols-outlined text-emerald-400 self-center rotate-90 sm:rotate-0"
                aria-hidden="true"
              >
                double_arrow
              </span>
              <div className="flex-1 rounded-xl bg-emerald-500/15 px-3.5 py-3 border border-emerald-400/35">
                <div className="text-white font-semibold">Tectonic TeX</div>
                <div className="text-emerald-200/80 text-[11px] mt-0.5">Live log parser &amp; AI fix</div>
              </div>
              <span
                className="material-symbols-outlined text-emerald-400 self-center rotate-90 sm:rotate-0"
                aria-hidden="true"
              >
                double_arrow
              </span>
              <div className="flex-1 rounded-xl bg-white/[0.04] px-3.5 py-3 border border-white/10">
                <div className="text-white font-semibold">Output</div>
                <div className="text-[#98AE95] text-[11px] mt-0.5">PDF • DOCX • .tex</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
