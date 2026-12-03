import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import Dashboard from './pages/Dashboard/Dashboard.jsx';
import SourcePage from './pages/FlowWizard/Step1_Source/SourcePage.jsx';
import StagingPage from './pages/FlowWizard/Step2_Staging/StagingPage.jsx';
import CleaningPage from './pages/FlowWizard/Step3_Cleaning/CleaningPage.jsx';
import LoadPage from './pages/FlowWizard/Step4_Load/LoadPage.jsx';
import FlowHistory from './pages/FlowHistory/FlowHistory.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/flows/new" element={<Navigate to="/dashboard" replace />} />
        <Route path="/flows/:flowId/source" element={<SourcePage />} />
        <Route path="/flows/:flowId/staging" element={<StagingPage />} />
        <Route path="/flows/:flowId/cleaning" element={<CleaningPage />} />
        <Route path="/flows/:flowId/load" element={<LoadPage />} />
        <Route path="/flows/:flowId/history" element={<FlowHistory />} />
      </Route>
    </Routes>
  );
}
