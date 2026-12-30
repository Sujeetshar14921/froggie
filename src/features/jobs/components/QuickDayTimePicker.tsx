import { useMemo } from 'react';
import { buildUpcomingDayChoices, formatScheduledDateTime } from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';

const QUICK_TIME_SLOTS = [
  { value: '10:00', label: '10:00 AM' },
  { value: '11:00', label: '11:00 AM' },
  { value: '12:00', label: '12:00 PM' },
  { value: '14:00', label: '2:00 PM' },
  { value: '15:00', label: '3:00 PM' },
  { value: '16:00', label: '4:00 PM' },
  { value: '17:00', label: '5:00 PM' },
  { value: '18:00', label: '6:00 PM' },
];

interface QuickDayTimePickerProps {
  /** Local datetime string: `YYYY-MM-DDTHH:mm` or `""` */
  value: string;
  onChange: (nextLocalValue: string) => void;
}

function splitLocalDateTime(value: string): { datePart: string; timePart: string } {
  if (!value || !value.includes('T')) {
    return { datePart: '', timePart: '' };
  }
  const [datePart, rawTime] = value.split('T');
  return {
    datePart: datePart ?? '',
    timePart: (rawTime ?? '').slice(0, 5),
  };
}

export function QuickDayTimePicker({ value, onChange }: QuickDayTimePickerProps) {
  const dayChoices = useMemo(() => buildUpcomingDayChoices(6), []);
  const { datePart, timePart } = splitLocalDateTime(value);

  const selectDate = (nextDate: string) => {
    if (!nextDate) {
      onChange('');
      return;
    }
    onChange(`${nextDate}T${timePart || '11:00'}`);
  };

  const selectTime = (nextTime: string) => {
    if (!nextTime) return;
    const targetDate = datePart || dayChoices[1]?.dateStr || dayChoices[0]?.dateStr || '';
    if (!targetDate) return;
    onChange(`${targetDate}T${nextTime}`);
  };

  const previewIso = useMemo(() => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }, [value]);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Quick Day Tiles */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span>1. Pick Day</span>
          {value ? (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-light-error dark:text-dark-error hover:underline"
            >
              Clear date
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {dayChoices.map((day) => {
            const selected = datePart === day.dateStr;
            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => selectDate(day.dateStr)}
                className={cn(
                  'rounded-lg border px-2 py-1.5 text-center transition-all',
                  selected
                    ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container dark:border-dark-primary dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold shadow-xs'
                    : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary',
                )}
              >
                <div className="font-label text-[11px] leading-tight">{day.topLabel}</div>
                <div className="font-body text-[10px] opacity-80">{day.subLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Time Slots + Custom Date/Time Fallback */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
          2. Pick Time Slot
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {QUICK_TIME_SLOTS.map((slot) => {
            const selected = timePart === slot.value;
            return (
              <button
                key={slot.value}
                type="button"
                onClick={() => selectTime(slot.value)}
                className={cn(
                  'rounded-md border px-2 py-1 font-label text-[11px] transition-colors',
                  selected
                    ? 'border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary font-semibold'
                    : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary',
                )}
              >
                {slot.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <label className="flex items-center gap-1.5 rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 text-[11px]">
            <span className="text-light-on-surface-variant shrink-0">Other day:</span>
            <input
              type="date"
              aria-label="Custom round date"
              value={datePart}
              onChange={(e) => selectDate(e.target.value)}
              className="w-full min-w-0 bg-transparent text-[11px] focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5 rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 text-[11px]">
            <span className="text-light-on-surface-variant shrink-0">Exact time:</span>
            <input
              type="time"
              aria-label="Custom round time"
              value={timePart}
              onChange={(e) => selectTime(e.target.value)}
              className="w-full min-w-0 bg-transparent text-[11px] focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Live Preview Chip */}
      <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-label">
        <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Scheduled Slot:
        </span>
        <span className="font-semibold text-light-primary dark:text-dark-primary">
          {previewIso ? formatScheduledDateTime(previewIso) : 'No time set yet (optional)'}
        </span>
      </div>
    </div>
  );
}
