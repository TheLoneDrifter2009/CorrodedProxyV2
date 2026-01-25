const { app, BrowserWindow, Menu, ipcMain, desktopCapturer } = require("electron");
const path = require("path");
const fs = require("fs");
const http = require("http");
const express = require("express");
const { createBareServer } = require("@nebula-services/bare-server-node");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const basicAuth = require("express-basic-auth");
const mime = require("mime");
const fetch = require("node-fetch");

let mainWindow;
let server;

// Load config
const configPath = path.join(__dirname, "config.js");
let config;
try {
  // Since config.js is an ES module, we need to read and eval it in CommonJS
  const configContent = fs.readFileSync(configPath, "utf8");
  const configMatch = configContent.match(/const config = ({[\s\S]*?});/);
  if (configMatch) {
    config = eval("(" + configMatch[1] + ")");
  } else {
    config = { challenge: false, users: {} };
  }
} catch (error) {
  console.log("Using default config");
  config = { challenge: false, users: {} };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    titleBarStyle: "hidden",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
      preload: path.join(__dirname, "electron-preload.js"),
    },
    icon: path.join(__dirname, "static", "favicon.ico"),
  });

  // Start the integrated Express server
  startServer();

  // Remove the default menu
  Menu.setApplicationMenu(null);

  mainWindow.on("closed", () => {
    if (server) {
      server.close();
    }
    mainWindow = null;
  });
}

function startServer() {
  const app = express();
  const bareServer = createBareServer("/ca/");
  const PORT = 60784;
  const cache = new Map();
  const CACHE_TTL = 30 * 24 * 60 * 60 * 1000; // Cache for 30 Days

  if (config.challenge !== false) {
    console.log("🔒 Password protection is enabled!");
    app.use(basicAuth({ users: config.users, challenge: true }));
  }

  app.get("/e/*", async (req, res, next) => {
    try {
      if (cache.has(req.path)) {
        const { data, contentType, timestamp } = cache.get(req.path);
        if (Date.now() - timestamp > CACHE_TTL) {
          cache.delete(req.path);
        } else {
          res.writeHead(200, { "Content-Type": contentType });
          return res.end(data);
        }
      }

      const baseUrls = {
        "/e/1/": "https://raw.githubusercontent.com/qrs/x/fixy/",
        "/e/2/": "https://raw.githubusercontent.com/3v1/V5-Assets/main/",
        "/e/3/": "https://raw.githubusercontent.com/3v1/V5-Retro/master/",
      };

      let reqTarget;
      for (const [prefix, baseUrl] of Object.entries(baseUrls)) {
        if (req.path.startsWith(prefix)) {
          reqTarget = baseUrl + req.path.slice(prefix.length);
          break;
        }
      }

      if (!reqTarget) {
        return next();
      }

      const asset = await fetch(reqTarget);
      if (!asset.ok) {
        return next();
      }

      const data = Buffer.from(await asset.arrayBuffer());
      const ext = path.extname(reqTarget);
      const no = [".unityweb"];
      const contentType = no.includes(ext) ? "application/octet-stream" : mime.getType(ext);

      cache.set(req.path, { data, contentType, timestamp: Date.now() });
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    } catch (error) {
      console.error("Error fetching asset:", error);
      res.setHeader("Content-Type", "text/html");
      res.status(500).send("Error fetching the asset");
    }
  });

  app.use(cookieParser());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(path.join(__dirname, "static")));
  app.use("/ca", cors({ origin: true }));

  const routes = [
    { path: "/config", file: "settings.html" },
    { path: "/home", file: "newtab.html" },
    { path: "/", file: "index.html" },
  ];

  routes.forEach(route => {
    app.get(route.path, (_req, res) => {
      res.sendFile(path.join(__dirname, "static", route.file));
    });
  });

  app.use((req, res, next) => {
    res.status(404).sendFile(path.join(__dirname, "static", "404.html"));
  });

  app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).sendFile(path.join(__dirname, "static", "404.html"));
  });

  server = http.createServer((req, res) => {
    if (bareServer.shouldRoute(req)) {
      bareServer.routeRequest(req, res);
    } else {
      app(req, res);
    }
  });

  server.on("upgrade", (req, socket, head) => {
    if (bareServer.shouldRoute(req)) {
      bareServer.routeUpgrade(req, socket, head);
    } else {
      socket.end();
    }
  });

  server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    // Load the app once server is ready
    mainWindow.loadURL(`http://localhost:${PORT}`);
  });
}

// IPC handlers
ipcMain.handle("minimize-window", () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle("maximize-window", () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle("close-window", () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

ipcMain.handle("get-version", () => {
  return app.getVersion();
});

ipcMain.handle("open-dev-tools", () => {
  if (mainWindow) {
    mainWindow.webContents.openDevTools();
  }
});

ipcMain.handle("start-drag", () => {
  if (mainWindow) {
    mainWindow.setMovable(true);
  }
});

ipcMain.handle("stop-drag", () => {
  if (mainWindow) {
    mainWindow.setMovable(false);
  }
});

ipcMain.handle("restart-app", () => {
  // Restart the application
  app.relaunch();
  app.exit();
});

// System Audio Capture Handlers
ipcMain.handle("get-system-audio-sources", async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['audio'],
      thumbnailSize: { width: 0, height: 0 }
    });
    return sources.map(source => ({
      id: source.id,
      name: source.name,
      appIcon: source.appIcon
    }));
  } catch (error) {
    console.error('Error getting system audio sources:', error);
    return [];
  }
});

ipcMain.handle("start-system-audio-capture", async (event, sourceId) => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['audio'],
      thumbnailSize: { width: 0, height: 0 }
    });
    
    const audioSource = sources.find(source => source.id === sourceId);
    if (!audioSource) {
      throw new Error('Audio source not found');
    }
    
    // Return the source information for the renderer to use
    return {
      success: true,
      source: audioSource
    };
  } catch (error) {
    console.error('Error starting system audio capture:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("get-default-audio-device", async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['audio'],
      thumbnailSize: { width: 0, height: 0 }
    });
    
    // Return the first available audio source (usually default system audio)
    if (sources.length > 0) {
      return {
        success: true,
        source: sources[0]
      };
    } else {
      return { success: false, error: 'No audio sources found' };
    }
  } catch (error) {
    console.error('Error getting default audio device:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("is-window-maximized", () => {
  if (mainWindow) {
    return mainWindow.isMaximized();
  }
  return false;
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (server) {
    server.close();
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Handle window controls
app.on("browser-window-created", (event, window) => {
  window.webContents.on("before-input-event", (event, input) => {
    // Handle Alt+F4 for close
    if (input.alt && input.key === "F4") {
      window.close();
    }
  });
});
