import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FrogMascot } from '../components/common/FrogMascot';
import { useAppSelector } from '../store';

const PADS = [
  { to: '/resume', title: 'LaTeX Studio' },
  { to: '/templates', title: 'Templates' },
  { to: '/ats', title: 'ATS Checker' },
  { to: '/interviewer', title: 'AI Interviewer' },
];

const STYLES = `
@keyframes nf-leap-from-left {
  0%, 14% { transform: translateX(calc(-50% - 140px)) }
  72%, 100% { transform: translateX(-50%) }
}
@keyframes nf-leap-from-right {
  0%, 14% { transform: translateX(calc(-50% + 140px)) }
  72%, 100% { transform: translateX(-50%) }
}
@keyframes nf-ripple { from { transform: scale(.72); opacity: .65 } to { transform: scale(1.55); opacity: 0 } }
.nf-frog-idle { transform: translateX(-50%) }
.nf-frog-right { transform: translateX(-50%); animation: nf-leap-from-left .88s cubic-bezier(.32, .72, .24, 1) }
.nf-frog-left { transform: translateX(-50%); animation: nf-leap-from-right .88s cubic-bezier(.32, .72, .24, 1) }
.nf-ripple { animation: nf-ripple 1.6s ease-out infinite }
@media (prefers-reduced-motion: reduce) {
  .nf-frog-right, .nf-frog-left, .nf-ripple { animation: none }
  .nf-ripple { display: none }
}
`;

export function NotFoundPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [hopState, setHopState] = useState<{
    index: number;
    dir: 'right' | 'left';
    hopKey: number;
  }>({ index: 0, dir: 'right', hopKey: 0 });

  const pads = [
    isAuthenticated ? { to: '/dashboard', title: 'Dashboard' } : { to: '/login', title: 'Sign In' },
    ...PADS,
  ];

  const handlePadEnter = (targetIdx: number) => {
    setHopState((prev) => {
      if (prev.index === targetIdx) return prev;
      return {
        index: targetIdx,
        dir: targetIdx < prev.index ? 'left' : 'right',
        hopKey: prev.hopKey + 1,
      };
    });
  };

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-between gap-10 px-5 py-8 overflow-hidden text-center text-white"
      style={{ background: 'radial-gradient(ellipse at 50% 100%, #00873a, #006b2c 45%, #00391a)' }}
    >
      <style>{STYLES}</style>

      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        className="self-start font-label text-label-lg font-semibold hover:underline underline-offset-4"
      >
        Go Back
      </button>

      <div>
        <p className="font-display font-extrabold leading-none tracking-tighter text-[8.5rem] sm:text-[15rem] text-[#b8f26b]">
          404
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-bold">
          Galat lily pad par kood gaye!
        </h1>
        <p className="mt-3 font-body text-body-lg text-white/80 break-all">
          <code>{pathname}</code> naam ka koi page nahi hai. Neeche se sahi jagah chunein.
        </p>
      </div>

      <nav aria-label="Pages" className="w-full max-w-5xl">
        <ul className="flex flex-wrap justify-center items-end gap-x-6 gap-y-20 pt-28 sm:pt-36 pb-2">
          {pads.map((pad, i) => {
            const isActive = hopState.index === i;
            return (
              <li key={pad.to} className={i % 2 ? 'sm:mb-8' : ''}>
                <Link
                  to={pad.to}
                  onMouseEnter={() => handlePadEnter(i)}
                  onFocus={() => handlePadEnter(i)}
                  className="relative flex items-center justify-center w-40 sm:w-44 h-20 sm:h-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white rounded-[50%]"
                >
                  {isActive && (
                    <>
                      <span
                        aria-hidden="true"
                        className="nf-ripple absolute inset-0 rounded-[50%] border-2 border-[#b8f26b]"
                      />
                      <div
                        key={hopState.hopKey}
                        className={`absolute left-1/2 bottom-10 sm:bottom-11 z-10 pointer-events-none ${
                          hopState.hopKey === 0
                            ? 'nf-frog-idle'
                            : hopState.dir === 'left'
                              ? 'nf-frog-left'
                              : 'nf-frog-right'
                        }`}
                      >
                        <FrogMascot
                          direction={hopState.dir}
                          showBase={false}
                          jumpMode={hopState.hopKey === 0 ? 'idle' : 'once'}
                          triggerKey={hopState.hopKey}
                          className="w-32 sm:w-40 drop-shadow-[0_8px_12px_rgba(0,25,10,0.38)]"
                        />
                      </div>
                    </>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[50%] transition-colors duration-200"
                    style={{
                      background: isActive ? '#b8f26b' : '#2fa35a',
                      clipPath: 'polygon(0 0, 62% 0, 52% 45%, 82% 0, 100% 0, 100% 100%, 0 100%)',
                    }}
                  />
                  <span className="relative mt-4 font-label text-label-lg font-bold text-[#00290f]">
                    {pad.title}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </main>
  );
}
