import type { ApiError } from '@fieldops/api-client';
import { IonButton, IonText } from '@ionic/react';

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <div className="ion-padding ion-text-center">
      <IonText color="danger">
        <p>{error.message}</p>
      </IonText>
      <IonButton fill="outline" onClick={onRetry}>
        Retry
      </IonButton>
    </div>
  );
}