import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto"
import { promisify } from "util"
import { deleteCookie, getCookie, setCookie } from "cookies-next/server"
import type { NextApiRequest, NextApiResponse } from "next"
import { serverConfig } from "../config"

const scrypt = promisify(scryptCallback)
const SESSION_COOKIE = "parking_session"
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8
const HASH_PREFIX = "scrypt$"

function signature(value: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(value).digest()
}

function cookieOptions(req: NextApiRequest, res: NextApiResponse) {
  return {
    req,
    res,
    httpOnly: true,
    secure: serverConfig().isProduction,
    sameSite: "lax" as const,
    path: "/",
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex")
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer
  return `${HASH_PREFIX}${salt}$${derivedKey.toString("hex")}`
}

/** True for passwords stored before hashing was introduced. */
export function needsRehash(stored: string): boolean {
  return !stored.startsWith(HASH_PREFIX)
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (needsRehash(stored)) {
    if (password.length !== stored.length) return false
    return timingSafeEqual(Buffer.from(password), Buffer.from(stored))
  }

  const [, salt, expectedHex] = stored.split("$")
  if (!salt || !expectedHex) return false
  const expected = Buffer.from(expectedHex, "hex")
  const actual = (await scrypt(password, salt, expected.length)) as Buffer
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export async function setSessionCookie(
  req: NextApiRequest,
  res: NextApiResponse,
  userId: number
): Promise<void> {
  const value = String(userId)
  const token = `${value}.${signature(value, serverConfig().sessionSecret).toString("base64url")}`
  await setCookie(SESSION_COOKIE, token, {
    ...cookieOptions(req, res),
    maxAge: SESSION_MAX_AGE_SECONDS,
  })
}

export async function clearSessionCookie(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  await deleteCookie(SESSION_COOKIE, cookieOptions(req, res))
}

export async function getSessionUserId(
  req: NextApiRequest,
  res: NextApiResponse
): Promise<number | null> {
  const token = (await getCookie(SESSION_COOKIE, { req, res }))?.toString()
  if (!token) return null
  const separator = token.lastIndexOf(".")
  if (separator < 1) return null
  const value = token.slice(0, separator)
  const supplied = Buffer.from(token.slice(separator + 1), "base64url")
  const expected = signature(value, serverConfig().sessionSecret)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null
  const userId = Number(value)
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null
}
