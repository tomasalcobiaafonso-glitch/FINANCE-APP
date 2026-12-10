/** Nome do cookie de sessão do Auth.js (prefixo __Secure- em HTTPS). Partilhado entre middleware e servidor. */
export const sessionCookieName = (https: boolean) => (https ? "__Secure-authjs.session-token" : "authjs.session-token");
export const SESSION_MAX_AGE = 60 * 60 * 12;
export const authSecret = () => process.env.AUTH_SECRET ?? "";

export interface ApiTokens {
  accessToken: string;
  refreshToken: string;
  accessExpires: number; // epoch ms
}
