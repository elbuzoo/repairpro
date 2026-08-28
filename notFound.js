/**
 * RepairPro — Middleware 404 Not Found
 *
 * Se registra DESPUÉS de todas las rutas.
 * Responde con JSON cuando ninguna ruta coincide con la petición.
 */

export function notFound(req, res) {
  res.status(404).json({
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
}
