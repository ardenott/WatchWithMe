import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './db/index.js';
import { setIo } from './socket/index.js';
import { setupSocketHandlers } from './socket/handlers.js';
import { requireAccount } from './middleware/account.js';
import accountRouter from './routes/account.js';
import adminRouter from './routes/admin.js';
import authRouter from './routes/auth.js';
import sessionsRouter from './routes/sessions.js';
import moviesRouter from './routes/movies.js';
import proxyRouter from './routes/proxy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_DEV = process.env.NODE_ENV !== 'production';

// Initialize database
initDatabase();

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: IS_DEV ? {
    origin: ['http://localhost:5173'],
    credentials: true,
  } : false,
});

setIo(io);
setupSocketHandlers(io);

// Number of reverse proxies in front of the app. Must stay 0 when exposed directly:
// otherwise clients can fake their IP and dodge the login limit.
app.set('trust proxy', parseInt(process.env.TRUST_PROXY || '0'));

// Security headers
app.use((req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Middleware
if (IS_DEV) {
  app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
}
app.use(express.json({ limit: '100kb' }));

// API Routes
app.use('/api/admin', adminRouter);
app.use('/api/auth', authRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/account', accountRouter);
app.use('/api/movies', requireAccount, moviesRouter);
app.use('/api/proxy', proxyRouter);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve frontend in production
if (!IS_DEV) {
  const frontendPath = path.join(__dirname, '../../frontend/dist');
  app.use(express.static(frontendPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('Request failed:', err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Bad request' });
});

export { httpServer, io, IS_DEV };
