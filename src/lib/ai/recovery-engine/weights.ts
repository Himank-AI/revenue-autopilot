/**
 * Heuristic recovery scoring — NOT a trained ML model.
 *
 * Each factor is scored 0–100, then combined with fixed weights:
 *
 *   Customer history                 25%
 *   Failure type                     20%
 *   Retry history                    15%
 *   Payment method                   10%
 *   Transaction value                10%
 *   Time since failure               10%
 *   Historical recovery pattern      10%
 *
 * Probability = clamp(score / 100, 0.04, 0.92) and is labeled
 * `heuristicRecoveryProbability` until a real model exists.
 */
export const SCORE_WEIGHTS = {
  customerHistory: 0.25,
  failureType: 0.2,
  retryHistory: 0.15,
  paymentMethod: 0.1,
  transactionValue: 0.1,
  timeSinceFailure: 0.1,
  historicalRecoveryPattern: 0.1,
} as const;

export type ScoreFactor = keyof typeof SCORE_WEIGHTS;

export const TEMPORARY_FAILURES = [
  "NETWORK_FAILURE",
  "GATEWAY_TIMEOUT",
  "BANK_DECLINE",
  "UPI_FAILURE",
] as const;
