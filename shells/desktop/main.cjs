/**
 * kid-quest Windows 桌面壳
 * - 启动内置 127.0.0.1 静态服务（避免 file:// 下 XHR/音频限制）
 * - 全屏窗口，无菜单栏，适合孩子直接玩
 * - 冒烟模式：KIDQUEST_SMOKE=<输出png路径> 时隐藏窗口、截图后退出
 */
const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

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

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: !smokeFile,
    fullscreen: !smokeFile,
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setMenuBarVisibility(false);

  await win.loadURL(`http://127.0.0.1:${port}/`);

  if (smokeFile) {
    setTimeout(async () => {
      try {
        const image = await win.webContents.capturePage();
        fs.writeFileSync(path.resolve(__dirname, smokeFile), image.toPNG());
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
});

app.on('window-all-closed', () => app.quit());
