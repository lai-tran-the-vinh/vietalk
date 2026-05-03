import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { migrateLocalMessages } from './database/index.database.ts';

// Chạy migration IndexedDB ngầm khi App khởi động
migrateLocalMessages();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
