export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-start justify-between py-5 px-6 border-b border-slate-200 bg-white">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-3 ml-4 shrink-0">{actions}</div>
      )}
    </div>
  );
}
