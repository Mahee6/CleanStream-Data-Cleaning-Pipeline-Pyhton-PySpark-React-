import clsx from 'clsx';

const STATUS_CONFIG = {
  draft: {
    label: 'Draft',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    pulse: false,
  },
  active: {
    label: 'Active',
    dot: 'bg-success-600',
    badge: 'bg-success-50 text-success-700 border-success-100',
    pulse: false,
  },
  running: {
    label: 'Running',
    dot: 'bg-primary-600',
    badge: 'bg-primary-50 text-primary-700 border-primary-100',
    pulse: true,
  },
  success: {
    label: 'Success',
    dot: 'bg-success-600',
    badge: 'bg-success-50 text-success-700 border-success-100',
    pulse: false,
  },
  failed: {
    label: 'Failed',
    dot: 'bg-error-600',
    badge: 'bg-error-50 text-error-700 border-error-100',
    pulse: false,
  },
  paused: {
    label: 'Paused',
    dot: 'bg-warning-600',
    badge: 'bg-warning-50 text-warning-700 border-warning-100',
    pulse: false,
  },
  pending: {
    label: 'Pending',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    pulse: false,
  },
};

export default function StatusBadge({ status, className }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.draft;

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border',
        config.badge,
        className
      )}
    >
      <span
        className={clsx(
          'w-1.5 h-1.5 rounded-full',
          config.dot,
          config.pulse && 'animate-pulse-dot'
        )}
      />
      {config.label}
    </span>
  );
}
