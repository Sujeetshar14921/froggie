import { useState } from 'react';
import type React from 'react';
import type { CameraStatus, FacePresenceStatus } from '@/features/interviewer/hooks/useInterviewerMedia';
import type { ProctorEventItem } from '@/features/interviewer/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface ProctorCameraPanelProps {
  proctoringEnabled: boolean;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  cameraVisibilityOk: boolean;
  faceStatus: FacePresenceStatus;
  motionLevelPct: number;
  integrityScorePct: number;
  proctorEvents: ProctorEventItem[];
  activeWarningAlert: ProctorEventItem | null;
  onDismissWarning: () => void;
  attachVideoElement: (el: HTMLVideoElement | null) => void;
  onRetryCamera: () => void;
  isDragging?: boolean;
  onDragPointerDown?: (event: React.PointerEvent) => void;
  onResetPosition?: () => void;
}

const FACE_BADGE_MAP: Record<FacePresenceStatus, { label: string; dotClass: string }> = {
  ok: { label: 'Cam Live', dotClass: 'bg-emerald-400 animate-pulse' },
  movement: { label: 'Moving Too Much', dotClass: 'bg-amber-400 animate-ping' },
  away: { label: 'Face Away', dotClass: 'bg-rose-500 animate-ping' },
  multiple: { label: 'Multiple Faces', dotClass: 'bg-rose-500 animate-ping' },
  dark: { label: 'Covered', dotClass: 'bg-amber-400 animate-pulse' },
};

export function ProctorCameraPanel({
  proctoringEnabled,
  cameraStatus,
  cameraError,
  cameraVisibilityOk,
  faceStatus,
  motionLevelPct,
  integrityScorePct,
  proctorEvents,
  activeWarningAlert,
  onDismissWarning,
  attachVideoElement,
  onRetryCamera,
  isDragging = false,
  onDragPointerDown,
  onResetPosition,
}: ProctorCameraPanelProps) {
  const [minimizedMobile, setMinimizedMobile] = useState(false);

  if (!proctoringEnabled) {
    return (
      <aside
        aria-label="Camera Proctor Status"
        onPointerDown={onDragPointerDown}
        onDoubleClick={onResetPosition}
        title="Drag to move proctor widget anywhere (double-click to reset)"
        className={cn(
          'rounded-2xl border border-dashed border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/90 dark:bg-dark-surface-container-low/90 backdrop-blur-sm shadow-sm px-3.5 py-2.5 text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2 touch-none select-none',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        <span className="material-symbols-outlined text-[15px] opacity-60 shrink-0" aria-hidden="true">
          drag_indicator
        </span>
        <span className="material-symbols-outlined text-[16px] opacity-70" aria-hidden="true">
          videocam_off
        </span>
        <span>Camera Proctoring Off</span>
      </aside>
    );
  }

  const hudMeta =
    cameraStatus !== 'active'
      ? { label: 'Cam Standby', dotClass: 'bg-amber-400 animate-pulse' }
      : !cameraVisibilityOk
        ? FACE_BADGE_MAP.dark
        : FACE_BADGE_MAP[faceStatus];

  const hasLiveWarning = Boolean(activeWarningAlert);

  return (
    <aside
      aria-label="Live Webcam Proctoring"
      onPointerDown={onDragPointerDown}
      onDoubleClick={(e) => {
        const targetEl = e.target as HTMLElement | null;
        if (!targetEl?.closest('button')) onResetPosition?.();
      }}
      className={cn(
        'flex flex-col gap-2 touch-none select-none',
        isDragging && 'opacity-95',
      )}
    >
      {/* Mobile Minimized Pill (keeps video stream mounted invisibly so face proctoring never stops) */}
      {minimizedMobile ? (
        <button
          type="button"
          onClick={() => setMinimizedMobile(false)}
          className={cn(
            'sm:hidden rounded-full border bg-neutral-950/90 text-white px-2.5 py-1.5 shadow-lg flex items-center justify-between gap-1.5 text-[10px] font-label',
            hasLiveWarning ? 'border-rose-500 ring-2 ring-rose-500/40' : 'border-white/20',
          )}
          title="Expand proctor camera preview"
        >
          <span className="inline-flex items-center gap-1 min-w-0">
            <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', hudMeta.dotClass)} aria-hidden="true" />
            <span className="truncate">{integrityScorePct}% Trust</span>
          </span>
          <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
            open_in_full
          </span>
        </button>
      ) : null}

      {/* Sleek PiP Live Video Viewport */}
      <div
        title="Drag to move proctor window anywhere (double-click to snap back)"
        className={cn(
          'relative aspect-video rounded-2xl overflow-hidden border bg-neutral-950 shadow-lg flex items-center justify-center transition-all',
          minimizedMobile && 'w-px h-px opacity-0 pointer-events-none absolute sm:relative sm:w-auto sm:h-auto sm:opacity-100 sm:pointer-events-auto',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
          hasLiveWarning
            ? 'border-2 border-rose-500 ring-2 ring-rose-500/40'
            : 'border-light-outline-variant/70 dark:border-dark-outline-variant/70',
        )}
      >
        <video
          ref={attachVideoElement}
          autoPlay
          muted
          playsInline
          className={cn(
            'w-full h-full object-cover scale-x-[-1]',
            cameraStatus !== 'active' && 'hidden',
          )}
        />

        {/* Mobile Minimize Toggle Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMinimizedMobile(true);
          }}
          aria-label="Minimize proctor camera view"
          title="Minimize camera on mobile"
          className="sm:hidden absolute bottom-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            close_fullscreen
          </span>
        </button>

        {/* Top Floating Glass Badges directly on Camera Feed */}
        <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-white text-[10px] font-label">
            <span className={cn('w-1.5 h-1.5 rounded-full', hudMeta.dotClass)} aria-hidden="true" />
            <span>{hudMeta.label}</span>
          </span>

          <span
            className={cn(
              'px-2 py-0.5 rounded-full backdrop-blur-xs text-[10px] font-label font-semibold tabular-nums',
              integrityScorePct >= 88
                ? 'bg-emerald-500/80 text-white'
                : integrityScorePct >= 70
                  ? 'bg-amber-500/85 text-black'
                  : 'bg-rose-600/90 text-white',
            )}
          >
            {integrityScorePct}% Trust
          </span>
        </div>

        {/* Bottom Motion Activity Meter while Camera Active */}
        {cameraStatus === 'active' && (
          <div className="absolute bottom-1.5 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-white text-[9px] font-label">
              <span>Motion</span>
              <span className="w-12 h-1 rounded-full bg-white/25 overflow-hidden">
                <span
                  className={cn(
                    'block h-full transition-all',
                    motionLevelPct >= 50
                      ? 'bg-rose-400'
                      : motionLevelPct >= 28
                        ? 'bg-amber-400'
                        : 'bg-emerald-400',
                  )}
                  style={{ width: `${Math.min(100, Math.max(6, motionLevelPct))}%` }}
                />
              </span>
            </div>
          </div>
        )}

        {/* Standby / Permission Overlay when Camera Inactive */}
        {cameraStatus !== 'active' && (
          <div className="p-4 pt-8 text-center flex flex-col items-center gap-2 text-white/90">
            <span className="material-symbols-outlined text-[24px] opacity-80" aria-hidden="true">
              {cameraStatus === 'requesting' ? 'hourglass_top' : 'videocam'}
            </span>
            <p className="font-body text-[11px] max-w-[190px] leading-snug opacity-85">
              {cameraStatus === 'requesting'
                ? 'Allow camera access...'
                : cameraError || 'Camera enables when interview starts.'}
            </p>
            {(cameraStatus === 'denied' || cameraStatus === 'off') && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetryCamera}
                className="rounded-full text-[11px] py-1 px-3 border-white/40 bg-white/10 text-white hover:bg-white/20 dark:border-white/40 dark:bg-white/10 dark:text-white"
              >
                Enable Cam
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Immediate Live Proctor Warning Card */}
      {activeWarningAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className={cn(
            'rounded-xl px-2.5 py-2 text-[11px] border shadow-md flex items-start justify-between gap-2 animate-pulse',
            activeWarningAlert.severity === 'critical'
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-amber-500 text-neutral-950 border-amber-300',
          )}
        >
          <div className="flex items-start gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[15px] shrink-0 mt-0.5" aria-hidden="true">
              warning
            </span>
            <span className="font-label leading-tight">{activeWarningAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissWarning}
            aria-label="Dismiss proctor warning"
            className="shrink-0 opacity-85 hover:opacity-100"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Compact Proctor Violation History Log */}
      {proctorEvents.length > 0 && !minimizedMobile && (
        <div className="hidden sm:flex max-h-24 overflow-y-auto overscroll-contain flex-col gap-1">
          {proctorEvents.slice(0, 5).map((ev) => (
            <div
              key={ev.id}
              className={cn(
                'rounded-lg px-2 py-1 text-[10px] flex items-center justify-between gap-2',
                ev.severity === 'critical'
                  ? 'bg-light-error-container/60 text-light-on-error-container dark:bg-dark-error-container/45'
                  : 'bg-warning-container/70 text-on-warning-container',
              )}
            >
              <span className="truncate font-body">{ev.message}</span>
              <span className="shrink-0 font-mono font-bold">-{ev.deductionPct}%</span>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
