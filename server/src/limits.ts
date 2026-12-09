// Un replay maximal (une entrée par tick pendant tout le raid) pèse environ 94 Ko.
export const BODY_LIMIT = 128 * 1024

// Comptes : jeton valable 3 mois, 5 échecs de connexion au maximum puis blocage.
export const SESSION_DAYS = 90
export const MAX_LOGIN_FAILURES = 5
export const LOCK_MINUTES = 15
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128
