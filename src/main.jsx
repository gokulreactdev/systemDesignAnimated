import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/rubik/latin-500.css';
import '@fontsource/rubik/latin-700.css';
import './site.css';
import './ui.css';
import './lessons/dsa.js';
import './lessons/sd.js';
// Frontend (web-*.js) and mobile (mob-*.js) lessons register themselves; files load in name order.
import.meta.glob(['./lessons/web-*.js', './lessons/mob-*.js'], { eager: true });
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
