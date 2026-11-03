import type { Request } from 'express';

const IPV4_MAPPED_PREFIX = '::ffff:';

/**
 * IP клиента с учётом `trust proxy` (за nginx или dev-прокси Vite — из X-Forwarded-For).
 * IPv4, пришедший через IPv6-сокет (::ffff:127.0.0.1), приводится к обычному виду.
 */
export const getClientIp = (request: Request): string => {
  const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';

  return ip.startsWith(IPV4_MAPPED_PREFIX) ? ip.slice(IPV4_MAPPED_PREFIX.length) : ip;
};
