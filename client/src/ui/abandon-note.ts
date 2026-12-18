import { TROPHIES_ATTACKER_LOSS } from '@pylfaur/sim'

// Ce que coûte d'abandonner un raid sur le château d'un autre : le serveur le compte comme une défaite, et il reste décompté du quota.
export function abandonNote(trophies: number): string {
  const loss = Math.min(Math.max(0, trophies), -TROPHIES_ATTACKER_LOSS)
  const price = loss > 0 ? `−${loss} trophée${loss > 1 ? 's' : ''}` : 'aucun trophée à perdre'
  return `Abandonner compte comme une défaite (${price}), et ce raid reste décompté de ton quota.`
}
