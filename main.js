const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage } = require('electron');
const path = require('path');

let mainWindow = null;
let tray = null;
let isQuitting = false;

// 创建图标（程序化生成 16x16 番茄图标）
function createTrayIcon() {
  // 创建一个简单的 16x16 红色圆形图标
  const size = 16;
  const canvas = Buffer.alloc(size * size * 4);
  const centerX = size / 2;
  const centerY = size / 2;
  const radius = 6;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= radius) {
        // 红色番茄
        canvas[idx] = 231;     // R
        canvas[idx + 1] = 76;  // G
        canvas[idx + 2] = 60;  // B
        canvas[idx + 3] = 255; // A
      } else if (dist <= radius + 1) {
        // 深色边框
        canvas[idx] = 192;
        canvas[idx + 1] = 57;
        canvas[idx + 2] = 43;
        canvas[idx + 3] = 255;
      } else {
        // 透明
        canvas[idx] = 0;
        canvas[idx + 1] = 0;
        canvas[idx + 2] = 0;
        canvas[idx + 3] = 0;
      }
    }
  }

  return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 540,
    resizable: true,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    title: '番茄钟',
    icon: createTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    // 无边框窗口，更现代的外观
    frame: false,
    transparent: false,
    backgroundColor: '#1a1a2e',
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // 关闭窗口时最小化到托盘而不是退出
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('番茄钟');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: '重置番茄钟',
      click: () => {
        if (mainWindow) {
          mainWindow.webContents.send('reset-timer');
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// IPC 处理：发送系统通知
ipcMain.handle('show-notification', async (event, { title, body }) => {
  if (Notification.isSupported()) {
    const notification = new Notification({
      title: title,
      body: body,
      icon: createTrayIcon(),
      silent: false,
    });
    notification.show();
    return true;
  }
  return false;
});

// IPC 处理：切换窗口置顶
ipcMain.handle('toggle-always-on-top', async (event, isOnTop) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(isOnTop);
  }
  return isOnTop;
});

// IPC 处理：更新托盘提示
ipcMain.handle('update-tray-tooltip', async (event, tooltip) => {
  if (tray) {
    tray.setToolTip(tooltip);
  }
});

// IPC 处理：窗口拖动（无边框窗口）
ipcMain.handle('minimize-window', async () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle('close-window', async () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

app.whenReady().then(() => {
  createWindow();
  createTray();

  app.on('activate', () => {
    if (mainWindow === null) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
