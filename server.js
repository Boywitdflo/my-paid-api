import express from "express";
import {
  paymentMiddleware,
  x402ResourceServer
} from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";

const app = express();

const VERSION = "2.1.0";
const NETWORK = "eip155:84532";
const NETWORK_NAME = "Base Sepolia";
const PORT = process.env.PORT || 3000;
const PAY_TO = process.env.PAY_TO_ADDRESS;

if (!PAY_TO || !/^0x[a-fA-F0-9]{40}$/.test(PAY_TO)) {
  throw new Error("A valid PAY_TO_ADDRESS environment variable is required");
}

const facilitator = new HTTPFacilitatorClient({
  url: "https://x402.org/facilitator"
});

const resourceServer = new x402ResourceServer(facilitator)
  .register(NETWORK, new ExactEvmScheme());

async function startServer() {
  await resourceServer.initialize();

  app.get("/", (req, res) => {
    res.json({
      name: "My Paid API",
      version: VERSION,
      status: "online",
      description: "A USDC payment-enabled API using x402"
    });
  });

  app.get("/health", (req, res) => {
    res.json({
      status: "healthy",
      service: "My Paid API"
    });
  });

  app.get("/version", (req, res) => {
    res.json({
      version: VERSION,
      network: NETWORK,
      networkName: NETWORK_NAME,
      paymentProtocol: "x402"
    });
  });

  app.use(
    paymentMiddleware(
      {
        "GET /paid": {
          accepts: [{
            scheme: "exact",
            price: "$0.005",
            network: NETWORK,
            payTo: PAY_TO
          }],
          description: "Premium API access through USDC micropayments",
          mimeType: "application/json"
        }
      },
      resourceServer,
      undefined,
      undefined,
      false
    )
  );

  app.get("/paid", (req, res) => {
    res.json({
      success: true,
      message: "Payment verified",
      service: "My Paid API",
      result: "Premium API access granted"
    });
  });

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: "Endpoint not found"
    });
  });

  app.use((err, req, res, next) => {
    console.error("API error:", err);

    res.status(500).json({
      success: false,
      error: "Internal server error"
    });
  });

  app.listen(PORT, () => {
    console.log(`My Paid API running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
