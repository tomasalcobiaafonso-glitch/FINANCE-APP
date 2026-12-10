/**
 * Servidor falso do Azure Document Intelligence (REST 2024-11-30) para testes.
 * Implementa o protocolo assíncrono real: POST :analyze → 202 + Operation-Location → GET (running → succeeded).
 * Responde com um talão "Continente" ou, se a imagem contiver "LOWCONF", com confiança baixa (força GPT Vision).
 *   tsx test/fakes/azure-docintel.ts 4300
 */
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const port = Number(process.argv[2] ?? 4300);
const ops = new Map<string, { polls: number; low: boolean }>();
let analyzeCalls = 0;

const receipt = (low: boolean) => ({
  status: "succeeded",
  analyzeResult: {
    apiVersion: "2024-11-30",
    modelId: "prebuilt-receipt",
    content: "CONTINENTE MODELO\nNIF: 502011475\nATCUD: JFQ7H2K9-45678\n08/12/2026 18:42\nIVA 6% 3,05\nTOTAL A PAGAR EUR 53,82",
    documents: [{
      docType: "receipt.retailMeal",
      confidence: low ? 0.5 : 0.97,
      fields: {
        MerchantName: { type: "string", valueString: "Continente", content: "CONTINENTE MODELO", confidence: low ? 0.4 : 0.98 },
        MerchantTaxId: { type: "string", valueString: "502011475", confidence: 0.9 },
        TransactionDate: { type: "date", valueDate: "2026-12-08", confidence: 0.97 },
        TransactionTime: { type: "time", valueTime: "18:42:00", confidence: 0.95 },
        Total: { type: "currency", valueCurrency: { amount: 53.82, currencyCode: "EUR" }, confidence: low ? 0.3 : 0.96 },
        TotalTax: { type: "currency", valueCurrency: { amount: 3.05, currencyCode: "EUR" }, confidence: 0.9 },
      },
    }],
  },
});

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.headers["ocp-apim-subscription-key"] !== "test-key") {
      res.writeHead(401, { "content-type": "application/json" });
      return res.end(JSON.stringify({ error: { code: "401", message: "Access denied" } }));
    }
    const url = new URL(req.url!, `http://localhost:${port}`);
    if (req.method === "POST" && url.pathname.endsWith("/documentModels/prebuilt-receipt:analyze")) {
      analyzeCalls++;
      const parsed = JSON.parse(body || "{}");
      const content = Buffer.from(parsed.base64Source ?? "", "base64").toString("latin1");
      const id = randomUUID();
      ops.set(id, { polls: 0, low: content.includes("LOWCONF") });
      res.writeHead(202, { "operation-location": `http://localhost:${port}/documentintelligence/documentModels/prebuilt-receipt/analyzeResults/${id}?api-version=2024-11-30`, "retry-after": "0" });
      return res.end();
    }
    const m = url.pathname.match(/analyzeResults\/([\w-]+)$/);
    if (req.method === "GET" && m && ops.has(m[1])) {
      const op = ops.get(m[1])!;
      op.polls++;
      res.writeHead(200, { "content-type": "application/json", "retry-after": "0" });
      return res.end(JSON.stringify(op.polls < 2 ? { status: "running" } : receipt(op.low)));
    }
    if (url.pathname === "/__stats") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ analyzeCalls }));
    }
    res.writeHead(404).end();
  });
}).listen(port, () => console.log(`fake docintel :${port}`));
