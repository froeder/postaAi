function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const env = {
  get adminEmail() { return req("ADMIN_EMAIL"); },
  get adminPassword() { return req("ADMIN_PASSWORD"); },
  get sessionSecret() { return req("SESSION_SECRET"); },
  get encryptionKey() { return req("ENCRYPTION_KEY"); },
  get appBaseUrl() { return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/$/, ""); },
  get uploadDir() { return process.env.UPLOAD_DIR ?? "/data/uploads"; },
  get mock() { return process.env.ENABLE_MOCK_PUBLISHERS === "true"; },
  get timezone() { return process.env.DEFAULT_TIMEZONE ?? "America/Sao_Paulo"; },
  get secureCookie() { return (process.env.APP_BASE_URL ?? "").startsWith("https://"); },
};