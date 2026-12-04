"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
function createAdminWindow() {
    // Bloqueia qualquer requisição HTTP não criptografada no nível do Electron
    electron_1.session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*'] }, (details, callback) => {
        if (details.url.startsWith('http://localhost')) {
            callback({ cancel: false });
            return;
        }
        console.warn('[ClimaControl Security] Bloqueada tentativa HTTP insegura:', details.url);
        callback({ cancel: true });
    });
    const mainWindow = new electron_1.BrowserWindow({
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
    }
    else {
        mainWindow.loadFile(path_1.default.join(__dirname, '../dist/index.html'));
    }
}
electron_1.app.whenReady().then(createAdminWindow);
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin')
        electron_1.app.quit();
});
