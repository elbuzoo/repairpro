/**
 * RepairPro - Global Error Handler
 */

export function errorHandler(err, req, res, _next) {
  console.error('[Error]', err.stack || err.message);

  // MySQL duplicate entry
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with that value already exists.' });
  }

  // Validation errors (from express-validator)
  if (err.type === 'validation') {
    return res.status(422).json({ error: 'Validation failed.', details: err.details });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'An unexpected error occurred.',
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
  });
}

export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}
