# CorrodedProxyV2 - Separated Architecture

## Overview
CorrodedProxyV2 has been separated into two distinct components:
1. **Standalone Server** - Handles dynamic proxying and barnode server functionality
2. **Electron Application** - Provides the desktop app interface

## Architecture

### Standalone Server (`server.js`)
- **Port**: 8080 (configurable via PORT environment variable)
- **Functionality**: 
  - Dynamic proxying with Bare server
  - Asset serving from GitHub repositories
  - Static file serving
  - Authentication (if enabled)
- **Routes**:
  - `/` - Main application (index.html)
  - `/home` - New tab page (newtab.html)
  - `/config` - Settings page (settings.html)
  - `/ca/*` - Bare server endpoints
  - `/e/*` - External asset proxying

### Electron Application (`electron-main.cjs`)
- **Functionality**:
  - Desktop window management
  - System integration (downloads, audio capture)
  - Discord RPC integration
  - Window state persistence
- **Connection**: Connects to `http://localhost:8080`

## Usage

### Running the Standalone Server
```bash
# Start the server on default port 8080
npm start

# Or start the server directly
npm run server

# Start on custom port
PORT=3000 npm start
```

### Running the Electron Application
```bash
# Start Electron app (requires server to be running separately)
npm run electron

# Development mode
npm run electron-dev
```

### Complete Workflow
1. Start the server: `npm start`
2. Start the Electron app: `npm run electron`

## Development Scripts
- `npm start` - Run standalone server
- `npm run server` - Run server directly
- `npm run electron` - Run Electron app
- `npm run electron-dev` - Run Electron in development mode
- `npm run build` - Build Electron application

## Configuration
The server uses the same `config.js` file for authentication settings. The Electron app no longer manages server configuration.

## Benefits of Separation
- **Independent Scaling**: Server can be deployed separately from the desktop app
- **Flexible Deployment**: Use the web interface without Electron, or use Electron with a remote server
- **Cleaner Architecture**: Clear separation of concerns between server logic and desktop app features
- **Better Testing**: Server and app can be tested independently
