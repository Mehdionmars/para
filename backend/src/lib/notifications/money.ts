/** Rounds to the centime: 361.5 * 3 is 1084.5, not 1084.4999999999998. */
export const cents = (n: number) => Math.round(n * 100) / 100

/**
 * An amount in dirhams as a customer reads it. Decimals are kept when there
 * are any and omitted when there are none: a receipt must not round a price
 * it prints (12.5 is not 13), and a whole amount does not need ",00".
 */
export const money = (n: number) => `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(cents(n))} MAD`
