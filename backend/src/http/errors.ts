export type ErrorCode =
  | "INVALID_INPUT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

export type ErrorBody = { error: { code: ErrorCode; message: string } };

export function errorBody(code: ErrorCode, message: string): ErrorBody {
  return { error: { code, message } };
}

type MappedError = { statusCode: number; body: ErrorBody };

const INTERNAL_ERROR: MappedError = {
  statusCode: 500,
  body: errorBody("INTERNAL_ERROR", "Something went wrong. Please try again."),
};

function readStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return undefined;
  return typeof error.statusCode === "number" ? error.statusCode : undefined;
}

export function mapError(error: unknown): MappedError {
  const statusCode = readStatusCode(error);
  switch (statusCode) {
    case 413:
      return { statusCode, body: errorBody("PAYLOAD_TOO_LARGE", "Request body is too large.") };
    case 415:
      return { statusCode, body: errorBody("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.") };
    case 429:
      return { statusCode, body: errorBody("RATE_LIMITED", "Too many requests. Please wait a moment and try again.") };
    case undefined:
      return INTERNAL_ERROR;
    default:
      return statusCode >= 400 && statusCode < 500
        ? { statusCode: 400, body: errorBody("INVALID_INPUT", "The request could not be processed.") }
        : INTERNAL_ERROR;
  }
}
