import { Bell } from 'lucide-react';

export default function Topbar({ title }) {
  const initials = 'JD'; // placeholder user initials

  return (
    <header className="flex items-center justify-between h-14 px-6 bg-white border-b border-slate-200 shrink-0">
      <h1 className="text-base font-semibold text-slate-800">{title}</h1>

      <div className="flex items-center gap-3">
        <button
          className="relative p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="Notifications"
        >
          <Bell size={18} />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-error-500 rounded-full" />
        </button>

        <div
          className="flex items-center justify-center w-8 h-8 bg-primary-600 rounded-full text-white text-xs font-semibold cursor-pointer select-none"
          title="John Doe"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
