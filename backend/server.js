require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const Webhook = require('./models/Webhook');

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pulsehook';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// In-memory fallback cache in case MongoDB is temporarily unavailable or connecting
let memoryWebhooks = [];
let isMongoConnected = false;

// Socket.io setup with CORS
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    credentials: false,
  },
});

// Middleware
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  })
);

// Normalize Content-Type headers (handles duplicate 'application/json,application/json' or case variations)
app.use((req, res, next) => {
  const ct = req.headers['content-type'];
  if (ct) {
    if (Array.isArray(ct)) {
      req.headers['content-type'] = 'application/json';
    } else if (typeof ct === 'string' && ct.toLowerCase().includes('application/json')) {
      req.headers['content-type'] = 'application/json';
    }
  }
  next();
});

// Express json and urlencoded parser with larger limits for webhook payloads
app.use(
  express.json({
    limit: '10mb',
    type: ['application/json', '*/json', '*/*+json'],
    verify: (req, res, buf) => {
      try {
        req.rawBody = buf.toString('utf8');
      } catch (e) {}
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Raw/text body parser fallback for any other content type
app.use(express.text({ limit: '10mb', type: '*/*' }));

// Fallback error handler for malformed JSON bodies (returns clean 400 Bad Request instead of crashing)
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.warn(`[PulseHook Backend] Malformed JSON received from ${req.ip || 'client'}: ${err.message}`);
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON payload',
      message: 'The request body could not be parsed as valid JSON. Please check syntax.',
      details: err.message,
    });
  }
  next(err);
});

// Connect to MongoDB using Mongoose
console.log(`[PulseHook Backend] Connecting to MongoDB at: ${MONGO_URI}`);

mongoose
  .connect(MONGO_URI, {
    serverSelectionTimeoutMS: 4000,
  })
  .then(() => {
    isMongoConnected = true;
    console.log('[PulseHook Backend] [OK] MongoDB connected successfully');
  })
  .catch((err) => {
    isMongoConnected = false;
    console.warn(
      `[PulseHook Backend] [WARN] MongoDB connection warning: ${err.message}. Running in resilient mode with memory fallback.`
    );
  });

mongoose.connection.on('connected', () => {
  isMongoConnected = true;
  console.log('[PulseHook Backend] Mongoose connection open');
});

mongoose.connection.on('disconnected', () => {
  isMongoConnected = false;
  console.log('[PulseHook Backend] Mongoose disconnected');
});

mongoose.connection.on('error', (err) => {
  isMongoConnected = false;
  console.warn(`[PulseHook Backend] Mongoose error: ${err.message}`);
});

// Helper to determine event type from common headers
function detectEventType(headers, body) {
  if (headers['x-github-event']) return `github.${headers['x-github-event']}`;
  if (headers['stripe-signature'] || (body && body.object === 'event')) {
    return body && body.type ? `stripe.${body.type}` : 'stripe.webhook';
  }
  if (headers['x-shopify-topic']) return `shopify.${headers['x-shopify-topic']}`;
  if (headers['x-clerk-event-type']) return `clerk.${headers['x-clerk-event-type']}`;
  if (headers['x-event-key']) return `bitbucket.${headers['x-event-key']}`;
  if (body && body.event) return `custom.${body.event}`;
  if (body && body.action) return `custom.${body.action}`;
  return 'generic.webhook';
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`[PulseHook Socket] Client connected: ${socket.id}`);

  // Send initial handshake state
  socket.emit('connection:ack', {
    message: 'Connected to PulseHook real-time engine',
    socketId: socket.id,
    mongoConnected: isMongoConnected,
    timestamp: new Date().toISOString(),
  });

  socket.on('disconnect', () => {
    console.log(`[PulseHook Socket] Client disconnected: ${socket.id}`);
  });
});

// 1. Core Webhook Endpoint: POST /api/webhook
app.post('/api/webhook', async (req, res) => {
  const startTime = Date.now();

  try {
    let rawBody = req.body;
    if (typeof rawBody === 'string' && rawBody.trim().length > 0) {
      try {
        rawBody = JSON.parse(rawBody);
      } catch (e) {
        // keep as string
      }
    } else if (
      (!rawBody || (typeof rawBody === 'object' && Object.keys(rawBody).length === 0)) &&
      req.rawBody &&
      req.rawBody.trim().length > 0
    ) {
      try {
        rawBody = JSON.parse(req.rawBody);
      } catch (e) {}
    }

    const headers = req.headers;
    const query = req.query;
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const eventType = detectEventType(headers, rawBody);
    const payloadString = typeof rawBody === 'object' ? JSON.stringify(rawBody) : String(rawBody || '');
    const payloadSize = Buffer.byteLength(payloadString, 'utf8');

    const webhookData = {
      _id: new mongoose.Types.ObjectId().toString(),
      method: 'POST',
      path: req.originalUrl || req.path || '/api/webhook',
      headers,
      body: rawBody,
      query,
      ip,
      eventType,
      payloadSize,
      statusCode: 200,
      timestamp: new Date(),
      createdAt: new Date(),
    };

    let broadcastPayload = webhookData;

    // 1. Save to MongoDB using Mongoose Webhook Model
    if (isMongoConnected) {
      try {
        const webhookDoc = new Webhook({
          _id: webhookData._id,
          method: webhookData.method,
          path: webhookData.path,
          headers: webhookData.headers,
          body: webhookData.body,
          query: webhookData.query,
          ip: webhookData.ip,
          eventType: webhookData.eventType,
          payloadSize: webhookData.payloadSize,
          statusCode: webhookData.statusCode,
          timestamp: webhookData.timestamp,
        });
        const savedDoc = await webhookDoc.save();
        broadcastPayload = savedDoc.toObject ? savedDoc.toObject() : savedDoc;
        console.log(`[PulseHook DB] Saved webhook ${webhookData._id} to MongoDB`);
      } catch (dbErr) {
        console.error('[PulseHook DB] Error saving to MongoDB:', dbErr.message);
      }
    }

    // Also keep in memory buffer (latest 200)
    memoryWebhooks.unshift(broadcastPayload);
    if (memoryWebhooks.length > 200) {
      memoryWebhooks.pop();
    }

    // 2. Instantly emit the saved document/payload to frontend using Socket.io
    io.emit('webhook', broadcastPayload);
    io.emit('webhook:received', broadcastPayload);
    console.log(`[PulseHook Socket] Broadcasted webhook ${broadcastPayload._id} (${eventType}) to all clients`);

    // 3. Return 200 OK response
    return res.status(200).json({
      success: true,
      message: 'Webhook received and broadcasted successfully',
      id: webhookData._id,
      eventType: webhookData.eventType,
      processingTimeMs: Date.now() - startTime,
      timestamp: webhookData.timestamp,
    });
  } catch (error) {
    console.error('[PulseHook Backend] Webhook handling error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to process webhook',
      details: error.message,
    });
  }
});

// Also support other HTTP methods on /api/webhook for developer testing (GET, PUT, PATCH, DELETE)
app.all('/api/webhook', async (req, res) => {
  if (req.method === 'POST') return; // already handled above

  try {
    let rawBody = req.body;
    if (typeof rawBody === 'string' && rawBody.trim().length > 0) {
      try {
        rawBody = JSON.parse(rawBody);
      } catch (e) {}
    } else if (
      (!rawBody || (typeof rawBody === 'object' && Object.keys(rawBody).length === 0)) &&
      req.rawBody &&
      req.rawBody.trim().length > 0
    ) {
      try {
        rawBody = JSON.parse(req.rawBody);
      } catch (e) {}
    }

    const headers = req.headers;
    const query = req.query;
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const eventType = detectEventType(headers, rawBody);
    const payloadString = typeof rawBody === 'object' ? JSON.stringify(rawBody) : String(rawBody || '');
    const payloadSize = Buffer.byteLength(payloadString, 'utf8');

    const webhookData = {
      _id: new mongoose.Types.ObjectId().toString(),
      method: req.method,
      path: req.originalUrl || req.path || '/api/webhook',
      headers,
      body: rawBody,
      query,
      ip,
      eventType,
      payloadSize,
      statusCode: 200,
      timestamp: new Date(),
      createdAt: new Date(),
    };

    if (isMongoConnected) {
      try {
        const webhookDoc = new Webhook(webhookData);
        await webhookDoc.save();
      } catch (e) {
        console.warn('DB save warning:', e.message);
      }
    }

    memoryWebhooks.unshift(webhookData);
    if (memoryWebhooks.length > 200) memoryWebhooks.pop();

    io.emit('webhook', webhookData);
    io.emit('webhook:received', webhookData);

    return res.status(200).json({
      success: true,
      message: `${req.method} webhook received and broadcasted successfully`,
      id: webhookData._id,
      eventType: webhookData.eventType,
      timestamp: webhookData.timestamp,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/webhooks - Retrieve stored webhooks
app.get('/api/webhooks', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 50;

    if (isMongoConnected) {
      const docs = await Webhook.find().sort({ createdAt: -1 }).limit(limit).lean();
      return res.status(200).json({
        success: true,
        source: 'mongodb',
        count: docs.length,
        data: docs,
      });
    }

    // Fallback to memory
    return res.status(200).json({
      success: true,
      source: 'memory',
      count: memoryWebhooks.length,
      data: memoryWebhooks.slice(0, limit),
    });
  } catch (error) {
    return res.status(200).json({
      success: true,
      source: 'memory',
      count: memoryWebhooks.length,
      data: memoryWebhooks,
    });
  }
});

// DELETE /api/webhooks - Clear all webhooks
app.delete('/api/webhooks', async (req, res) => {
  try {
    memoryWebhooks = [];
    if (isMongoConnected) {
      await Webhook.deleteMany({});
    }
    io.emit('webhooks:cleared');
    return res.status(200).json({
      success: true,
      message: 'All webhooks cleared',
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/webhooks/:id - Delete a single webhook
app.delete('/api/webhooks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    memoryWebhooks = memoryWebhooks.filter((w) => w._id !== id);
    if (isMongoConnected) {
      await Webhook.findByIdAndDelete(id);
    }
    io.emit('webhook:deleted', { id });
    return res.status(200).json({
      success: true,
      message: `Webhook ${id} deleted`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/health - Health & Diagnostic status
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'PulseHook Backend',
    uptime: process.uptime(),
    port: PORT,
    mongoConnected: isMongoConnected,
    totalInMemory: memoryWebhooks.length,
    activeSockets: io.engine.clientsCount,
    timestamp: new Date().toISOString(),
  });
});

// Root welcome endpoint
app.get('/', (req, res) => {
  res.send({
    service: 'PulseHook Webhook Ingestion API',
    status: 'running',
    endpoints: {
      webhookReceiver: 'POST /api/webhook',
      getWebhooks: 'GET /api/webhooks',
      clearWebhooks: 'DELETE /api/webhooks',
      health: 'GET /api/health',
    },
    socketUrl: `http://localhost:${PORT}`,
  });
});

// Start Server
server.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`[PulseHook] Server running on port ${PORT}`);
  console.log(`[PulseHook] Ingestion URL: http://localhost:${PORT}/api/webhook`);
  console.log(`[PulseHook] Socket.io listening for client connections`);
  console.log(`[PulseHook] MongoDB URI: ${MONGO_URI}`);
  console.log(`===============================================`);
});
