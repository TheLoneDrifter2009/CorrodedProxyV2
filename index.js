#!/usr/bin/env node

import { startServer } from './server.js';

console.log('Starting CorrodedProxyV2 standalone server...');

const server = startServer(8080);

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down CorrodedProxyV2 server...');
  server.close(() => {
    console.log('Server closed successfully.');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\nReceived SIGTERM, shutting down CorrodedProxyV2 server...');
  server.close(() => {
    console.log('Server closed successfully.');
    process.exit(0);
  });
});