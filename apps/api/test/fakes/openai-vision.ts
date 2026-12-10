/** Servidor falso compatível com /v1/chat/completions para o fallback GPT Vision. */
import { createServer } from "node:http";
const port = Number(process.argv[2] ?? 4301);
let calls = 0;
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url?.endsWith("/chat/completions")) {
      calls++;
      const parsed = JSON.parse(body);
      const hasImage = JSON.stringify(parsed.messages).includes("data:image/");
      const content = JSON.stringify({ merchant: "Continente", merchantNif: "502011475", date: "2026-12-08", time: "18:42", total: hasImage ? 53.82 : null, vat: 3.05, currency: "EUR", atcud: "JFQ7H2K9-45678" });
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ id: "x", object: "chat.completion", created: 0, model: parsed.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] }));
    }
    if (req.url === "/__stats") { res.writeHead(200).end(JSON.stringify({ calls })); return; }
    res.writeHead(404).end();
  });
}).listen(port, () => console.log(`fake openai :${port}`));
