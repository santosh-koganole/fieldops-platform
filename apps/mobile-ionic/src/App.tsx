import { IonApp, IonRouterOutlet, IonSpinner, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { OfflineProvider } from './offline/OfflineContext';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import MapPage from './pages/MapPage';
import TaskDetailPage from './pages/TaskDetailPage';
import TaskListPage from './pages/TaskListPage';

setupIonicReact();

/**
 * Protected routes without guard components: the route tree is chosen from the auth state.
 * Signed out, only /login exists. Signed in, /login redirects to /dashboard.
 * Login and logout therefore need no imperative navigation.
 */
function AppRoutes() {
  const { status } = useAuth();

  if (status === 'restoring') {
    return (
      <div className="center-screen">
        <IonSpinner />
      </div>
    );
  }

  return (
    <IonReactRouter>
      {status === 'signedIn' ? (
        <OfflineProvider>
          <IonRouterOutlet key="private">
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/tasks" element={<TaskListPage />} />
            <Route path="/tasks/:id" element={<TaskDetailPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </IonRouterOutlet>
        </OfflineProvider>
      ) : (
        <IonRouterOutlet key="public">
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </IonRouterOutlet>
      )}
    </IonReactRouter>
  );
}

export default function App() {
  return (
    <IonApp>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </IonApp>
  );
}