// Le pointeur principal est-il un doigt ? Les textes d'aide parlent alors de toucher, sinon de cliquer.
export function isTouchPrimary(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}
