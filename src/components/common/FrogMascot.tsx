import { useEffect, useId, useRef, useState } from 'react';

interface FrogMascotProps {
  className?: string;
  /** Frog kis taraf dekhe aur koode */
  direction?: 'right' | 'left';
  /** Stone, grass aur water base dikhana hai ya sirf frog + subtle shadow */
  showBase?: boolean;
  /** 'loop' = continuous jump, 'once' = 1 jump karke ruk jaye, 'idle' = shant baitha rahe */
  jumpMode?: 'loop' | 'once' | 'idle';
  /** Incrementing key to trigger a fresh one-shot jump */
  triggerKey?: number;
  /** Standalone visual ho to accessible label; warna decorative */
  label?: string;
}

// Saari parts ek hi timeline par chalti hain, isliye jod kabhi alag nahi hote.
const BASE_TIMING = {
  calcMode: 'spline',
  keyTimes: '0;0.15;0.26;0.37;0.5;0.64;0.75;0.86;1',
  keySplines: '.4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1',
};

export function FrogMascot({
  className = 'w-44',
  direction = 'right',
  showBase = true,
  jumpMode = 'loop',
  triggerKey = 0,
  label,
}: FrogMascotProps) {
  const [prefersMotion] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const motion = prefersMotion && jumpMode !== 'idle';
  const timing = {
    ...BASE_TIMING,
    dur: jumpMode === 'once' ? '0.88s' : '2s',
    repeatCount: jumpMode === 'once' ? '1' : 'indefinite',
    begin: jumpMode === 'once' ? 'indefinite' : '0s',
    fill: 'freeze' as const,
  };

  useEffect(() => {
    if (!motion || jumpMode !== 'once') return;
    const raf = window.requestAnimationFrame(() => {
      const svg = svgRef.current;
      if (!svg) return;
      svg.querySelectorAll('animate, animateTransform').forEach((node) => {
        try {
          (node as unknown as SVGAnimationElement).beginElement();
        } catch {
          // Fallback silently if SVGAnimationElement.beginElement is unsupported
        }
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [motion, jumpMode, triggerKey, direction]);

  const id = useId().replace(/:/g, '');
  const fade = `url(#fade-${id})`;

  return (
    <svg
      ref={svgRef}
      viewBox={showBase ? '0 0 260 215' : '0 10 260 170'}
      className={`select-none ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {showBase ? (
        <defs>
          <linearGradient id={`g-${id}`} x1="0" x2="260" y1="0" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#000" />
            <stop offset=".2" stopColor="#fff" />
            <stop offset=".8" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
          <mask id={`fade-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="215">
            <rect width="260" height="215" fill={`url(#g-${id})`} />
          </mask>
        </defs>
      ) : null}
      {showBase ? (
        <g mask={fade}>
                <path d="M4 182 Q36 175 68 182 T132 182 T196 182 T256 182 Q250 214 130 214 Q10 214 4 182 Z" fill="#7fd3e8">{motion && <animate attributeName="d" values="M4 182 Q36 175 68 182 T132 182 T196 182 T256 182 Q250 214 130 214 Q10 214 4 182 Z;M4 182 Q36 189 68 182 T132 182 T196 182 T256 182 Q250 214 130 214 Q10 214 4 182 Z;M4 182 Q36 175 68 182 T132 182 T196 182 T256 182 Q250 214 130 214 Q10 214 4 182 Z" dur="3s" repeatCount="indefinite" />}</path>
                <path d="M4 192 Q36 198 68 192 T132 192 T196 192 T256 192 Q250 214 130 214 Q10 214 4 192 Z" fill="#3aa9cc">{motion && <animate attributeName="d" values="M4 192 Q36 198 68 192 T132 192 T196 192 T256 192 Q250 214 130 214 Q10 214 4 192 Z;M4 192 Q36 186 68 192 T132 192 T196 192 T256 192 Q250 214 130 214 Q10 214 4 192 Z;M4 192 Q36 198 68 192 T132 192 T196 192 T256 192 Q250 214 130 214 Q10 214 4 192 Z" dur="2.4s" repeatCount="indefinite" />}</path>
                <ellipse cx="130" cy="194" rx="78" ry="8" fill="none" stroke="#fff" strokeWidth="1.5" opacity=".35">{motion && <animate attributeName="rx" values="78;78;112;78" dur="2s" repeatCount="indefinite" keyTimes="0;0.75;0.99;1" />}{motion && <animate attributeName="opacity" values="0;0;.7;0;0" dur="2s" repeatCount="indefinite" keyTimes="0;0.74;0.76;0.99;1" />}</ellipse>
                <ellipse cx="130" cy="194" rx="96" ry="10" fill="none" stroke="#fff" strokeWidth="1.5" opacity=".35">{motion && <animate attributeName="rx" values="96;96;130;96" dur="2s" repeatCount="indefinite" keyTimes="0;0.75;0.99;1" />}{motion && <animate attributeName="opacity" values="0;0;.7;0;0" dur="2s" repeatCount="indefinite" keyTimes="0;0.74;0.76;0.99;1" />}</ellipse>
                <g>{motion && <animateTransform attributeName="transform" type="translate" values={direction === 'left' ? '0 0;0 0;260 0;260 0' : '0 0;0 0;-260 0;-260 0'} keyTimes="0;0.26;0.75;1" dur="2s" repeatCount="indefinite" />}
                    <g transform="translate(-260 0)">
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 34 182;5 34 182;-5 34 182" dur="2.8s" repeatCount="indefinite" />}<path d="M24 182 Q21 166 15 156 Q26 169 31 182 Z" fill="#2f8f3a" /><path d="M31 182 Q31 159 32 144 Q36 163 38 182 Z" fill="#46ad45" /><path d="M38 182 Q41 165 49 153 Q46 168 45 182 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 228 181;5 228 181;-5 228 181" dur="3.4s" repeatCount="indefinite" />}<path d="M218 181 Q215 165 209 155 Q220 168 225 181 Z" fill="#2f8f3a" /><path d="M225 181 Q225 158 226 143 Q230 162 232 181 Z" fill="#46ad45" /><path d="M232 181 Q235 164 243 152 Q240 166 239 181 Z" fill="#63c24b" /></g>
                        <ellipse cx="130" cy="180" rx="98" ry="13" fill="#6f7d78" />
                        <ellipse cx="130" cy="176" rx="84" ry="8" fill="#98a6a0" />
                    </g>
                    <g transform="translate(0 0)">
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 34 182;5 34 182;-5 34 182" dur="2.8s" repeatCount="indefinite" />}<path d="M24 182 Q21 166 15 156 Q26 169 31 182 Z" fill="#2f8f3a" /><path d="M31 182 Q31 159 32 144 Q36 163 38 182 Z" fill="#46ad45" /><path d="M38 182 Q41 165 49 153 Q46 168 45 182 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 228 181;5 228 181;-5 228 181" dur="3.4s" repeatCount="indefinite" />}<path d="M218 181 Q215 165 209 155 Q220 168 225 181 Z" fill="#2f8f3a" /><path d="M225 181 Q225 158 226 143 Q230 162 232 181 Z" fill="#46ad45" /><path d="M232 181 Q235 164 243 152 Q240 166 239 181 Z" fill="#63c24b" /></g>
                        <ellipse cx="130" cy="180" rx="98" ry="13" fill="#6f7d78" />
                        <ellipse cx="130" cy="176" rx="84" ry="8" fill="#98a6a0" />
                    </g>
                    <g transform="translate(260 0)">
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 34 182;5 34 182;-5 34 182" dur="2.8s" repeatCount="indefinite" />}<path d="M24 182 Q21 166 15 156 Q26 169 31 182 Z" fill="#2f8f3a" /><path d="M31 182 Q31 159 32 144 Q36 163 38 182 Z" fill="#46ad45" /><path d="M38 182 Q41 165 49 153 Q46 168 45 182 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 228 181;5 228 181;-5 228 181" dur="3.4s" repeatCount="indefinite" />}<path d="M218 181 Q215 165 209 155 Q220 168 225 181 Z" fill="#2f8f3a" /><path d="M225 181 Q225 158 226 143 Q230 162 232 181 Z" fill="#46ad45" /><path d="M232 181 Q235 164 243 152 Q240 166 239 181 Z" fill="#63c24b" /></g>
                        <ellipse cx="130" cy="180" rx="98" ry="13" fill="#6f7d78" />
                        <ellipse cx="130" cy="176" rx="84" ry="8" fill="#98a6a0" />
                    </g>
                </g>
            </g>
      ) : null}
            <g transform={direction === 'left' ? 'translate(260 0) scale(-1 1)' : undefined}>
                <ellipse cx="130" cy="171" rx="62" ry="7" fill="#00290f" opacity=".22">{motion && <animate attributeName="rx" values="62;62;66;46;34;48;66;62;62" {...timing} />}</ellipse>
                <g transform="translate(0 0)">{motion && <animateTransform attributeName="transform" type="translate" values="0 0;0 0;-3 8;6 -18;12 -36;12 -14;7 8;2 -2;0 0" {...timing} />}<g transform="rotate(0 120 135)">{motion && <animateTransform attributeName="transform" type="rotate" values="0 120 135;0 120 135;3 120 135;-20 120 135;-6 120 135;12 120 135;3 120 135;-1 120 135;0 120 135" {...timing} />}<g transform="translate(13 -6)">
                    <path d="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" fill="none" stroke="#155c29" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M94 147 L126 156 M94 147 L124 160 M94 147 L133 155;M52 142 L32 150 M52 142 L30 154 M52 142 L39 149;M56 148 L36 150 M56 148 L34 154 M56 148 L43 149;M84 144 L78 160 M84 144 L76 164 M84 144 L85 159;M90 148 L118 156 M90 148 L116 160 M90 148 L125 155;M92 155 L122 166 M92 155 L120 170 M92 155 L129 165;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" {...timing} />}</path>
                    <path d="M130 124 L92 154" fill="none" stroke="#155c29" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M130 124 L92 154;M130 124 L92 154;M134 118 L94 147;M76 140 L52 142;M78 132 L56 148;M116 142 L84 144;M132 118 L90 148;M130 124 L92 155;M130 124 L92 154" {...timing} />}</path>
                    <path d="M102 132 L130 124" fill="none" stroke="#155c29" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M102 132 L130 124;M102 132 L130 124;M102 132 L134 118;M102 132 L76 140;M102 132 L78 132;M102 132 L116 142;M102 132 L132 118;M102 132 L130 124;M102 132 L130 124" {...timing} />}</path>
                    <path d="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" fill="none" stroke="#23803a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M94 147 L126 156 M94 147 L124 160 M94 147 L133 155;M52 142 L32 150 M52 142 L30 154 M52 142 L39 149;M56 148 L36 150 M56 148 L34 154 M56 148 L43 149;M84 144 L78 160 M84 144 L76 164 M84 144 L85 159;M90 148 L118 156 M90 148 L116 160 M90 148 L125 155;M92 155 L122 166 M92 155 L120 170 M92 155 L129 165;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" {...timing} />}</path>
                    <path d="M130 124 L92 154" fill="none" stroke="#23803a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M130 124 L92 154;M130 124 L92 154;M134 118 L94 147;M76 140 L52 142;M78 132 L56 148;M116 142 L84 144;M132 118 L90 148;M130 124 L92 155;M130 124 L92 154" {...timing} />}</path>
                    <path d="M102 132 L130 124" fill="none" stroke="#23803a" strokeWidth="23" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M102 132 L130 124;M102 132 L130 124;M102 132 L134 118;M102 132 L76 140;M102 132 L78 132;M102 132 L116 142;M102 132 L132 118;M102 132 L130 124;M102 132 L130 124" {...timing} />}</path>
                    <path d="M164 126 L160 148 L168 163" fill="none" stroke="#155c29" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M164 126 L160 148 L168 163;M164 126 L160 148 L168 163;M164 126 L154 146 L170 155;M164 126 L160 148 L146 156;M164 126 L182 140 L196 150;M164 126 L180 144 L190 162;M164 126 L170 142 L172 155;M164 126 L161 148 L168 165;M164 126 L160 148 L168 163" {...timing} />}</path>
                    <path d="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" fill="none" stroke="#155c29" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M170 155 L181 156 M170 155 L178 159 M170 155 L172 160;M146 156 L157 157 M146 156 L154 160 M146 156 L148 161;M196 150 L207 151 M196 150 L204 154 M196 150 L198 155;M190 162 L201 163 M190 162 L198 166 M190 162 L192 167;M172 155 L183 156 M172 155 L180 159 M172 155 L174 160;M168 165 L179 166 M168 165 L176 169 M168 165 L170 170;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" {...timing} />}</path>
                    <path d="M164 126 L160 148 L168 163" fill="none" stroke="#23803a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M164 126 L160 148 L168 163;M164 126 L160 148 L168 163;M164 126 L154 146 L170 155;M164 126 L160 148 L146 156;M164 126 L182 140 L196 150;M164 126 L180 144 L190 162;M164 126 L170 142 L172 155;M164 126 L161 148 L168 165;M164 126 L160 148 L168 163" {...timing} />}</path>
                    <path d="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" fill="none" stroke="#23803a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M170 155 L181 156 M170 155 L178 159 M170 155 L172 160;M146 156 L157 157 M146 156 L154 160 M146 156 L148 161;M196 150 L207 151 M196 150 L204 154 M196 150 L198 155;M190 162 L201 163 M190 162 L198 166 M190 162 L192 167;M172 155 L183 156 M172 155 L180 159 M172 155 L174 160;M168 165 L179 166 M168 165 L176 169 M168 165 L170 170;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" {...timing} />}</path>
                </g>
                    <circle cx="171" cy="78" r="14" fill="#2c9440" />
                    <circle cx="172" cy="77" r="9" fill="#fff" />
                    <circle cx="174.0" cy="77" r="6.1" fill="#f5b91d" />
                    <circle cx="174.7" cy="77" r="4.0" fill="#0d1d0d" />
                    <circle cx="172.0" cy="74.3" r="2.0" fill="#fff" />
                    <path d="M80 136C80 108 108 90 136 88C137 70 148 62 160 66C184 70 204 92 201 105C199 118 186 126 176 132C164 146 142 152 116 150C94 150 80 146 80 136Z" fill="#46b843" stroke="#1c6b30" strokeWidth="2" />
                    <path d="M112 148C122 130 150 120 189 120C181 126 178 129 175 133C163 146 140 152 112 148Z" fill="#dcf291" />
                    <circle cx="146" cy="81" r="19" fill="#46b843" />
                    <circle cx="148" cy="80" r="13.5" fill="#fff" />
                    <circle cx="151.0" cy="80" r="9.2" fill="#f5b91d" />
                    <circle cx="152.1" cy="80" r="5.9" fill="#0d1d0d" />
                    <circle cx="148.0" cy="76.0" r="3.0" fill="#fff" />
                    <circle cx="106" cy="112" r="5" fill="#2a8a38" />
                    <circle cx="120" cy="101" r="3.5" fill="#2a8a38" />
                    <ellipse cx="166" cy="110" rx="7" ry="4" fill="#ff8b8b" opacity=".6" />
                    <circle cx="194" cy="95" r="2" fill="#10441e" />
                    <path d="M169 115Q186 118 199 106" fill="none" stroke="#10441e" strokeWidth="3" strokeLinecap="round" />
                    <path d="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" fill="none" stroke="#1c6b30" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M94 147 L126 156 M94 147 L124 160 M94 147 L133 155;M52 142 L32 150 M52 142 L30 154 M52 142 L39 149;M56 148 L36 150 M56 148 L34 154 M56 148 L43 149;M84 144 L78 160 M84 144 L76 164 M84 144 L85 159;M90 148 L118 156 M90 148 L116 160 M90 148 L125 155;M92 155 L122 166 M92 155 L120 170 M92 155 L129 165;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" {...timing} />}</path>
                    <path d="M130 124 L92 154" fill="none" stroke="#1c6b30" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M130 124 L92 154;M130 124 L92 154;M134 118 L94 147;M76 140 L52 142;M78 132 L56 148;M116 142 L84 144;M132 118 L90 148;M130 124 L92 155;M130 124 L92 154" {...timing} />}</path>
                    <path d="M102 132 L130 124" fill="none" stroke="#1c6b30" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M102 132 L130 124;M102 132 L130 124;M102 132 L134 118;M102 132 L76 140;M102 132 L78 132;M102 132 L116 142;M102 132 L132 118;M102 132 L130 124;M102 132 L130 124" {...timing} />}</path>
                    <path d="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" fill="none" stroke="#56c94a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163;M94 147 L126 156 M94 147 L124 160 M94 147 L133 155;M52 142 L32 150 M52 142 L30 154 M52 142 L39 149;M56 148 L36 150 M56 148 L34 154 M56 148 L43 149;M84 144 L78 160 M84 144 L76 164 M84 144 L85 159;M90 148 L118 156 M90 148 L116 160 M90 148 L125 155;M92 155 L122 166 M92 155 L120 170 M92 155 L129 165;M92 154 L122 164 M92 154 L120 168 M92 154 L129 163" {...timing} />}</path>
                    <path d="M130 124 L92 154" fill="none" stroke="#56c94a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M130 124 L92 154;M130 124 L92 154;M134 118 L94 147;M76 140 L52 142;M78 132 L56 148;M116 142 L84 144;M132 118 L90 148;M130 124 L92 155;M130 124 L92 154" {...timing} />}</path>
                    <path d="M102 132 L130 124" fill="none" stroke="#56c94a" strokeWidth="23" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M102 132 L130 124;M102 132 L130 124;M102 132 L134 118;M102 132 L76 140;M102 132 L78 132;M102 132 L116 142;M102 132 L132 118;M102 132 L130 124;M102 132 L130 124" {...timing} />}</path>
                    <path d="M164 126 L160 148 L168 163" fill="none" stroke="#1c6b30" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M164 126 L160 148 L168 163;M164 126 L160 148 L168 163;M164 126 L154 146 L170 155;M164 126 L160 148 L146 156;M164 126 L182 140 L196 150;M164 126 L180 144 L190 162;M164 126 L170 142 L172 155;M164 126 L161 148 L168 165;M164 126 L160 148 L168 163" {...timing} />}</path>
                    <path d="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" fill="none" stroke="#1c6b30" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M170 155 L181 156 M170 155 L178 159 M170 155 L172 160;M146 156 L157 157 M146 156 L154 160 M146 156 L148 161;M196 150 L207 151 M196 150 L204 154 M196 150 L198 155;M190 162 L201 163 M190 162 L198 166 M190 162 L192 167;M172 155 L183 156 M172 155 L180 159 M172 155 L174 160;M168 165 L179 166 M168 165 L176 169 M168 165 L170 170;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" {...timing} />}</path>
                    <path d="M164 126 L160 148 L168 163" fill="none" stroke="#56c94a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M164 126 L160 148 L168 163;M164 126 L160 148 L168 163;M164 126 L154 146 L170 155;M164 126 L160 148 L146 156;M164 126 L182 140 L196 150;M164 126 L180 144 L190 162;M164 126 L170 142 L172 155;M164 126 L161 148 L168 165;M164 126 L160 148 L168 163" {...timing} />}</path>
                    <path d="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" fill="none" stroke="#56c94a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">{motion && <animate attributeName="d" values="M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168;M170 155 L181 156 M170 155 L178 159 M170 155 L172 160;M146 156 L157 157 M146 156 L154 160 M146 156 L148 161;M196 150 L207 151 M196 150 L204 154 M196 150 L198 155;M190 162 L201 163 M190 162 L198 166 M190 162 L192 167;M172 155 L183 156 M172 155 L180 159 M172 155 L174 160;M168 165 L179 166 M168 165 L176 169 M168 165 L170 170;M168 163 L179 164 M168 163 L176 167 M168 163 L170 168" {...timing} />}</path>
                </g>
                </g>
            </g>
      {showBase ? (
            <g mask={fade}>
                <g>{motion && <animateTransform attributeName="transform" type="translate" values={direction === 'left' ? '0 0;0 0;260 0;260 0' : '0 0;0 0;-260 0;-260 0'} keyTimes="0;0.26;0.75;1" dur="2s" repeatCount="indefinite" />}
                    <g transform="translate(-260 0)">
                        <ellipse cx="34" cy="190" rx="27" ry="12" fill="#6f7d78" />
                        <ellipse cx="34" cy="186" rx="23" ry="7" fill="#98a6a0" />
                        <ellipse cx="229" cy="190" rx="24" ry="11" fill="#6f7d78" />
                        <ellipse cx="229" cy="187" rx="21" ry="7" fill="#98a6a0" />
                        <ellipse cx="62" cy="199" rx="13" ry="7" fill="#6f7d78" />
                        <ellipse cx="62" cy="197" rx="11" ry="4" fill="#98a6a0" />
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 14 198;5 14 198;-5 14 198" dur="2.3s" repeatCount="indefinite" />}<path d="M4 198 Q1 182 -5 172 Q6 185 11 198 Z" fill="#2f8f3a" /><path d="M11 198 Q11 175 12 160 Q16 179 18 198 Z" fill="#46ad45" /><path d="M18 198 Q21 181 29 169 Q26 184 25 198 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 248 199;5 248 199;-5 248 199" dur="2.6s" repeatCount="indefinite" />}<path d="M238 199 Q235 183 229 173 Q240 186 245 199 Z" fill="#2f8f3a" /><path d="M245 199 Q245 176 246 161 Q250 180 252 199 Z" fill="#46ad45" /><path d="M252 199 Q255 182 263 170 Q260 184 259 199 Z" fill="#63c24b" /></g>
                    </g>
                    <g transform="translate(0 0)">
                        <ellipse cx="34" cy="190" rx="27" ry="12" fill="#6f7d78" />
                        <ellipse cx="34" cy="186" rx="23" ry="7" fill="#98a6a0" />
                        <ellipse cx="229" cy="190" rx="24" ry="11" fill="#6f7d78" />
                        <ellipse cx="229" cy="187" rx="21" ry="7" fill="#98a6a0" />
                        <ellipse cx="62" cy="199" rx="13" ry="7" fill="#6f7d78" />
                        <ellipse cx="62" cy="197" rx="11" ry="4" fill="#98a6a0" />
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 14 198;5 14 198;-5 14 198" dur="2.3s" repeatCount="indefinite" />}<path d="M4 198 Q1 182 -5 172 Q6 185 11 198 Z" fill="#2f8f3a" /><path d="M11 198 Q11 175 12 160 Q16 179 18 198 Z" fill="#46ad45" /><path d="M18 198 Q21 181 29 169 Q26 184 25 198 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 248 199;5 248 199;-5 248 199" dur="2.6s" repeatCount="indefinite" />}<path d="M238 199 Q235 183 229 173 Q240 186 245 199 Z" fill="#2f8f3a" /><path d="M245 199 Q245 176 246 161 Q250 180 252 199 Z" fill="#46ad45" /><path d="M252 199 Q255 182 263 170 Q260 184 259 199 Z" fill="#63c24b" /></g>
                    </g>
                    <g transform="translate(260 0)">
                        <ellipse cx="34" cy="190" rx="27" ry="12" fill="#6f7d78" />
                        <ellipse cx="34" cy="186" rx="23" ry="7" fill="#98a6a0" />
                        <ellipse cx="229" cy="190" rx="24" ry="11" fill="#6f7d78" />
                        <ellipse cx="229" cy="187" rx="21" ry="7" fill="#98a6a0" />
                        <ellipse cx="62" cy="199" rx="13" ry="7" fill="#6f7d78" />
                        <ellipse cx="62" cy="197" rx="11" ry="4" fill="#98a6a0" />
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 14 198;5 14 198;-5 14 198" dur="2.3s" repeatCount="indefinite" />}<path d="M4 198 Q1 182 -5 172 Q6 185 11 198 Z" fill="#2f8f3a" /><path d="M11 198 Q11 175 12 160 Q16 179 18 198 Z" fill="#46ad45" /><path d="M18 198 Q21 181 29 169 Q26 184 25 198 Z" fill="#63c24b" /></g>
                        <g>{motion && <animateTransform attributeName="transform" type="rotate" values="-5 248 199;5 248 199;-5 248 199" dur="2.6s" repeatCount="indefinite" />}<path d="M238 199 Q235 183 229 173 Q240 186 245 199 Z" fill="#2f8f3a" /><path d="M245 199 Q245 176 246 161 Q250 180 252 199 Z" fill="#46ad45" /><path d="M252 199 Q255 182 263 170 Q260 184 259 199 Z" fill="#63c24b" /></g>
                    </g>
                </g>
            </g>
      ) : null}
        </svg>
    );
}

export default FrogMascot;