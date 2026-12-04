import { app, BrowserWindow, session } from 'electron';
import path from 'path';

function createAdminWindow() {
  // Bloqueia qualquer requisição HTTP não criptografada no nível do Electron
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*'] },
    (details, callback) => {
      if (details.url.startsWith('http://localhost')) {
        callback({ cancel: false });
        return;
      }
      console.warn('[ClimaControl Security] Bloqueada tentativa HTTP insegura:', details.url);
      callback({ cancel: true });
    }
  );

  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    title: 'ClimaControl — Painel Desktop Super Admin',
    backgroundColor: '#F8FAFC',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(createAdminWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
