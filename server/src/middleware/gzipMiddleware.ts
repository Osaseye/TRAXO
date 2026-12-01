import crypto from 'crypto';
import zlib from 'zlib';

const MIN_COMPRESS_BYTES = 1024;

/**
 * Lightweight zero-dependency ETag (304 Not Modified) + gzip compression middleware
 * for JSON responses.
 * - Returns 304 with 0-byte body on unchanged GET polls (cuts repeat polling egress ~90%).
 * - Compresses JSON payloads >= 1 KB with gzip (cuts first-load egress ~75-85%).
 */
export function gzipMiddleware(req: any, res: any, next: any): void {
  const method = String(req.method || 'GET').toUpperCase();
  const isGetOrHead = method === 'GET' || method === 'HEAD';
  const acceptEncoding = String(req.headers?.['accept-encoding'] || '');
  const acceptsGzip = acceptEncoding.includes('gzip');

  const originalJson = res.json.bind(res);
  res.json = (body: any) => {
    if (res.headersSent) {
      return originalJson(body);
    }

    let serialized: string;
    try {
      serialized = JSON.stringify(body);
    } catch {
      return originalJson(body);
    }

    const buf = Buffer.from(serialized, 'utf8');

    // Conditional GET / ETag check — returns 304 Not Modified (0 bytes) when payload is unchanged
    if (isGetOrHead && (res.statusCode === 200 || !res.statusCode)) {
      const hash = crypto.createHash('md5').update(buf).digest('base64url').slice(0, 16);
      const etag = `W/"${buf.length.toString(16)}-${hash}"`;
      res.setHeader('ETag', etag);
      if (!res.getHeader('Cache-Control')) {
        res.setHeader('Cache-Control', 'no-cache');
      }

      const ifNoneMatch = String(req.headers?.['if-none-match'] || '').trim();
      if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch.includes(etag))) {
        res.status(304).end();
        return res;
      }
    }

    if (!acceptsGzip || buf.length < MIN_COMPRESS_BYTES) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    }

    zlib.gzip(buf, { level: 6 }, (err, compressed) => {
      if (err || res.headersSent) {
        if (!res.headersSent) {
          originalJson(body);
        }
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      res.send(compressed);
    });

    return res;
  };

  next();
}
