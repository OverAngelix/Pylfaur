import type { WorkshopInfo } from '../../client/src/profile-api.ts'

// L'Atelier d'un compte neuf, tel que le serveur le renvoie (niveau 1) ; les tests changent ce dont ils ont besoin.
export const WORKSHOP: WorkshopInfo = {
  miners: 1,
  maxMiners: 3,
  minerPrice: 120,
  lumberjacks: 1,
  maxLumberjacks: 2,
  lumberjackPrice: 100,
  warehouse: { level: 1, cap: 400, nextCap: 800, price: 300 },
  mine: { depth: 1, cells: 36, dug: 10, stonePerCell: 2, status: 'digging', descentCost: 100 },
  woodPerHour: 6,
  stonePerHour: 8,
}
