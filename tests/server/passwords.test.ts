import { describe, expect, test } from 'vitest'
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../../server/src/passwords.ts'

describe('mots de passe', () => {
  test('le bon mot de passe est reconnu, un autre non', async () => {
    const stored = await hashPassword('correct horse battery')
    expect(await verifyPassword('correct horse battery', stored)).toBe(true)
    expect(await verifyPassword('correct horse batterz', stored)).toBe(false)
    expect(await verifyPassword('', stored)).toBe(false)
  })

  test('le mot de passe n’apparaît jamais dans l’empreinte, et chaque empreinte a son sel', async () => {
    const a = await hashPassword('secret-1234')
    const b = await hashPassword('secret-1234')
    expect(a).not.toContain('secret-1234')
    expect(a).not.toBe(b)
    expect(a.startsWith('scrypt$')).toBe(true)
  })

  test('une empreinte illisible n’est jamais acceptée', async () => {
    for (const stored of ['', 'texte', 'bcrypt$1$2$3$a$b', 'scrypt$16384$8$1$$']) {
      expect(await verifyPassword('x', stored), stored).toBe(false)
    }
  })

  test('le mot de passe factice refuse toujours', async () => {
    expect(await verifyAgainstDummy('n’importe quoi')).toBe(false)
  })
})
