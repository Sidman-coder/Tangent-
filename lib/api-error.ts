// Bug bash B2/B3: what an API route answers when something throws. The
// student reads a plain sentence; Postgres, PostgREST and store text (table
// names, constraint names, "[store] …") stays in the server log, redacted.
// Pure apart from the log line; safe in route handlers and withUser.
import { logServerError } from "./server-log";

export const SERVER_ERROR_MESSAGE = "Something went wrong on our side. Try again in a minute.";
export const NOT_FOUND_MESSAGE = "That isn't there any more. Refresh and try again.";
export const BAD_INPUT_MESSAGE = "Something in that didn't look right. Check it and try again.";

/** 23503: a reference to a row that isn't the student's (or is gone).
 *  PGRST116: a single-row read found nothing. */
const NOT_FOUND = new Set(["23503", "PGRST116"]);
/** 22P02/22007/22008: a value Postgres couldn't read (a bad id or date). */
const BAD_INPUT = new Set(["22P02", "22007", "22008"]);

export type ApiError = { status: number; body: { ok: false; error: string; code: "not_found" | "bad_input" | "server_error" } };

export function apiError(where: string, e: unknown): ApiError {
  logServerError(where, e);
  const code = e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "";
  if (NOT_FOUND.has(code)) return { status: 404, body: { ok: false, error: NOT_FOUND_MESSAGE, code: "not_found" } };
  if (BAD_INPUT.has(code)) return { status: 400, body: { ok: false, error: BAD_INPUT_MESSAGE, code: "bad_input" } };
  return { status: 500, body: { ok: false, error: SERVER_ERROR_MESSAGE, code: "server_error" } };
}
