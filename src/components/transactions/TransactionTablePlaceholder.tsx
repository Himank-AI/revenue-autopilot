export function TransactionTablePlaceholder() {
  return (
    <p className="text-sm text-muted-foreground">
      Provider-normalized payments will list here. The UI talks to PaymentProvider, never Razorpay APIs.
    </p>
  );
}
