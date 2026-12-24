/**
 * База для запуска на своём компьютере без аккаунта Neon: Postgres в памяти,
 * который отвечает так же, как HTTP-адрес Neon. После остановки данные пропадают.
 */
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
await db.exec(await Bun.file(new URL('./schema.sql', import.meta.url)).text())

// Neon отдаёт значения текстом, а в числа и даты их превращает уже его драйвер.
const asText = Object.fromEntries([16, 20, 21, 23, 25, 114, 2950, 3802].map((oid) => [oid, (value: string) => value]))

Bun.serve({
  port: 8788,
  hostname: '127.0.0.1',
  async fetch(request) {
    const { query, params } = (await request.json()) as { query: string; params: unknown[] }
    try {
      const { rows, fields } = await db.query(query, params, { rowMode: 'array', parsers: asText })
      return Response.json({ command: 'SELECT', rowCount: rows.length, rows, fields: fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })) })
    } catch (error) {
      return Response.json({ message: String(error) }, { status: 400 })
    }
  },
})
console.log('База для разработки: http://127.0.0.1:8788')
