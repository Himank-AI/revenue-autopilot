export class AppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export function jsonError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, code: error.code, error: error.message, status: error.status };
  }
  return {
    ok: false as const,
    code: "internal_error",
    error: error instanceof Error ? error.message : "Unknown error",
    status: 500,
  };
}
