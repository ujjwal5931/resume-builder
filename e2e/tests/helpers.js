import { createHmac } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { MongoClient } from "mongodb";

// Reads settings from ../resumebuilderapi/backend.env (the same file start.command uses)
const envFile = new URL("../../resumebuilderapi/backend.env", import.meta.url);
const fileEnv = {};
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) fileEnv[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const env = (key, fallback) => process.env[key] || fileEnv[key] || fallback;

export const MONGODB_URI = env("MONGODB_URI", "mongodb://localhost:27017/resumebuilder");
export const RAZORPAY_SECRET = env("RAZORPAY_KEY_SECRET", "");
export const PASSWORD = "Str0ng!Pass1";

export const uniqueEmail = (name) => `e2e-${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

export const withDb = async (fn) => {
  const client = await MongoClient.connect(MONGODB_URI);
  try {
    return await fn(client.db());
  } finally {
    await client.close();
  }
};

/** The test plays the role of the inbox: read the verification token from the database. */
export const verificationToken = (email) =>
  withDb(async (db) => (await db.collection("users").findOne({ email }))?.verificationToken);

export const signHmac = (orderId, paymentId) =>
  createHmac("sha256", RAZORPAY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");

/** Creates and verifies an account through the API and returns an access token. */
export const apiUser = async (request, name) => {
  const email = uniqueEmail(name);
  const reg = await request.post("/api/auth/register", { data: { name: "E2E " + name, email, password: PASSWORD } });
  if (reg.status() !== 201) throw new Error("register failed: " + (await reg.text()));
  const token = await verificationToken(email);
  await request.get(`/api/auth/verify-email?token=${token}`);
  const login = await request.post("/api/auth/login", { data: { email, password: PASSWORD } });
  const body = await login.json();
  return { email, token: body.token, id: body.id };
};

/** Logs in through the real login form. */
export const uiLogin = async (page, email, password = PASSWORD) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
};
