/**
 * RepairPro - Public tracking links for work orders
 *
 * A link is "<work order id>-<signature>", where the signature is an HMAC of
 * the id under JWT_SECRET. Nothing is stored: the link for an order is always
 * the same, and it cannot be guessed for another order without the secret.
 */

import crypto from 'node:crypto';
import { JWT_SECRET } from '../middleware/auth.js';

const sign = (id) => crypto.createHmac('sha256', JWT_SECRET).update(`track:${id}`).digest('base64url').slice(0, 22);

export const trackingToken = (workOrderId) => `${workOrderId}-${sign(workOrderId)}`;

export const trackingPath = (workOrderId) => `/track/${trackingToken(workOrderId)}`;

/** @returns {number|null} the work order id, or null if the token is not genuine */
export function parseTrackingToken(token) {
  const match = /^(\d{1,10})-([A-Za-z0-9_-]{22})$/.exec(String(token || ''));
  if (!match) return null;
  const id = Number(match[1]);
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(match[2]);
  return crypto.timingSafeEqual(expected, given) ? id : null;
}
