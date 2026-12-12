const { sendError } = require('../utils/response');

function errorHandler(err, _req, res, _next) {
  return sendError(res, err);
}

module.exports = { errorHandler };
