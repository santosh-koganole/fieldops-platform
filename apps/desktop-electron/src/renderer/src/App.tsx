import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import AboutPage from './pages/AboutPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import NewTaskPage from './pages/NewTaskPage';
import TasksPage from './pages/TasksPage';
import { TasksProvider } from './state/TasksContext';

function AppRoutes() {
  const { status } = useAuth();

  if (status === 'restoring') return <div className="center-screen muted">Loading…</div>;

  if (status === 'signedOut') {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <TasksProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/tasks/new" element={<NewTaskPage />} />
          <Route path="/tasks/:id" element={<TasksPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </TasksProvider>
  );
}

/**
 * HashRouter, not BrowserRouter: the packaged app loads index.html from file://, where there is
 * no server to answer /tasks/123 with index.html. Hash URLs (#/tasks/123) never leave the page.
 */
export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  );
}
