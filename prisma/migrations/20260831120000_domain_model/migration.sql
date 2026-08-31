-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AutopilotStatus" AS ENUM ('OFF', 'ANALYSIS', 'APPROVAL', 'FULL');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'ABANDONED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('UPI', 'CARD', 'NETBANKING', 'WALLET');

-- CreateEnum
CREATE TYPE "FailureReason" AS ENUM ('INSUFFICIENT_FUNDS', 'BANK_DECLINE', 'NETWORK_FAILURE', 'GATEWAY_TIMEOUT', 'CARD_EXPIRED', 'AUTHENTICATION_FAILURE', 'UPI_FAILURE', 'CHECKOUT_ABANDONED', 'SUBSCRIPTION_FAILURE');

-- CreateEnum
CREATE TYPE "RecoveryAction" AS ENUM ('SMART_RETRY', 'PAYMENT_LINK', 'PAYMENT_REMINDER', 'ALTERNATE_PAYMENT_METHOD', 'ESCALATE', 'NO_ACTION');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "RecoveryOpportunityStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RECOVERED', 'CLOSED', 'EXHAUSTED');

-- CreateEnum
CREATE TYPE "AIActionStatus" AS ENUM ('PENDING', 'EXECUTED', 'SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AgentEventType" AS ENUM ('DETECTED', 'PREDICTED', 'SIMULATED', 'DECIDED', 'ACTED', 'MEASURED', 'LEARNED', 'RETRY_ATTEMPTED', 'PAYMENT_LINK_CREATED', 'RECOVERY_SUCCEEDED', 'RECOVERY_FAILED');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CheckoutEventType" AS ENUM ('CHECKOUT_STARTED', 'PAYMENT_STARTED', 'PAYMENT_FAILED', 'CHECKOUT_ABANDONED', 'PAYMENT_SUCCESS');

-- CreateTable
CREATE TABLE "Merchant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "businessType" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "autopilotStatus" "AutopilotStatus" NOT NULL DEFAULT 'APPROVAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Merchant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "lifetimeValuePaise" INTEGER NOT NULL DEFAULT 0,
    "transactionCount" INTEGER NOT NULL DEFAULT 0,
    "successfulPayments" INTEGER NOT NULL DEFAULT 0,
    "failedPayments" INTEGER NOT NULL DEFAULT 0,
    "preferredPaymentMethod" "PaymentMethod" NOT NULL,
    "riskLevel" "RiskLevel" NOT NULL DEFAULT 'LOW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "TransactionStatus" NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "failureReason" "FailureReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "recoveryScore" INTEGER NOT NULL DEFAULT 0,
    "recoveryProbability" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estimatedRecoverableAmountPaise" INTEGER NOT NULL DEFAULT 0,
    "recommendedAction" "RecoveryAction",
    "riskLevel" "RiskLevel" NOT NULL DEFAULT 'LOW',

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAttempt" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" "TransactionStatus" NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "failureReason" "FailureReason",
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckoutEvent" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "eventType" "CheckoutEventType" NOT NULL,
    "productValuePaise" INTEGER NOT NULL,
    "paymentMethod" "PaymentMethod",
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckoutEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "nextBillingDate" TIMESTAMP(3) NOT NULL,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastPaymentStatus" "TransactionStatus" NOT NULL DEFAULT 'SUCCESS',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryOpportunity" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "recoveryScore" INTEGER NOT NULL,
    "recoveryProbability" DOUBLE PRECISION NOT NULL,
    "estimatedRecoveryPaise" INTEGER NOT NULL,
    "priority" INTEGER NOT NULL,
    "recommendedAction" "RecoveryAction" NOT NULL,
    "reasoning" TEXT NOT NULL,
    "status" "RecoveryOpportunityStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecoveryOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAction" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "actionType" "RecoveryAction" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AIActionStatus" NOT NULL DEFAULT 'PENDING',
    "executedAt" TIMESTAMP(3),
    "result" TEXT,
    "attemptedAmountPaise" INTEGER NOT NULL DEFAULT 0,
    "recoveredAmountPaise" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AIAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryResult" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "attemptedAmountPaise" INTEGER NOT NULL,
    "recoveredAmountPaise" INTEGER NOT NULL DEFAULT 0,
    "failureReason" "FailureReason",
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentEvent" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "type" "AgentEventType" NOT NULL,
    "transactionId" TEXT,
    "actionId" TEXT,
    "message" TEXT NOT NULL,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryRule" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "minimumRecoveryProbability" DOUBLE PRECISION NOT NULL DEFAULT 0.35,
    "maximumRetryAttempts" INTEGER NOT NULL DEFAULT 3,
    "maximumTransactionAmount" INTEGER NOT NULL DEFAULT 2500000,
    "requireApprovalAboveAmount" INTEGER NOT NULL DEFAULT 500000,
    "maximumCustomerReminders" INTEGER NOT NULL DEFAULT 2,
    "allowedActions" "RecoveryAction"[],

    CONSTRAINT "RecoveryRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimulationRun" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "action" "RecoveryAction" NOT NULL,
    "predictedUplift" DOUBLE PRECISION NOT NULL,
    "predictedAmountPaise" INTEGER NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimulationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentDecision" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "selectedAction" "RecoveryAction" NOT NULL,
    "policyAllowed" BOOLEAN NOT NULL,
    "requiresApproval" BOOLEAN NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "reasoning" TEXT NOT NULL,
    "toolTrace" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Merchant_autopilotStatus_idx" ON "Merchant"("autopilotStatus");

-- CreateIndex
CREATE INDEX "Customer_merchantId_idx" ON "Customer"("merchantId");

-- CreateIndex
CREATE INDEX "Customer_merchantId_riskLevel_idx" ON "Customer"("merchantId", "riskLevel");

-- CreateIndex
CREATE INDEX "Customer_email_idx" ON "Customer"("email");

-- CreateIndex
CREATE INDEX "Transaction_merchantId_status_idx" ON "Transaction"("merchantId", "status");

-- CreateIndex
CREATE INDEX "Transaction_merchantId_createdAt_idx" ON "Transaction"("merchantId", "createdAt");

-- CreateIndex
CREATE INDEX "Transaction_customerId_idx" ON "Transaction"("customerId");

-- CreateIndex
CREATE INDEX "Transaction_failureReason_idx" ON "Transaction"("failureReason");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_merchantId_paymentId_key" ON "Transaction"("merchantId", "paymentId");

-- CreateIndex
CREATE INDEX "PaymentAttempt_transactionId_idx" ON "PaymentAttempt"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAttempt_transactionId_attemptNumber_key" ON "PaymentAttempt"("transactionId", "attemptNumber");

-- CreateIndex
CREATE INDEX "CheckoutEvent_merchantId_timestamp_idx" ON "CheckoutEvent"("merchantId", "timestamp");

-- CreateIndex
CREATE INDEX "CheckoutEvent_customerId_idx" ON "CheckoutEvent"("customerId");

-- CreateIndex
CREATE INDEX "CheckoutEvent_sessionId_idx" ON "CheckoutEvent"("sessionId");

-- CreateIndex
CREATE INDEX "Subscription_merchantId_status_idx" ON "Subscription"("merchantId", "status");

-- CreateIndex
CREATE INDEX "Subscription_customerId_idx" ON "Subscription"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryOpportunity_transactionId_key" ON "RecoveryOpportunity"("transactionId");

-- CreateIndex
CREATE INDEX "RecoveryOpportunity_merchantId_status_idx" ON "RecoveryOpportunity"("merchantId", "status");

-- CreateIndex
CREATE INDEX "RecoveryOpportunity_priority_idx" ON "RecoveryOpportunity"("priority");

-- CreateIndex
CREATE INDEX "AIAction_transactionId_idx" ON "AIAction"("transactionId");

-- CreateIndex
CREATE INDEX "AIAction_status_idx" ON "AIAction"("status");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryResult_actionId_key" ON "RecoveryResult"("actionId");

-- CreateIndex
CREATE INDEX "AgentEvent_merchantId_timestamp_idx" ON "AgentEvent"("merchantId", "timestamp");

-- CreateIndex
CREATE INDEX "AgentEvent_transactionId_idx" ON "AgentEvent"("transactionId");

-- CreateIndex
CREATE INDEX "RecoveryRule_merchantId_idx" ON "RecoveryRule"("merchantId");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckoutEvent" ADD CONSTRAINT "CheckoutEvent_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckoutEvent" ADD CONSTRAINT "CheckoutEvent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryOpportunity" ADD CONSTRAINT "RecoveryOpportunity_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryOpportunity" ADD CONSTRAINT "RecoveryOpportunity_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAction" ADD CONSTRAINT "AIAction_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryResult" ADD CONSTRAINT "RecoveryResult_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "AIAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentEvent" ADD CONSTRAINT "AgentEvent_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentEvent" ADD CONSTRAINT "AgentEvent_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentEvent" ADD CONSTRAINT "AgentEvent_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "AIAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryRule" ADD CONSTRAINT "RecoveryRule_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimulationRun" ADD CONSTRAINT "SimulationRun_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "RecoveryOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentDecision" ADD CONSTRAINT "AgentDecision_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "RecoveryOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

