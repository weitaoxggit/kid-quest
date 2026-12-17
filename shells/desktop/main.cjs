/**
 * kid-quest Windows 桌面壳
 * - 启动内置 127.0.0.1 静态服务（避免 file:// 下 XHR/音频限制）
 * - 全屏窗口，无菜单栏，适合孩子直接玩
 * - 冒烟模式：KIDQUEST_SMOKE=<输出png路径> 时隐藏窗口、截图后退出
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

/** 语音答题 sidecar（sherpa-onnx 本地识别） */
let asrChild = null;
let asrReady = false;
let loadingAsr;
let recognitionId = 0;

function startAsr() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'asr', 'sidecar.mjs') : null,
    path.resolve(__dirname, '../../tools/asr/sidecar.mjs'),
  ].filter(Boolean);
  const script = candidates.find((p) => fs.existsSync(p));
  if (!script) {
    console.log('ASR_SIDECAR_NOT_FOUND');
    return;
  }
  try {
    asrChild = spawn(process.execPath, [script, '--ipc'], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      serialization: 'advanced',
      windowsHide: true,
    });
    // 首次解压后加载中文模型可能需要数秒。只等待初始化，不延长单次识别的超时。
    loadingAsr = new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 12000);
      asrChild.once('error', finish);
      asrChild.once('exit', finish);
      asrChild.once('message', (msg) => {
        asrReady = msg.type === 'ready';
        finish();
      });
    });
    asrChild.on('error', (e) => console.log('ASR_SIDECAR_ERROR', e.message));
    asrChild.on('exit', () => {
      asrReady = false;
      asrChild = null;
    });
    console.log('ASR_SIDECAR_STARTED');
  } catch (e) {
    console.log('ASR_SIDECAR_FAIL', String(e && e.message));
  }
}

app.on('before-quit', () => {
  try {
    asrChild?.kill();
  } catch {
    /* ignore */
  }
});

/**
 * 定位游戏产物目录：
 * 1) 打包版：resources/dist（electron-packager --extra-resource 注入）
 * 2) 同目录 dist（本地拷贝场景）
 * 3) 开发版：../../games/pinyin-td/dist
 */
function resolveDist() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'dist') : null,
    path.join(__dirname, 'dist'),
    path.resolve(__dirname, '../../games/pinyin-td/dist'),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
    } catch {
      /* ignore */
    }
  }
  return candidates[candidates.length - 1];
}

const DIST = resolveDist();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript; charset=utf-8',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.yaml': 'text/yaml',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.normalize(path.join(DIST, urlPath));
      if (!filePath.startsWith(DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

app.whenReady().then(async () => {
  const smokeFile = process.env.KIDQUEST_SMOKE;
  const server = await startStaticServer();
  const port = server.address().port;
  startAsr();

  // 手势体感需要摄像头，语音需要麦克风：本机应用直接放行
  const { session } = require('electron');
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allow = ['media', 'camera', 'microphone', 'audioCapture', 'videoCapture'];
    callback(allow.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    const allow = ['media', 'camera', 'microphone', 'audioCapture', 'videoCapture'];
    return allow.includes(permission);
  });

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: !smokeFile,
    fullscreen: !smokeFile,
    autoHideMenuBar: true,
    backgroundColor: '#eefaff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.setMenuBarVisibility(false);

  ipcMain.removeHandler('kidquest:asr-ready');
  ipcMain.handle('kidquest:asr-ready', () => asrReady);
  // 只通过本应用的子进程管道传递内存中的单次跟读，不开放端口。
  ipcMain.handle('kidquest:recognize', async (event, pcm) => {
    if (!asrReady && asrChild) await loadingAsr;
    const child = asrChild;
    if (!asrReady || !child?.connected || event.sender !== win.webContents ||
        !(pcm instanceof Int16Array) || pcm.length > 48000) return '';
    const id = ++recognitionId;
    return new Promise((resolve) => {
      const done = (text) => {
        clearTimeout(timer);
        child.off('message', receive);
        resolve(text);
      };
      const receive = (msg) => {
        if (msg.id === id) done(msg.text);
      };
      const timer = setTimeout(() => done(''), 3000);
      child.on('message', receive);
      child.send({ id, pcm }, (err) => { if (err) done(''); });
    });
  });

  await win.loadURL(`http://127.0.0.1:${port}/`);

  if (smokeFile) {
    setTimeout(async () => {
      try {
        const image = await win.webContents.capturePage();
        const target = path.isAbsolute(smokeFile) ? smokeFile : path.resolve(process.cwd(), smokeFile);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, image.toPNG());
        console.log('SMOKE_OK', image.getSize());
      } catch (e) {
        console.error('SMOKE_FAIL', e);
        process.exitCode = 1;
      }
      app.quit();
    }, 7000);
  }

  win.on('closed', () => {
    server.close();
    app.quit();
  });

  ipcMain.removeHandler('kidquest:quit');
  ipcMain.handle('kidquest:quit', () => {
    try {
      asrChild?.kill();
    } catch {
      /* ignore */
    }
    if (!win.isDestroyed()) {
      win.close();
    } else {
      app.quit();
    }
  });
});

app.on('window-all-closed', () => app.quit());
