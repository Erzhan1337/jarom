import { neon, neonConfig } from '@neondatabase/serverless'

interface Env {
  /** Строка подключения Neon. Задаётся секретом, в репозитории её нет. */
  DATABASE_URL: string
  /** Адреса сайта через запятую. */
  ALLOWED_ORIGINS: string
  /** Считает запросы с одного адреса, чтобы пароль нельзя было быстро перебирать. */
  LIMITER: RateLimit
  /** Только для запуска на своём компьютере, см. dev-db.ts. */
  DEV_DB_ENDPOINT?: string
}

const MAX_BODY = 12_000_000

/** Записи приходят уже зашифрованными: ни сервер, ни база не могут их прочитать. */
export default {
  async fetch(request, env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? ''
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' }
    if (env.ALLOWED_ORIGINS.split(',').some((allowed) => allowed.trim() === origin)) {
      headers['Access-Control-Allow-Origin'] = origin
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
      headers['Access-Control-Allow-Methods'] = 'GET, POST'
      headers['Access-Control-Max-Age'] = '86400'
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    try {
      const { success } = await env.LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })
      if (!success) return new Response('{"error":"busy"}', { status: 429, headers })
      const { status, body } = await handle(request, env)
      return new Response(body, { status, headers })
    } catch (error) {
      // В тексте ошибки базы может оказаться строка подключения, поэтому пишем только вид ошибки.
      console.error(error instanceof Error ? error.name : 'Error')
      return new Response('{"error":"server"}', { status: 500, headers })
    }
  },
} satisfies ExportedHandler<Env>

const fail = (status: number, error: string) => ({ status, body: JSON.stringify({ error }) })

async function handle(request: Request, env: Env): Promise<{ status: number; body: string }> {
  if (env.DEV_DB_ENDPOINT) neonConfig.fetchEndpoint = env.DEV_DB_ENDPOINT
  const sql = neon(env.DATABASE_URL)
  const { pathname, searchParams } = new URL(request.url)
  const route = `${request.method} ${pathname}`

  if (route === 'GET /info') {
    const [space] = await sql`select id, salt from space`
    if (!space) return fail(500, 'schema')
    return { status: 200, body: JSON.stringify({ app: 'jarom', space: space.id, salt: space.salt }) }
  }

  if (route === 'POST /claim') {
    const { salt, token } = await request.json<{ salt: unknown; token: unknown }>()
    if (typeof salt !== 'string' || typeof token !== 'string' || salt.length > 100 || !TOKEN.test(token)) return fail(400, 'format')
    const [row] = await sql`select jarom_claim(${salt}, ${await sha256(token)}) as ok`
    return row?.ok ? { status: 200, body: '{"ok":true}' } : fail(409, 'claimed')
  }

  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  // Мусор отсекаем до обращения к базе, чтобы он её не будил.
  if (!TOKEN.test(token)) return fail(401, 'auth')

  // База отдаёт готовый JSON текстом. Повторный разбор съел бы бесплатные 10 мс процессора.
  let rows: Record<string, unknown>[]
  if (route === 'GET /changes') {
    const since = Number(searchParams.get('since'))
    if (!Number.isSafeInteger(since) || since < 0) return fail(400, 'format')
    rows = await sql`select jarom_changes(${await sha256(token)}, ${since}) as body`
  } else if (route === 'POST /push') {
    if (Number(request.headers.get('Content-Length')) > MAX_BODY) return fail(413, 'size')
    const items = await request.text()
    if (items.length > MAX_BODY) return fail(413, 'size')
    rows = await sql`select jarom_push(${await sha256(token)}, ${items}::jsonb) as body`
  } else return fail(404, 'route')

  const body = rows[0]?.body
  return typeof body === 'string' ? { status: 200, body } : fail(401, 'auth')
}

/** 32 случайных на вид байта в base64: их выводит из пароля браузер. */
const TOKEN = /^[A-Za-z0-9+/]{43}=$/

/** В базе лежит только отпечаток: по нему войти нельзя, даже если база утечёт. */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
