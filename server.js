import express from "express";
import { createBareServer } from "@nebula-services/bare-server-node";
import cookieParser from "cookie-parser";
import cors from "cors";
import basicAuth from "express-basic-auth";
import mime from "mime";
import fetch from "node-fetch";
import path from "path";
import { createServer } from "http";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load config
const configPath = path.join(__dirname, "config.js");
let config;
try {
  // Since config.js is an ES module, we need to read and eval it in CommonJS
const configContent = readFileSync(configPath, "utf8");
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

function startServer(PORT = 8080) {
  const app = express();
  const bareServer = createBareServer("/ca/");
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

  const server = createServer((req, res) => {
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
  });

  return server;
}

// Start server if this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = startServer();
  
  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
  });
}

export { startServer };
