// Un replay maximal (une entrée par tick pendant tout le raid : 4 500 ticks pour 150 s) pèse environ 235 Ko ; un joystick analogique change presque à chaque tick.
export const BODY_LIMIT = 320 * 1024

// Comptes : jeton valable 3 mois, 5 échecs de connexion au maximum puis blocage.
export const SESSION_DAYS = 90
export const MAX_LOGIN_FAILURES = 5
export const LOCK_MINUTES = 15
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

// Retours des joueurs : un message de 10 à 1 000 caractères, 5 par jour et par compte, gardés un an.
export const FEEDBACK_MESSAGE_MIN = 10
export const FEEDBACK_MESSAGE_MAX = 1000
export const FEEDBACK_DAILY_QUOTA = 5
export const FEEDBACK_RETENTION_DAYS = 365
