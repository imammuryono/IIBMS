const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess } = require('./utils/response');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 200 }));

app.use((req, res, next) => {
  res.locals.requestId = uuidv4();
  next();
});

app.get('/api/v1/health', (_req, res) => {
  return sendSuccess(res, {
    message: 'IIBMS Foundation API is healthy',
    data: { service: 'IIBMS', phase: 'Phase 3 Foundation', status: 'UP' },
  });
});

app.use(errorHandler);

module.exports = app;
