import { registerRootComponent } from 'expo';
import App from './src/App';

// Own entry file: in a monorepo, expo/AppEntry can't find App.tsx because `expo` is hoisted to the root node_modules.
registerRootComponent(App);
