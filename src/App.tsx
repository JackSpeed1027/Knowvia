import React from 'react';
import { KnowviaProvider, useKnowvia } from './services/knowviaStore';
import { AuthView } from './components/AuthView';
import { AppShell } from './components/AppShell';
import { ImportModal } from './components/ImportModal';
import { CommandPalette } from './components/CommandPalette';
import { DemoDrawer } from './components/DemoDrawer';
import { AgentPanel } from './components/AgentPanel';
import { HomeView } from './views/HomeView';
import { ChatView } from './views/ChatView';
import { InboxView } from './views/InboxView';
import { SourcesView } from './views/SourcesView';
import { TopicsDirectoryView } from './views/TopicsDirectoryView';
import { TopicView } from './views/TopicView';
import { ReaderView } from './views/ReaderView';
import { NotesView } from './views/NotesView';
import { TasksView } from './views/TasksView';
import { TaskDetailView } from './views/TaskDetailView';
import { SearchView } from './views/SearchView';
import { SettingsView } from './views/SettingsView';

const KnowviaRouter: React.FC = () => {
  const { state, route } = useKnowvia();

  if (!state.isAuthenticated) {
    return <AuthView />;
  }

  const renderPage = () => {
    switch (route.view) {
      case 'home':
        return <HomeView />;
      case 'chat':
        return <ChatView />;
      case 'inbox':
        return <InboxView />;
      case 'sources':
        return <SourcesView />;
      case 'topics':
        return <TopicsDirectoryView />;
      case 'topic':
        return <TopicView topicId={route.entityId || 'topic-hf'} />;
      case 'reader':
        return (
          <ReaderView
            sourceId={route.entityId || 'src-pdf-esc2026'}
            initialPage={route.readerPage}
            initialTimestamp={route.readerTimestamp}
            initialSectionId={route.readerSectionId}
          />
        );
      case 'notes':
        return <NotesView initialNoteId={route.entityId} />;
      case 'tasks':
        return <TasksView />;
      case 'task_detail':
        return <TaskDetailView taskId={route.entityId || 'task-hf-review'} />;
      case 'search':
        return <SearchView initialQuery={route.entityId} />;
      case 'settings':
        return <SettingsView initialTab={route.settingsTab} />;
      default:
        return <HomeView />;
    }
  };

  return (
    <>
      <AppShell rightPanel={<AgentPanel />}>{renderPage()}</AppShell>
      <ImportModal />
      <CommandPalette />
      <DemoDrawer />
    </>
  );
};

export const App: React.FC = () => {
  return (
    <KnowviaProvider>
      <KnowviaRouter />
    </KnowviaProvider>
  );
};

export default App;
