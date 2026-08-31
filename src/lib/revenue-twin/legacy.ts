/** Layer 1 twin snapshot shape — kept so existing imports keep compiling. */
export interface RevenueLeak {
  paymentId: string;
  amountPaise: number;
  failureReason: string | null;
  recoverable: boolean;
}

export interface TwinSnapshot {
  merchantId: string;
  paymentsIngested: number;
  leaks: RevenueLeak[];
  atRiskPaise: number;
  recoveredPaise: number;
}
