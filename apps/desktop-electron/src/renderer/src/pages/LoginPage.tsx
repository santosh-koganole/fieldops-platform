import { toApiError } from '@fieldops/api-client';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';

const DEMO_USERS = [
  { label: 'Manager (Santosh)', email: 'santosh@fieldops.dev' },
  { label: 'Technician (Ravi)', email: 'ravi@fieldops.dev' },
];

export default function LoginPage() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email.trim(), password); // the route tree switches when auth status changes
    } catch (e) {
      setError(toApiError(e).message);
      setSubmitting(false);
    }
  }

  return (
    <div className="login card">
      <h2>FieldOps Desktop</h2>
      <form className="form" onSubmit={handleSubmit}>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <div className="banner error">{error}</div>}
        <button className="primary" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="muted small">Demo accounts (password: password123)</p>
      <div className="button-row">
        {DEMO_USERS.map((demo) => (
          <button
            key={demo.email}
            type="button"
            onClick={() => {
              setEmail(demo.email);
              setPassword('password123');
            }}
          >
            {demo.label}
          </button>
        ))}
      </div>
    </div>
  );
}
