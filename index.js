import express from "express";
import cors from "cors";
import "dotenv/config";

import {
  isProductWithinPriceLimit,
  parsePriceLimit,
} from "./productPricing.mjs";

import {
  runAgentOrchestrator,
} from "./agents/orchestrator.mjs";

const app = express();

app.use(cors());
app.use(express.json({ limit: "100kb" }));

// ========================================
// PRODUCT SEARCH API
// ========================================

app.get("/api/search", async (req, res) => {
  const query = String(req.query.q || "").trim();

  if (!query) {
    return res.status(400).json({
      error: "Enter a product to search for.",
    });
  }

  if (!process.env.SERPAPI_KEY) {
    return res.status(500).json({
      error: "SERPAPI_KEY is missing from your .env file.",
    });
  }

  try {
    const params = new URLSearchParams({
      engine: "google_shopping",
      q: query,
      api_key: process.env.SERPAPI_KEY,
    });

    const response = await fetch(
      `https://serpapi.com/search.json?${params.toString()}`
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      console.error(
        "SerpApi error:",
        data.error || response.status
      );

      return res.status(502).json({
        error: data.error || "The product search service failed.",
      });
    }

    const priceLimit = parsePriceLimit(query);

    const shoppingResults = Array.isArray(data.shopping_results)
      ? data.shopping_results
      : [];

    const filteredResults = priceLimit
      ? shoppingResults.filter((item) =>
          isProductWithinPriceLimit(item, priceLimit)
        )
      : shoppingResults;

    const products = filteredResults.map((item) => ({
      title: item.title || "Product",
      price: item.price || "Price unavailable",
      store: item.source || "Retailer",
      link: item.product_link || item.link || "",
      image:
        item.thumbnail ||
        item.serpapi_thumbnail ||
        item.image ||
        item.thumbnails?.[0] ||
        "",
      rating: item.rating ?? null,
      reviews: item.reviews ?? null,
    }));

    res.json({ products });

  } catch (error) {
    console.error("Search error:", error.message);

    res.status(500).json({
      error: "Could not reach the product search service.",
    });
  }
});

// ========================================
// MULTI-AGENT AI COMPARISON API
// ========================================

app.post("/api/compare", async (req, res) => {
  const { query, products } = req.body || {};
  const wantsStream = req.query.stream === "true";

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({
      error: "GEMINI_API_KEY is missing from your .env file.",
    });
  }

  if (
    typeof query !== "string" ||
    !query.trim() ||
    !Array.isArray(products) ||
    products.length === 0 ||
    products.some(
      (product) =>
        !product || typeof product !== "object" ||
        Array.isArray(product)
    )
  ) {
    return res.status(400).json({
      error: "Provide a search query and at least one valid product.",
    });
  }

  const sendEvent = (payload) => {
    if (wantsStream && !res.destroyed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    if (wantsStream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      // Keep idle proxies from closing the stream between agent updates.
      const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 10_000);
      res.once("close", () => clearInterval(heartbeat));
    }

    console.log("\n========================================");
    console.log("DEALSTODAY MULTI-AGENT SYSTEM");
    console.log("========================================");
    console.log("Search query:", query);
    console.log("Products received:", products.length);

    const result = await runAgentOrchestrator(
      query.trim(),
      products,
      wantsStream
        ? (event) => sendEvent({ type: "activity", event })
        : undefined
    );

    console.log("========================================");
    console.log("Agent collaboration finished.");
    console.log("Approved:", result.approved);
    console.log("Revisions:", result.revisions);
    console.log("Duration:", result.duration, "ms");
    console.log("========================================\n");

    if (wantsStream) {
      sendEvent({ type: "result", result });
      return res.end();
    }

    res.json(result);

  } catch (error) {
    console.error("Multi-agent error:", error.message);

    if (error.name === "TimeoutError") {
      const payload = { error: "An AI agent took too long to respond. Please try again." };
      if (wantsStream) {
        sendEvent({ type: "error", ...payload });
        return res.end();
      }
      return res.status(504).json(payload);
    }

    if (
      error.status === 429 ||
      error.message?.includes("429") ||
      error.message?.includes("RESOURCE_EXHAUSTED")
    ) {
      const payload = {
        error: "The AI service has reached its usage limit. Please try again later.",
      };
      if (wantsStream) {
        sendEvent({ type: "error", ...payload });
        return res.end();
      }
      return res.status(429).json(payload);
    }

    if (wantsStream) {
      sendEvent({
        type: "error",
        error: "The AI agents could not complete the comparison. Please try again.",
      });
      return res.end();
    }

    res.status(502).json({
      error: "The AI agents could not complete the comparison. Please try again.",
    });
  }
});

// ========================================
// HEALTH CHECK
// ========================================

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    application: "DealsToday",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    searchConfigured: Boolean(process.env.SERPAPI_KEY),
    agents: [
      "Research Agent",
      "Comparison Agent",
      "Critic Agent",
    ],
  });
});

export default app;
