import { useNavigate, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import clsx from 'clsx';

const STEPS = [
  { number: 1, label: 'Data Source', path: 'source' },
  { number: 2, label: 'Data Staging', path: 'staging' },
  { number: 3, label: 'Data Cleaning', path: 'cleaning' },
  { number: 4, label: 'Load', path: 'load' },
];

export default function FlowStepBar({
  currentStep,
  activeStep,
  completedSteps,
  wizardStatus,
  flowId: propFlowId,
}) {
  const navigate = useNavigate();
  const { flowId: routeFlowId } = useParams();
  const flowId = propFlowId || routeFlowId;
  const current = currentStep || activeStep || 1;

  const resolvedCompleted =
    completedSteps ||
    [
      wizardStatus?.source_configured ? 1 : null,
      wizardStatus?.profiling_done ? 2 : null,
      wizardStatus?.rules_configured ? 3 : null,
      wizardStatus?.load_configured ? 4 : null,
    ].filter(Boolean);

  const handleStepClick = (step) => {
    if (flowId) {
      navigate(`/flows/${flowId}/${step.path}`);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-6 py-4 shadow-sm mb-2">
      <div className="flex items-center">
        {STEPS.map((step, index) => {
          const isCompleted = resolvedCompleted.includes(step.number);
          const isActive = step.number === current;
          const isPending = !isCompleted && !isActive;

          return (
            <div key={step.number} className="flex items-center flex-1">
              <button
                type="button"
                onClick={() => handleStepClick(step)}
                className="flex items-center gap-2.5 group cursor-pointer text-left"
              >
                <div
                  className={clsx(
                    'flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold border-2 transition-all duration-150',
                    isCompleted && 'bg-blue-600 border-blue-600 text-white shadow-sm',
                    isActive && 'bg-white border-blue-600 text-blue-600 ring-4 ring-blue-50',
                    isPending && 'bg-white border-slate-300 text-slate-400'
                  )}
                >
                  {isCompleted ? <Check size={14} strokeWidth={2.5} /> : step.number}
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-semibold text-slate-400 leading-none">
                    Step {step.number}
                  </span>
                  <span
                    className={clsx(
                      'text-xs font-semibold whitespace-nowrap mt-0.5 transition-colors',
                      isCompleted && 'text-blue-600',
                      isActive && 'text-slate-900',
                      isPending && 'text-slate-500'
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              </button>

              {index < STEPS.length - 1 && (
                <div className="flex-1 mx-4 h-0.5 bg-slate-200">
                  <div
                    className={clsx(
                      'h-full transition-all duration-200',
                      isCompleted ? 'bg-blue-600 w-full' : 'bg-transparent w-0'
                    )}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}