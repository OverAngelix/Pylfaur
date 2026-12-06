import { buildApp } from './app.ts'

const port = Number(process.env.PORT ?? 3100)
const app = buildApp()

await app.listen({ port, host: '0.0.0.0' })
