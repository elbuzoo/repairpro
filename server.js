/**
 * RepairPro — Servidor Principal (Entry Point)
 *
 * Inicializa Express, configura middlewares globales,
 * monta todas las rutas bajo /api y activa los manejadores de error.
 *
 * Arranque:
 *   npm run dev   → nodemon (desarrollo, recarga automática)
 *   npm start     → node   (producción)
 */

import 'dotenv/config';
import express         from 'express';
import cors            from 'cors';
import morgan          from 'morgan';
import rateLimit       from 'express-rate-limit';

import { connectDB }         from './services/db.js';
import { errorHandler }      from './middleware/errorHandler.js';
import { notFound }          from './middleware/notFound.js';

// ── Rutas ──────────────────────────────────────────────────────────────────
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

// ── Inicialización ─────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.PORT || 3001;

// ── CORS ───────────────────────────────────────────────────────────────────
// Acepta el CLIENT_URL del .env MÁS orígenes locales comunes de Live Server
const allowedOrigins = [
  process.env.CLIENT_URL,          // ej: http://127.0.0.1:5501
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:5501',
  'http://127.0.0.1:5501',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Permite peticiones sin origin (Postman, curl, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS bloqueado para el origen: ${origin}`));
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));

// Responde a peticiones OPTIONS (preflight) de forma inmediata
app.options('*', cors());

// ── Middlewares generales ──────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ── Rate Limiting ──────────────────────────────────────────────────────────
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutos
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones. Intenta de nuevo en unos minutos.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Demasiados intentos de inicio de sesión. Espera 15 minutos.' },
});

app.use('/api/', generalLimiter);
app.use('/api/auth/login', loginLimiter);

// ── Health check (no requiere auth) ───────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status:  'ok',
    service: 'RepairPro API',
    time:    new Date().toISOString(),
  });
});

// ── Montaje de rutas ───────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/customers',    customerRoutes);
app.use('/api/technicians',  technicianRoutes);
app.use('/api/appliances',   applianceRoutes);
app.use('/api/work-orders',  workOrderRoutes);
app.use('/api/inventory',    inventoryRoutes);
app.use('/api/invoices',     invoiceRoutes);
app.use('/api/payments',     paymentRoutes);
app.use('/api/reports',      reportRoutes);
app.use('/api/settings',     settingsRoutes);

// ── 404 y manejador de errores (SIEMPRE al final) ─────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Arranque del servidor ──────────────────────────────────────────────────
async function start() {
  try {
    // Verifica conexión a MySQL antes de aceptar peticiones
    await connectDB();

    app.listen(PORT, () => {
      console.log('');
      console.log('  🔧 RepairPro API iniciado correctamente');
      console.log(`  📡 Escuchando en: http://localhost:${PORT}`);
      console.log(`  🌍 CORS habilitado para: ${allowedOrigins.join(', ')}`);
      console.log(`  🏷  Entorno: ${process.env.NODE_ENV || 'development'}`);
      console.log('');
    });
  } catch (err) {
    console.error('');
    console.error('❌ Error al iniciar el servidor:', err.message);
    console.error('   Verifica que MySQL esté corriendo y que .env esté configurado.');
    console.error('');
    process.exit(1);
  }
}

start();

export default app;
