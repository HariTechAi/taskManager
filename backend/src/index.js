const http = require('node:http');
const express = require('express');
const cors = require('cors');
const { WebSocketServer, WebSocket } = require('ws');
const { createDatabase } = require('./db/database');
const { createTaskModel } = require('./models/task');
const { createTasksRouter } = require('./routes/tasks');

/**
 * Build configured Express application + HTTP server + WebSocket sync server.
 * @param {object} [options]
 * @param {string} [options.dbPath]
 */
function createApp(options = {}) {
  const db = createDatabase(options.dbPath);
  const taskModel = createTaskModel(db);

  const app = express();
  app.use(cors());
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  function broadcastTasksUpdated() {
    const message = JSON.stringify({ type: 'tasks_updated', timestamp: Date.now() });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/tasks', createTasksRouter(taskModel, broadcastTasksUpdated));

  // Fallback error handler for malformed JSON or unexpected errors
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, server, wss, db };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0';
  const { server, wss, db } = createApp();

  server.listen(PORT, HOST, () => {
    console.log(`Task Manager API + WebSocket listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    wss.close();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApp };
