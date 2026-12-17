import { toApiError } from '@fieldops/api-client';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';

const DEMO_USERS = [
  { label: 'Manager demo', email: 'santosh@fieldops.dev' },
  { label: 'Technician demo', email: 'ravi@fieldops.dev' },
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
      // No navigate() call: when auth status changes, App swaps the route tree.
      await signIn(email.trim(), password);
    } catch (e) {
      setError(toApiError(e).message);
      setSubmitting(false);
    }
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>FieldOps</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="page-narrow">
          <form onSubmit={handleSubmit}>
            <IonList>
              <IonItem>
                <IonInput
                  label="Email"
                  labelPlacement="stacked"
                  type="email"
                  autocomplete="email"
                  required
                  value={email}
                  onIonInput={(e) => setEmail(e.detail.value ?? '')}
                />
              </IonItem>
              <IonItem>
                <IonInput
                  label="Password"
                  labelPlacement="stacked"
                  type="password"
                  autocomplete="current-password"
                  required
                  value={password}
                  onIonInput={(e) => setPassword(e.detail.value ?? '')}
                />
              </IonItem>
            </IonList>
            {error && (
              <IonText color="danger">
                <p>{error}</p>
              </IonText>
            )}
            <IonButton type="submit" expand="block" disabled={submitting}>
              {submitting ? <IonSpinner name="dots" /> : 'Sign in'}
            </IonButton>
          </form>

          <p className="ion-text-center">
            <IonText color="medium">Demo accounts (password: password123)</IonText>
          </p>
          {DEMO_USERS.map((demo) => (
            <IonButton
              key={demo.email}
              fill="outline"
              expand="block"
              onClick={() => {
                setEmail(demo.email);
                setPassword('password123');
              }}
            >
              {demo.label}
            </IonButton>
          ))}
        </div>
      </IonContent>
    </IonPage>
  );
}