const { sendError } = require('../utils/response');

function errorHandler(err, _req, res, _next) {
  console.error('[IIBMS_ERROR]', err);
  return sendError(res, err);
}

module.exports = { errorHandler };