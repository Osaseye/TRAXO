import zlib from 'zlib';

const MIN_COMPRESS_BYTES = 1024;

/**
 * Lightweight zero-dependency gzip compression middleware for JSON/text responses.
 * Cuts candle, signal, and trade payload egress bandwidth by ~75-85%.
 */
export function gzipMiddleware(req: any, res: any, next: any): void {
  const acceptEncoding = String(req.headers?.['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) {
    next();
    return;
  }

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
    if (buf.length < MIN_COMPRESS_BYTES) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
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
