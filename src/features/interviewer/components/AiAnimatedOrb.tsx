import { cn } from '@/shared/utils/cn';

export type AiOrbState = 'ready' | 'speaking' | 'listening' | 'thinking';

interface AiAnimatedOrbProps {
  state: AiOrbState;
  size?: 'md' | 'lg';
}

const WAVE_DELAYS_MS = [0, 140, 280, 140, 0] as const;

export function AiAnimatedOrb({ state, size = 'lg' }: AiAnimatedOrbProps) {
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';
  const isActiveRipple = isSpeaking || isListening;

  const wrapperSizeClass = size === 'lg' ? 'w-28 h-28 sm:w-32 sm:h-32' : 'w-20 h-20';
  const coreSizeClass = size === 'lg' ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-16 h-16';

  const coreGradient = isListening
    ? 'from-rose-400 via-emerald-500 to-teal-500'
    : isThinking
      ? 'from-violet-500 via-teal-500 to-emerald-400'
      : 'from-emerald-400 via-teal-500 to-cyan-500';

  const rippleRingColor = isListening
    ? 'border-rose-400/50'
    : 'border-emerald-400/55';

  return (
    <div
      className={cn('relative flex items-center justify-center select-none', wrapperSizeClass)}
      aria-label={`AI Assistant status: ${state}`}
    >
      {/* Concentric expanding ripple halos while talking or listening */}
      {isActiveRipple && (
        <>
          <span
            aria-hidden="true"
            className={cn('absolute inset-1 rounded-full border-2', rippleRingColor)}
            style={{ animation: 'froggie-orb-ripple 1.8s ease-out infinite' }}
          />
          <span
            aria-hidden="true"
            className={cn('absolute inset-1 rounded-full border-2', rippleRingColor)}
            style={{ animation: 'froggie-orb-ripple 1.8s ease-out 0.7s infinite' }}
          />
        </>
      )}

      {/* Luminous Spherical AI Core */}
      <div
        className={cn(
          'relative rounded-full overflow-hidden flex items-center justify-center shadow-lg',
          coreSizeClass,
        )}
        style={{
          animation: isActiveRipple
            ? 'froggie-orb-breathe 1.3s ease-in-out infinite'
            : 'froggie-orb-breathe 3.4s ease-in-out infinite',
        }}
      >
        {/* Rotating Swirling Fluid Aura Layer */}
        <div
          aria-hidden="true"
          className={cn('absolute -inset-4 bg-gradient-to-tr opacity-95', coreGradient)}
          style={{
            animation: isThinking
              ? 'froggie-orb-spin 2.2s linear infinite'
              : isActiveRipple
                ? 'froggie-orb-spin 4s linear infinite'
                : 'froggie-orb-spin 9s linear infinite',
          }}
        />

        {/* Soft Inner Ambient Depth Glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0.06)_48%,rgba(0,0,0,0.22)_100%)]"
        />

        {/* Center Voice Equalizer / Thinking / Ready Motif */}
        <div className="relative z-10 flex items-center justify-center gap-1 h-8">
          {isThinking ? (
            <span
              className="w-7 h-7 rounded-full border-[2.5px] border-white/85 border-t-transparent animate-spin"
              aria-hidden="true"
            />
          ) : (
            WAVE_DELAYS_MS.map((delayMs, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={cn(
                  'w-1 rounded-full bg-white/95 shadow-xs transition-all',
                  idx === 2 ? 'h-7' : idx === 1 || idx === 3 ? 'h-5' : 'h-3.5',
                )}
                style={{
                  animation: isActiveRipple
                    ? `froggie-wave-bar 0.72s ease-in-out ${delayMs}ms infinite`
                    : `froggie-wave-bar 2.4s ease-in-out ${delayMs}ms infinite`,
                }}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
