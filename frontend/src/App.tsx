import React, { useEffect } from 'react';
import { HomeComposer } from './components/HomeComposer';
import { LeftColumnViews } from './components/LeftColumnViews';
import { ModalsAndToasts } from './components/ModalsAndToasts';
import { PreviewStage } from './components/PreviewStage';
import { RightInspector } from './components/RightInspector';
import { SidebarRail } from './components/SidebarRail';
import { useStudioStore } from './store/useStudioStore';

export const App: React.FC = () => {
  const {
    activeNav,
    selectedTaskId,
    tasks,
    settingsOpen,
    deleteConfirmTask,
    fetchInitialAll,
    pollTasks,
    setSettingsOpen,
    setDeleteConfirmTask,
    undoLastEdit,
    setSidebarCollapsed,
  } = useStudioStore();

  useEffect(() => {
    fetchInitialAll();
  }, []);

  // Responsive desktop convenience: auto-collapse left rail on narrower 1024~1180px laptop windows
  useEffect(() => {
    if (window.innerWidth < 1180) {
      setSidebarCollapsed(true);
    }
  }, []);

  // Poll backend progress smoothly whenever any task is queued/running
  useEffect(() => {
    const hasInFlight = tasks.some((t) =>
      [
        'queued',
        'downloading',
        'transcribing',
        'translating',
        'queued_synthesize',
        'synthesizing',
      ].includes(t.status)
    );
    const intervalMs = hasInFlight ? 1400 : 5000;
    const timer = window.setInterval(() => {
      pollTasks();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [tasks]);

  // Global keyboard shortcuts: Cmd/Ctrl + Z (Undo) & Esc (Close modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        if (deleteConfirmTask) setDeleteConfirmTask(null);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoLastEdit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, deleteConfirmTask]);

  const activeTask =
    activeNav === 'preview' && selectedTaskId
      ? tasks.find((t) => t.id === selectedTaskId) || null
      : null;

  return (
    <div
      style={{
        backgroundColor: 'var(--app-stage)',
        color: 'var(--app-text)',
      }}
      className="w-screen h-screen overflow-hidden flex transition-colors duration-200"
    >
      {/* COLUMN 1: ChatGPT-style Left Navigation, Queue History & Bottom Profile/Settings */}
      <SidebarRail />

      {/* COLUMN 2 + Dynamic COLUMN 3 (Hidden on Home/Queue/Presets/Exports, Expanded on Preview!) */}
      {activeTask ? (
        <>
          <PreviewStage task={activeTask} />
          <RightInspector task={activeTask} />
        </>
      ) : activeNav === 'home' || activeNav === 'preview' ? (
        <HomeComposer />
      ) : (
        <LeftColumnViews />
      )}

      {/* Global Settings/Profile Modal, Safe Delete Confirm & Toast Notifications */}
      <ModalsAndToasts />
    </div>
  );
};

export default App;
