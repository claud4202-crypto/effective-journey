/**
 * Aurora desktop main process.
 *
 * The desktop build is just a thin shell that loads the production client
 * bundle and points it at a remote Aurora server. The server must always be
 * reachable (Aurora is intentionally online-only) — the app refuses to render
 * the chat UI until the configured server responds to /api/health.
 */
const { app, BrowserWindow, Menu, shell, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const log = require('electron-log');

log.transports.file.level = 'info';
log.info('Aurora desktop starting, version', app.getVersion());

const userDataDir = app.getPath('userData');
const configPath = path.join(userDataDir, 'aurora-config.json');

function readConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (err) {
    log.warn('failed to read config', err);
  }
  return {};
}

function writeConfig(cfg) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2));
  } catch (err) {
    log.warn('failed to write config', err);
  }
}

function resolveServerUrl() {
  if (process.env.AURORA_SERVER) return process.env.AURORA_SERVER;
  const cfg = readConfig();
  if (cfg.serverUrl) return cfg.serverUrl;
  return 'http://localhost:4000';
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: '#0b0820',
    autoHideMenuBar: process.platform !== 'darwin',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Open external links in the default browser instead of inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // When packaged, extraResources are at process.resourcesPath/client-dist.
  // In dev (electron .) we run from the source tree → client/dist sibling.
  const candidates = [
    path.join(process.resourcesPath || '', 'client-dist', 'index.html'),
    path.join(__dirname, '..', 'client', 'dist', 'index.html'),
  ];
  const indexPath = candidates.find((p) => p && fs.existsSync(p));
  if (!indexPath) {
    dialog.showErrorBox(
      'Aurora',
      'Client bundle not found. Run `npm run build` before launching the desktop app.\n\nTried:\n' +
        candidates.join('\n'),
    );
    app.quit();
    return;
  }
  log.info('Loading UI from', indexPath);
  mainWindow.loadFile(indexPath);

  if (process.env.AURORA_DEVTOOLS === '1') {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function buildMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        {
          label: 'Change server…',
          click: async () => {
            const current = resolveServerUrl();
            // Use BrowserWindow with a prompt is too heavy; emit IPC to renderer instead.
            if (mainWindow) {
              mainWindow.webContents.send('aurora:change-server', current);
            }
          },
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('aurora:get-config', () => {
  return {
    serverUrl: resolveServerUrl(),
    version: app.getVersion(),
    platform: process.platform,
  };
});

ipcMain.handle('aurora:set-server', (_event, url) => {
  const trimmed = String(url || '').trim().replace(/\/$/, '');
  if (!trimmed) return { ok: false, error: 'empty' };
  writeConfig({ ...readConfig(), serverUrl: trimmed });
  if (mainWindow) {
    // Reload so the in-page config takes effect.
    mainWindow.reload();
  }
  return { ok: true, serverUrl: trimmed };
});

app.whenReady().then(() => {
  buildMenu();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
