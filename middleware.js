import { next } from '@vercel/functions';
import { createRemoteJWKSet } from 'jose';
import { canPlay } from './access.js';

const gameHost = 'demolition.hypermanx.com';
const settings = {
  issuer: process.env.CF_ACCESS_ISSUER,
  audience: process.env.CF_ACCESS_AUDIENCE,
  email: process.env.CF_ACCESS_EMAIL,
};
const keys = settings.issuer
  ? createRemoteJWKSet(new URL('/cdn-cgi/access/certs', settings.issuer))
  : null;

export const config = { matcher: '/:path*' };

export default async function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname !== gameHost) {
    url.protocol = 'https:';
    url.host = gameHost;
    return new Response(null, {
      status: 307,
      headers: { Location: url.href, 'Cache-Control': 'private, no-store' },
    });
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (await canPlay(token, keys, settings)) return next();
  return new Response('Google sign-in through Cloudflare Access is required.', {
    status: 403, headers: { 'Cache-Control': 'private, no-store' },
  });
}
