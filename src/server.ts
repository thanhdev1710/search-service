import express from "express";
import { esClient } from "./esClient";
import { initIndices } from "./initIndices";
import { startNats } from "./natsSubscriber";
import searchRouter from "./routes/search.routes";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./swagger";

const app = express();

app.use(express.json());

// Health
app.get("/health", (_, res) => res.json({ ok: true }));

// Swagger
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/docs-json", (_, res) => res.json(swaggerSpec));

// Routes chính
app.use("/api/v1", searchRouter);

async function waitForEs() {
  const maxRetries = 30;
  const delayMs = 2000;

  for (let i = 1; i <= maxRetries; i++) {
    try {
      await esClient.ping();
      console.log("✅ Elasticsearch is ready");
      return;
    } catch {
      console.log(`⏳ Elasticsearch not ready (${i}/${maxRetries})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  throw new Error("Elasticsearch not reachable after retries");
}

(async () => {
  try {
    await waitForEs();
    await initIndices();
    await startNats();

    const port = Number(process.env.PORT || 4002);
    app.listen(port, () => {
      console.log(`SearchService listening on ${port}`);
      console.log(`📖 Swagger UI: https://localhost:${port}/docs`);
    });
  } catch (err) {
    console.error("❌ SearchService startup failed:", err);
    process.exit(1);
  }
})();
