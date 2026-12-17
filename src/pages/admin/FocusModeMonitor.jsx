import FocusModeMonitorPanel from '../../components/FocusModeMonitorPanel';

const FocusModeMonitor = () => {
  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Focus Mode Monitor
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track live student Focus Mode compliance, app/Windows-key switches, desktop shifts, and automatic coin penalties.
          </p>
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-6">
        <FocusModeMonitorPanel />
      </div>
    </div>
  );
};

export default FocusModeMonitor;
