// Une case de la grille vaut 1000 unités : toute la simulation calcule en entiers.
export const UNIT = 1000

// Racine carrée entière par la méthode de Newton, sans flottant.
export function isqrt(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`isqrt attend un entier positif : ${n}`)
  if (n < 2) return n
  let x = n
  let y = Math.floor((x + 1) / 2)
  while (y < x) {
    x = y
    y = Math.floor((x + Math.floor(n / x)) / 2)
  }
  return x
}
