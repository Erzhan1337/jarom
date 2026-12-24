export interface PasswordRules {
  length: number
  digits: boolean
  symbols: boolean
  /** Без знаков, которые легко спутать: l, I, 1, O, 0. */
  readable: boolean
}

const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.?' }
const CONFUSING = /[lI1O0]/g

/** Случайное число от 0 до max без перекоса, который даёт простой остаток от деления. */
function randomBelow(max: number): number {
  const limit = 2 ** 32 - (2 ** 32 % max)
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box)
  while (box[0]! >= limit)
  return box[0]! % max
}

export function generatePassword({ length, digits, symbols, readable }: PasswordRules): string {
  const sets = [SETS.lower, SETS.upper, ...(digits ? [SETS.digits] : []), ...(symbols ? [SETS.symbols] : [])].map((set) => (readable ? set.replace(CONFUSING, '') : set))
  const all = sets.join('')
  // Подбираем целиком, пока не встретятся все виды знаков: так все подходящие пароли равновероятны.
  for (;;) {
    const password = Array.from({ length }, () => all[randomBelow(all.length)]).join('')
    if (sets.every((set) => [...password].some((ch) => set.includes(ch)))) return password
  }
}
