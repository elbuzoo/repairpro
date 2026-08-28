/**
 * RepairPro — Manejador Global de Errores
 *
 * Captura todos los errores que llegan vía next(err) desde las rutas.
 * Devuelve respuestas JSON estructuradas con el código HTTP apropiado.
 * En desarrollo incluye el stack trace; en producción lo omite.
 */

export function errorHandler(err, req, res, next) {
  // Si ya se enviaron headers, delegar al manejador por defecto de Express
  if (res.headersSent) {
    return next(err);
  }

  const isDev = process.env.NODE_ENV !== 'production';

  // Log completo en consola para debugging
  console.error('[Error]', {
    message: err.message,
    code:    err.code,
    path:    req.method + ' ' + req.originalUrl,
    ...(isDev && { stack: err.stack }),
  });

  // ── Errores MySQL conocidos ──────────────────────────────────────────────
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      error: 'Ya existe un registro con ese valor. Por favor verifica los datos.',
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(422).json({
      error: 'El registro referenciado no existe en la base de datos.',
    });
  }

  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({
      error: 'No se puede eliminar: otros registros dependen de este elemento.',
    });
  }

  if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR') {
    return res.status(503).json({
      error: 'No se pudo conectar a la base de datos. Verifica la configuración.',
    });
  }

  // ── Errores de validación custom ─────────────────────────────────────────
  if (err.type === 'validation') {
    return res.status(422).json({
      error:   'Error de validación.',
      details: err.details || [],
    });
  }

  // ── Error con status code explícito ─────────────────────────────────────
  const status = err.status || err.statusCode || 500;
  const message = status < 500
    ? err.message
    : (isDev ? err.message : 'Error interno del servidor.');

  res.status(status).json({
    error: message,
    ...(isDev && status >= 500 && { stack: err.stack }),
  });
}
