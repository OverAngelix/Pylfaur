// Règles des pseudos, appliquées à la création du compte (les comptes existants ne sont pas touchés).
// La liste de mots interdits est une base à compléter au fil de la bêta.
const FORMAT = /^[A-Za-z0-9_-]{3,20}$/

// Mots qui ne doivent pas apparaître dans un pseudo (comparés sans séparateurs ni leet : « Ad_m1n » = « admin »).
const RESERVED = ['admin', 'moderat', 'modo', 'support', 'staff', 'system', 'official', 'officiel', 'castleraid', 'anonymous']
const OFFENSIVE = ['fuck', 'shit', 'bitch', 'nazi', 'hitler', 'rape', 'nigg', 'faggot', 'putain', 'pute', 'salope', 'salop', 'connard', 'connasse', 'enculer', 'encule', 'fdp', 'ntm', 'viol']

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' }

function normalize(name: string): string {
  return [...name.toLowerCase()].map((c) => LEET[c] ?? c).filter((c) => /[a-z]/.test(c)).join('')
}

// Renvoie le motif du refus, ou null si le pseudo est accepté.
export function usernameProblem(name: string): string | null {
  if (!FORMAT.test(name)) return 'Pseudo de 3 à 20 caractères : lettres, chiffres, _ et -.'
  if (!/^[A-Za-z0-9]/.test(name) || !/[A-Za-z0-9]$/.test(name)) return 'Le pseudo doit commencer et finir par une lettre ou un chiffre.'
  if (/[_-]{2}/.test(name)) return 'Pas deux _ ou - de suite dans un pseudo.'
  if ((name.match(/[A-Za-z]/g) ?? []).length < 2) return 'Le pseudo doit contenir au moins 2 lettres.'
  const plain = normalize(name)
  if (RESERVED.some((word) => plain.includes(word))) return 'Ce pseudo est réservé.'
  if (OFFENSIVE.some((word) => plain.includes(word))) return 'Ce pseudo n’est pas autorisé.'
  return null
}
