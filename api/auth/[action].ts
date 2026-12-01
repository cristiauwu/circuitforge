import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleAuthApiRequest } from '../../apps/web/server/authCore'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const rawBody = Buffer.concat(chunks).toString('utf8')
  const url = req.url || '/api/auth/session'
  const pathname = url.split('?')[0] ?? url
  const result = handleAuthApiRequest(
    req.method || 'GET',
    pathname,
    typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
    rawBody,
  )
  res.statusCode = result.status
  for (const [key, value] of Object.entries(result.headers)) {
    res.setHeader(key, value)
  }
  res.end(result.body)
}
