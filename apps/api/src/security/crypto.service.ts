import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encriptação de campos sensíveis (IBAN, segredo TOTP) com AES-256-GCM.
 * Em produção a chave vem do Azure Key Vault (referência no App Service), com rotação via prefixo de versão.
 * Formato: v1.<iv>.<tag>.<ciphertext> (base64url)
 */
@Injectable()
export class CryptoService {
  private key = Buffer.from(process.env.FIELD_ENCRYPTION_KEY ?? Buffer.alloc(32).toString("base64"), "base64");

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv, cipher.getAuthTag(), ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
  }

  decrypt(payload: string): string {
    const [v, iv, tag, ct] = payload.split(".");
    if (v !== "v1") throw new Error("Versão de chave desconhecida");
    const d = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
  }
}
