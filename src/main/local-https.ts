import { request } from 'node:https'

export class HttpError extends Error {
  constructor(readonly status: number, readonly body: string) {
    super(`HTTP ${status}${body ? `: ${body.slice(0, 200)}` : ''}`)
  }
}

/**
 * A JSON request to a League service on this machine. The game (port 2999) and the League client
 * both serve HTTPS with a self-signed Riot certificate, so certificate checks are off for these
 * localhost requests only. Rejects with HttpError on a non-2xx answer, or the socket error.
 */
export function localJson<T>(port: number, path: string, opts: {
  method?: string
  auth?: string
  body?: unknown
  timeout?: number
} = {}): Promise<T> {
  const payload = opts.body === undefined ? undefined : JSON.stringify(opts.body)
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1',
      port,
      path,
      method: opts.method ?? 'GET',
      rejectUnauthorized: false,
      timeout: opts.timeout ?? 1500,
      headers: {
        Accept: 'application/json',
        ...(opts.auth ? { Authorization: `Basic ${Buffer.from(`riot:${opts.auth}`).toString('base64')}` } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => (body += chunk))
      res.on('end', () => {
        const status = res.statusCode ?? 0
        if (status < 200 || status >= 300) return reject(new HttpError(status, body))
        if (!body) return resolve(undefined as T)
        try { resolve(JSON.parse(body) as T) } catch (e) { reject(e) }
      })
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
    req.end(payload)
  })
}
