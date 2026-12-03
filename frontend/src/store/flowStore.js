import { create } from 'zustand';

const useFlowStore = create((set) => ({
  currentFlow: null,
  currentStep: 1,

  setCurrentFlow: (flow) => set({ currentFlow: flow }),

  setCurrentStep: (step) => set({ currentStep: step }),

  updateFlow: (updates) =>
    set((state) => ({
      currentFlow: state.currentFlow ? { ...state.currentFlow, ...updates } : null,
    })),

  reset: () => set({ currentFlow: null, currentStep: 1 }),
}));

export default useFlowStore;
