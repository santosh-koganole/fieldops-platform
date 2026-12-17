import { NavLink, Outlet } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../auth/AuthContext';
import { useDesktopNavigation } from '../hooks/useDesktopNavigation';
import { useTasks } from '../state/TasksContext';

export function Layout() {
  const user = useCurrentUser();
  const { signOut } = useAuth();
  const { error } = useTasks();
  useDesktopNavigation();

  return (
    <div className="shell">
      <aside className="sidebar">
        <h1 className="brand">FieldOps</h1>
        <nav>
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/tasks" end>
            Tasks
          </NavLink>
          {user.role === 'manager' && <NavLink to="/tasks/new">New task</NavLink>}
          <NavLink to="/about">About &amp; IPC</NavLink>
        </nav>
        <div className="sidebar-footer">
          <strong>{user.name}</strong>
          <span className="muted small">{user.role}</span>
          <button className="link" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content">
        {error && <div className="banner error">{error.message}</div>}
        <Outlet />
      </main>
    </div>
  );
}
