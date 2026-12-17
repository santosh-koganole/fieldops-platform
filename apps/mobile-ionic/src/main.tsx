import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

/* Ionic core CSS (required) */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
/* Optional utility classes */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';
import '@ionic/react/css/text-alignment.css';
/* Dark mode that follows the OS setting */
import '@ionic/react/css/palettes/dark.system.css';
/* Leaflet's own styles (tile positioning, controls); without them the map renders as scattered tiles */
import 'leaflet/dist/leaflet.css';
import './theme/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);