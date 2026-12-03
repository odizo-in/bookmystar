import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { ENV } from './config/env';
import apiRoutes from './routes';
import { errorHandler } from './middleware/error.middleware';
import { apiLimiter } from './middleware/rateLimiter';

const app: Application = express();

// Security Headers
app.use(helmet());

// CORS Configuration
app.use(
  cors({
    origin: ENV.NODE_ENV !== 'production' ? true : [ENV.FRONTEND_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-razorpay-signature'],
  })
);

// Request Parsing (capture rawBody for Razorpay webhook HMAC verification)
app.use(cookieParser());
app.use(express.json({
  limit: '10mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging
if (ENV.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Global API Rate Limiting
app.use('/api', apiLimiter);

// Root informational endpoint
app.get('/', (req: Request, res: Response) => {
  res.status(200).json({
    name: 'BookMyStar Production Backend Engine',
    status: 'ONLINE',
    version: '1.0.0',
    frontendUrl: ENV.FRONTEND_URL,
    apiHealth: '/api/health',
    message: 'Backend API is running. Open BookMyStar Frontend at http://localhost:3000',
  });
});

// Mount API routes
app.use('/api', apiRoutes);

// Fallback 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.url}`,
  });
});

// Global Error Handler
app.use(errorHandler);

export default app;
