import { Layers } from 'lucide-react';

const COLOR_STYLES = {
  indigo: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30'
};

export const CLUSTER_COLOR_OPTIONS = [
  { id: 'indigo', label: 'Indigo', dot: 'bg-indigo-500' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-500' },
  { id: 'amber', label: 'Amber', dot: 'bg-amber-500' },
  { id: 'sky', label: 'Sky', dot: 'bg-sky-500' },
  { id: 'rose', label: 'Rose', dot: 'bg-rose-500' },
  { id: 'violet', label: 'Violet', dot: 'bg-violet-500' }
];

const ClusterBadge = ({ name, color = 'indigo', size = 'xs', showIcon = true, className = '' }) => {
  if (!name) return null;
  const palette = COLOR_STYLES[color] || COLOR_STYLES.indigo;
  const sizeClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-extrabold uppercase tracking-wider whitespace-nowrap ${palette} ${sizeClass} ${className}`}
    >
      {showIcon && <Layers size={size === 'sm' ? 12 : 10} className="shrink-0" />}
      <span>{name}</span>
    </span>
  );
};

export default ClusterBadge;
