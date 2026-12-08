/**
 * RepairPro - Express.js Server
 * Appliance Repair Management System
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { connectDB, query } from './services/db.js';
import authRoutes        from './routes/auth.js';
import customerRoutes    from './routes/customers.js';
import technicianRoutes  from './routes/technicians.js';
import applianceRoutes   from './routes/appliances.js';
import workOrderRoutes   from './routes/workOrders.js';
import inventoryRoutes   from './routes/inventory.js';
import invoiceRoutes     from './routes/invoices.js';
import paymentRoutes     from './routes/payments.js';
import reportRoutes      from './routes/reports.js';
import settingsRoutes    from './routes/settings.js';
import verticalRoutes    from './routes/verticals.js';
import userRoutes        from './routes/users.js';
import publicRoutes      from './routes/public.js';
import subscriptionRoutes from './routes/subscription.js';
import webhookRoutes     from './routes/webhooks.js';
import { errorHandler }  from './middleware/errorHandler.js';
import { notFound }      from './middleware/notFound.js';
import { serviceWorkerSource } from './services/appShell.js';
import { missingProductionConfig, trustProxySetting, clientIpHeader } from './config/env.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app  = express();
const PORT = process.env.PORT || 3001;

// Behind a reverse proxy every request arrives from the proxy's address, so
// without this the rate limiters below would treat all users as one client.
app.set('trust proxy', trustProxySetting());

// ── Security & Middleware ──────────────────────────────────────────────────────
// Scoped 2026-09 (see CLAUDE.md's "Security rules" section): style-src needs
// 'unsafe-inline' because the frontend has ~170 inline style="..." attributes
// (nonces/hashes only cover <style>/<script> elements, not the style
// attribute) -- a deliberate, documented trade-off, not an oversight.
// script-src needs neither 'unsafe-inline' nor 'unsafe-eval': the app has no
// eval()/Function() usage and every event is wired via addEventListener.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ['https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  }
}));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true
}));
// Webhook signatures cover the exact bytes sent, so that path keeps its raw
// body (a Buffer); express.json below then leaves it alone.
app.use('/api/webhooks', express.raw({ type: '*/*', limit: '1mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Health check for the host's load balancer. Registered before the rate
// limiters so its frequent probes never use up a client's allowance.
app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Rate limiting
const ipHeader = clientIpHeader();
const keyGenerator = (req) => (ipHeader && req.get(ipHeader)) || req.ip;
const limiter = rateLimit({
  keyGenerator,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  message: { error: 'Too many requests, please try again later.' }
});
const authLimiter = rateLimit({
  keyGenerator,
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts, please try again later.' }
});
app.use('/api/', limiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password',  authLimiter);
app.use('/api/auth/change-password', authLimiter);

// ── API Routes ─────────────────────────────────────────────────────────────────
app.use('/api/auth',        authRoutes);
app.use('/api/customers',   customerRoutes);
app.use('/api/technicians', technicianRoutes);
app.use('/api/appliances',  applianceRoutes);
app.use('/api/work-orders', workOrderRoutes);
app.use('/api/inventory',   inventoryRoutes);
app.use('/api/invoices',    invoiceRoutes);
app.use('/api/payments',    paymentRoutes);
app.use('/api/reports',     reportRoutes);
app.use('/api/settings',    settingsRoutes);
app.use('/api/verticals',   verticalRoutes);
app.use('/api/users',       userRoutes);
app.use('/api/public',      publicRoutes);
app.use('/api/subscription', subscriptionRoutes);
app.use('/api/webhooks',    webhookRoutes);

// Any unmatched /api/* request is a real 404 -- must come before the SPA
// catch-all below, which otherwise serves index.html (200) for any
// unmatched GET, including a typo'd or removed API endpoint.
app.use('/api', notFound);

// ── Serve Frontend ─────────────────────────────────────────────────────────────
const frontendBuild = path.join(__dirname, '../frontend');
// The service worker carries the app shell's version (a hash of its files),
// so it is generated per request and never cached by the browser: a stale
// sw.js is how a PWA gets stuck on an old version. See services/appShell.js.
app.get('/sw.js', (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-cache');
    res.type('application/javascript').send(serviceWorkerSource(frontendBuild));
  } catch (err) { next(err); }
});
// Pages and the manifest are always revalidated. The service worker
// precaches with cache: 'reload' anyway; this covers the first visit.
app.use(express.static(frontendBuild, {
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html') || filePath.endsWith('manifest.json')) res.set('Cache-Control', 'no-cache');
  }
}));
// Customer-facing status page; the token in the path is read by track.js.
app.get('/track/:token', (req, res) => {
  res.sendFile(path.join(frontendBuild, 'track.html'));
});
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendBuild, 'index.html'));
});

// ── Error Handling ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// ── Start ──────────────────────────────────────────────────────────────────────
async function start() {
  const missing = missingProductionConfig();
  if (missing.length) {
    console.error(`❌ Missing required production settings: ${missing.join(', ')}`);
    process.exit(1);
  }
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`✅ RepairPro server running on http://localhost:${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

start();

export default app;
