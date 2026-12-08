import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64
const COST = { N: 16384, r: 8, p: 1 }

function derive(password: string, salt: Buffer, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { N, r, p }, (error, key) => (error ? reject(error) : resolve(key)))
  })
}

// Format : scrypt$N$r$p$sel$empreinte (les paramètres sont relus à la vérification, on pourra les durcir plus tard).
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, COST.N, COST.r, COST.p)
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !n || !r || !p || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  const actual = await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p))
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

// Pseudo inconnu : on vérifie quand même un mot de passe factice pour ne pas révéler l'existence du compte par le temps de réponse.
let dummy: Promise<string> | null = null
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummy ??= hashPassword('mot de passe factice')
  await verifyPassword(password, await dummy)
  return false
}
