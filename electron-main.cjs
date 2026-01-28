const { app, BrowserWindow, Menu, ipcMain, desktopCapturer, session, dialog } = require("electron");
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
const DiscordRPC = require('discord-rpc');

let mainWindow;
let server;

// Download management
const downloads = new Map(); // Store active downloads
const downloadItems = new Map(); // Store actual download items for cancellation
let downloadIdCounter = 0;

// Window state management
const windowStatePath = path.join(__dirname, "winstate.vtcfg");
let windowState;

// Discord RPC setup
const clientId = '1465387697899307169';
let rpcClient;
let rpcReady = false;

// Discord RPC functions
function initializeDiscordRPC() {
  try {
    console.log('Initializing Discord RPC...');
    rpcClient = new DiscordRPC.Client({ transport: 'ipc' });
    
    rpcClient.on('ready', () => {
      console.log('Discord RPC ready event fired');
      rpcReady = true; // Set flag when RPC is ready
      updateDiscordActivity(); // Call updateDiscordActivity when RPC is ready
    });

    rpcClient.on('disconnected', () => {
      console.log('Discord RPC disconnected');
      rpcReady = false; // Reset flag on disconnect
    });
    
    rpcClient.on('error', (error) => {
      console.error('Discord RPC error:', error);
    });
    
    rpcClient.login({ clientId }).then(() => {
      console.log('Discord RPC login successful');
    }).catch(error => {
      console.error('Discord RPC login failed:', error);
    });
  } catch (error) {
    console.log('Discord RPC not available:', error.message);
  }
}

function updateDiscordActivity() {
  console.log(`Checking rpcReady state: ${rpcReady}`);
  if (!rpcClient || !rpcReady) {
    console.log('Discord RPC not ready, skipping activity update');
    return;
  }
  
  try {
    console.log('Updating Discord activity...');
    rpcClient.setActivity({
      details: 'Browsing the web securely',
      largeImageKey: 'corrodedproxy_logo',
      largeImageText: 'CorrodedProxyV2',
      startTimestamp: Date.now(),
      buttons: [
        {
          label: 'Get CorrodedProxyV2',
          url: 'https://github.com/Voltarian-Technologies/CorrodedProxyV2/releases/latest'
        }
      ]
    });
    console.log('Discord activity updated successfully');
  } catch (error) {
    console.log('Failed to update Discord activity:', error.message);
  }
}

function loadWindowState() {
  try {
    const data = fs.readFileSync(windowStatePath, "utf8");
    windowState = JSON.parse(data);
  } catch (error) {
    // Default window state if file doesn't exist or is invalid
    windowState = {
      width: 1200,
      height: 800,
      x: undefined,
      y: undefined,
      isMaximized: false,
    };
  }
}

function saveWindowState() {
  if (!mainWindow) return;

  const bounds = mainWindow.getBounds();
  const isMaximized = mainWindow.isMaximized();

  if (isMaximized) {
    // When maximized, only save the maximized state, not the size
    windowState = {
      width: windowState.width || 1200,  // Keep previous width
      height: windowState.height || 800, // Keep previous height
      x: windowState.x,                  // Keep previous x position
      y: windowState.y,                  // Keep previous y position
      isMaximized: true,
    };
  } else {
    // When not maximized, save the actual bounds
    windowState = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized: false,
    };
  }

  try {
    fs.writeFileSync(windowStatePath, JSON.stringify(windowState, null, 2));
  } catch (error) {
    console.error("Failed to save window state:", error);
  }
}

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
  loadWindowState();

  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    x: windowState.x,
    y: windowState.y,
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
      // Clear cache and fix disk issues
      partition: "persist:corrodedproxy",
    },
    icon: path.join(__dirname, "static", "favicon.ico"),
  });

  // Setup download handling for this window's session
  setupDownloadHandlers(mainWindow.webContents.session);

  // Handle disk cache errors - only clear cache if load fails
  mainWindow.webContents.on("did-fail-load", (event, errorCode, errorDescription) => {
    if (errorCode === -2) {
      // Connection refused - clear cache and retry
      console.log("Load failed, clearing cache and retrying...");
      mainWindow.webContents.session.clearCache(() => {
        setTimeout(() => {
          mainWindow.reload();
        }, 1000);
      });
    }
  });

  // Start the integrated Express server
  startServer();

  // Initialize Discord RPC based on setting
  // Check if Discord RPC is enabled (default to true)
  mainWindow.webContents.executeJavaScript(`
    localStorage.getItem('discord-rpc') !== 'false'
  `).then(enabled => {
    if (enabled) {
      console.log('Discord RPC is enabled, initializing...');
      initializeDiscordRPC();
    } else {
      console.log('Discord RPC is disabled by user setting');
    }
  }).catch(error => {
    console.log('Error checking Discord RPC setting, defaulting to enabled:', error);
    initializeDiscordRPC();
  });

  // Remove the default menu
  Menu.setApplicationMenu(null);

  // Restore maximized state after window is shown
  if (windowState.isMaximized) {
    mainWindow.maximize();
  }

  // Save window state on resize, move, and maximize/unmaximize
  mainWindow.on("resize", () => saveWindowState());
  mainWindow.on("move", () => saveWindowState());
  mainWindow.on("maximize", () => saveWindowState());
  mainWindow.on("unmaximize", () => saveWindowState());

  mainWindow.on("closed", () => {
    if (server) {
      server.close();
    }
    mainWindow = null;
  });
}

// Download management functions
function setupDownloadHandlers(session) {
  // Listen for download events
  session.on('will-download', (event, item, webContents) => {
    const downloadId = ++downloadIdCounter;
    let downloadPath = path.join(app.getPath('downloads'), item.getFilename());
    
    // Handle duplicate filenames
    let finalPath = downloadPath;
    let counter = 1;
    const ext = path.extname(item.getFilename());
    const name = path.basename(item.getFilename(), ext);
    
    while (fs.existsSync(finalPath)) {
      finalPath = path.join(app.getPath('downloads'), `${name} (${counter})${ext}`);
      counter++;
    }
    
    // Set the save path
    item.setSavePath(finalPath);
    
    // Send message to renderer to close the tab that initiated this download
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('close-downloading-tab');
    }
    
    // Create download object to track progress
    const download = {
      id: downloadId,
      filename: path.basename(finalPath),
      totalBytes: item.getTotalBytes(),
      receivedBytes: 0,
      state: 'progressing',
      savePath: finalPath,
      speed: 0,
      lastBytes: 0,
      lastTime: Date.now()
    };
    
    downloads.set(downloadId, download);
    downloadItems.set(downloadId, item); // Store the actual download item
    
    // Send initial download started event to renderer
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('download-started', download);
    }
    
    // Listen for download updates
    item.on('updated', (event, state) => {
      const download = downloads.get(downloadId);
      if (!download) return;
      
      download.state = state;
      download.receivedBytes = item.getReceivedBytes();
      
      // Calculate download speed
      const currentTime = Date.now();
      const timeDiff = (currentTime - download.lastTime) / 1000; // seconds
      if (timeDiff > 0) {
        download.speed = (download.receivedBytes - download.lastBytes) / timeDiff;
        download.lastBytes = download.receivedBytes;
        download.lastTime = currentTime;
      }
      
      // Send progress update to renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('download-progress', download);
      }
    });
    
    // Listen for download completion
    item.on('done', (event, state) => {
      const download = downloads.get(downloadId);
      if (!download) return;
      
      download.state = state;
      download.receivedBytes = item.getReceivedBytes();
      
      // Send completion event to renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('download-completed', download);
      }
      
      // Remove from active downloads after a delay
      setTimeout(() => {
        downloads.delete(downloadId);
        downloadItems.delete(downloadId);
      }, 5000);
    });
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
      types: ["audio"],
      thumbnailSize: { width: 0, height: 0 },
    });
    return sources.map(source => ({
      id: source.id,
      name: source.name,
      appIcon: source.appIcon,
    }));
  } catch (error) {
    console.error("Error getting system audio sources:", error);
    return [];
  }
});

ipcMain.handle("start-system-audio-capture", async (event, sourceId) => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ["audio"],
      thumbnailSize: { width: 0, height: 0 },
    });

    const audioSource = sources.find(source => source.id === sourceId);
    if (!audioSource) {
      throw new Error("Audio source not found");
    }

    // Return the source information for the renderer to use
    return {
      success: true,
      source: audioSource,
    };
  } catch (error) {
    console.error("Error starting system audio capture:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("get-default-audio-device", async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ["audio"],
      thumbnailSize: { width: 0, height: 0 },
    });

    // Return the first available audio source (usually default system audio)
    if (sources.length > 0) {
      return {
        success: true,
        source: sources[0],
      };
    } else {
      return { success: false, error: "No audio sources found" };
    }
  } catch (error) {
    console.error("Error getting default audio device:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("is-window-maximized", () => {
  if (mainWindow) {
    return mainWindow.isMaximized();
  }
  return false;
});

// Discord RPC handlers
ipcMain.handle("set-discord-rpc-enabled", async (event, enabled) => {
  if (enabled) {
    console.log('Enabling Discord RPC...');
    initializeDiscordRPC();
  } else {
    console.log('Disabling Discord RPC...');
    if (rpcClient) {
      try {
        rpcClient.destroy();
        rpcClient = null;
        rpcReady = false;
      } catch (error) {
        console.error('Error destroying Discord RPC client:', error);
      }
    }
  }
  return { success: true };
});

ipcMain.handle("get-discord-rpc-status", () => {
  return {
    enabled: rpcClient !== null,
    ready: rpcReady
  };
});

ipcMain.handle("cancel-download", async (event, downloadId) => {
  try {
    const downloadItem = downloadItems.get(downloadId);
    if (downloadItem && !downloadItem.isDestroyed()) {
      downloadItem.cancel();
      downloads.delete(downloadId);
      downloadItems.delete(downloadId);
      
      // Send cancellation event to renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('download-cancelled', { id: downloadId });
      }
      
      return { success: true };
    } else {
      return { success: false, error: 'Download not found or already completed' };
    }
  } catch (error) {
    console.error('Error cancelling download:', error);
    return { success: false, error: error.message };
  }
});

app.whenReady().then(() => {
  createWindow();
});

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
