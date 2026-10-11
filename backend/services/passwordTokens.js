/**
 * RepairPro - Set-password links (password reset and staff invitations)
 *
 * The token is a JWT signed with JWT_SECRET + the user's current password
 * hash, so it stops verifying the moment the password changes (single use)
 * without needing a token column on `users`.
 */

import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../middleware/auth.js';

export const PASSWORD_TOKEN_TYPES = ['reset', 'invite'];

export const resetSecret = (user) => JWT_SECRET + user.password_hash;

export const appUrl = () => process.env.APP_URL || `http://localhost:${process.env.PORT || 3001}`;

/**
 * @param {{id: number, password_hash: string}} user
 * @param {'reset'|'invite'} type
 * @returns {string} link to the app's "choose a password" screen
 */
export function passwordLink(user, type) {
  const token = jwt.sign({ userId: user.id, type }, resetSecret(user), { expiresIn: type === 'invite' ? '7d' : '1h' });
  // In the URL fragment, not the query string: a fragment is never sent
  // to the server, so the token stays out of access logs and Referer.
  return `${appUrl()}/#reset=${token}`;
}
