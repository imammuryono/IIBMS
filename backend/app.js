const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess } = require('./utils/response');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const masterRoutes = require('./modules/master/master.routes');
const underwritingRoutes = require('./modules/underwriting/underwriting.routes');
const auditRoutes = require('./modules/audit/audit.routes');

const app = express();
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: false,
}));
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  validate: { xForwardedForHeader: false },
}));

app.use((req, res, next) => {
  res.locals.requestId = uuidv4();
  next();
});

// Serve Operational Frontend UI
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Healthcheck
app.get('/api/v1/health', (_req, res) => {
  return sendSuccess(res, {
    message: 'IIBMS API is healthy',
    data: { service: 'IIBMS', phase: 'Phase 4 Underwriting MVP', status: 'UP' },
  });
});

// Domain RESTful API v1
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/master', masterRoutes);
app.use('/api/v1/underwriting', underwritingRoutes);
app.use('/api/v1/audit-logs', auditRoutes);

// SPA Fallback to index.html for non-API routes
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  return res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

app.use(errorHandler);

module.exports = app;