// Règles des pseudos, appliquées à la création du compte (les comptes existants ne sont pas touchés).
// La liste de mots interdits est une base à compléter au fil de la bêta.
const FORMAT = /^[A-Za-z0-9_-]{3,20}$/

// Mots qui ne doivent pas apparaître dans un pseudo (comparés sans séparateurs ni leet : « Ad_m1n » = « admin »).
const RESERVED = ['admin', 'moderat', 'modo', 'support', 'staff', 'system', 'official', 'officiel', 'castleraid', 'anonymous']
// Mots techniques ou génériques, refusés seuls (avec ou sans chiffres et séparateurs : « null », « NULL_42 », « n-u-l-l »).
// Comparés en entier pour ne pas bloquer des mots qui les contiennent (« banane » contient « nan »).
const GENERIC = ['null', 'undefined', 'unknown', 'none', 'nan', 'nil', 'void', 'root', 'guest', 'user', 'player', 'joueur', 'anonyme', 'inconnu', 'nobody', 'everyone', 'bot']
const OFFENSIVE = ['fuck', 'shit', 'bitch', 'nazi', 'hitler', 'rape', 'nigg', 'faggot', 'putain', 'pute', 'salope', 'salop', 'connard', 'connasse', 'enculer', 'encule', 'fdp', 'ntm', 'viol']

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' }

// Le chiffre 1 peut se lire « i » ou « l » : on essaie les deux lectures.
function normalize(name: string, one: 'i' | 'l'): string {
  return [...name.toLowerCase()].map((c) => (c === '1' ? one : (LEET[c] ?? c))).filter((c) => /[a-z]/.test(c)).join('')
}

// Uniquement les lettres : « NULL_42 » devient « null ».
const lettersOnly = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '')

// Renvoie le motif du refus, ou null si le pseudo est accepté.
export function usernameProblem(name: string): string | null {
  if (!FORMAT.test(name)) return 'Pseudo de 3 à 20 caractères : lettres, chiffres, _ et -.'
  if (!/^[A-Za-z0-9]/.test(name) || !/[A-Za-z0-9]$/.test(name)) return 'Le pseudo doit commencer et finir par une lettre ou un chiffre.'
  if (/[_-]{2}/.test(name)) return 'Pas deux _ ou - de suite dans un pseudo.'
  if ((name.match(/[A-Za-z]/g) ?? []).length < 2) return 'Le pseudo doit contenir au moins 2 lettres.'
  const readings = [normalize(name, 'i'), normalize(name, 'l')]
  if (readings.some((plain) => RESERVED.some((word) => plain.includes(word)))) return 'Ce pseudo est réservé.'
  if (readings.some((plain) => GENERIC.includes(plain)) || GENERIC.includes(lettersOnly(name))) return 'Ce pseudo est réservé.'
  if (readings.some((plain) => OFFENSIVE.some((word) => plain.includes(word)))) return 'Ce pseudo n’est pas autorisé.'
  return null
}
