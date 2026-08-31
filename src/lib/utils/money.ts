const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const INR_COMPACT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Convert paise (integer) to rupees. Division is display-only — never store the result. */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function formatInr(paise: number): string {
  return INR.format(paiseToRupees(paise));
}

/** Canonical INR formatter. Amounts in must be integer paise. */
export function formatINR(paise: number): string {
  return formatInr(paise);
}

export function formatInrCompact(paise: number): string {
  return INR_COMPACT.format(paiseToRupees(paise));
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

/** Expected recoverable paise = amount × probability, rounded to integer paise. */
export function calculateRecoveryAmount(amountPaise: number, recoveryProbability: number): number {
  if (amountPaise <= 0 || recoveryProbability <= 0) {
    return 0;
  }
  return Math.round(amountPaise * Math.min(1, recoveryProbability));
}

/** recovered / attempted. Returns 0 when attempted is 0. Not a money value. */
export function calculateRecoveryRate(recoveredPaise: number, attemptedPaise: number): number {
  if (attemptedPaise <= 0) {
    return 0;
  }
  return recoveredPaise / attemptedPaise;
}
