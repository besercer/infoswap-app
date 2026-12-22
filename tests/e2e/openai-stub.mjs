// Stand-in for the OpenAI Responses API during E2E runs (OPENAI_BASE_URL points
// here). Answers instantly with a fixed Megaprompt that reveals what it was sent:
// how many <notiz> blocks arrived and whether a previous version came along.
import http from "node:http";

const PORT = Number(process.env.OPENAI_STUB_PORT ?? 4010);

const server = http.createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200).end("ok");
    return;
  }
  if (req.method !== "POST" || req.url !== "/v1/responses") {
    res.writeHead(404).end();
    return;
  }

  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const { input = "" } = JSON.parse(raw);
    const notes = (input.match(/<notiz[ >]/g) ?? []).length;
    const round = input.includes("<vorige_version>") ? "überarbeitet" : "erste Version";
    const text = [
      `**Ampel:** 🟡 Gelb – Stub, ${round}`,
      "",
      "## Megaprompt",
      "```text",
      "<role>Stub</role>",
      "```",
      "",
      `Notizen: ${notes}`,
    ].join("\n");

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text }] }],
      })
    );
  });
});

server.listen(PORT, "127.0.0.1");
