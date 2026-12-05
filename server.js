import express from "express";

import { paymentMiddleware } from "@x402/express";

import {
  x402ResourceServer,
  HTTPFacilitatorClient
} from "@x402/core/server";

import {
  registerExactEvmScheme
} from "@x402/evm/exact/server";

import {
  declareDiscoveryExtension
} from "@x402/extensions/bazaar";

const app = express();

const PORT = process.env.PORT || 3000;
const VERSION = "3.0.0";

const NETWORK = "eip155:8453";

const BASE_URL =
  "https://my-paid-api-production.up.railway.app";

const PAY_TO = process.env.PAY_TO_ADDRESS;

if (!PAY_TO || !/^0x[a-fA-F0-9]{40}$/.test(PAY_TO)) {
  throw new Error("A valid PAY_TO_ADDRESS is required");
}

// Browser CORS
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, PAYMENT-SIGNATURE"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "PAYMENT-REQUIRED, PAYMENT-RESPONSE"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Mainnet payment facilitator
const facilitator = new HTTPFacilitatorClient({
  url: "https://api.cdp.coinbase.com/platform/v2/x402"
});

// x402 resource server
const resourceServer = new x402ResourceServer(facilitator);

registerExactEvmScheme(resourceServer);

// Main API
app.get("/", (req, res) => {
  res.json({
    name: "My Paid API",
    version: VERSION,
    status: "online",
    network: NETWORK,
    paymentProtocol: "x402"
  });
});

// Health
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "My Paid API"
  });
});

// Version
app.get("/version", (req, res) => {
  res.json({
    version: VERSION,
    network: NETWORK,
    networkName: "Base Mainnet",
    paymentProtocol: "x402"
  });
});

// OpenAPI
app.get("/openapi.json", (req, res) => {
  res.json({
    openapi: "3.1.0",
    info: {
      title: "My Paid API",
      version: VERSION,
      description: "USDC-paid API access using x402."
    },
    servers: [{ url: BASE_URL }],
    paths: {
      "/paid": {
        get: {
          summary: "Access premium API data",
          description: "Costs $0.005 USDC on Base mainnet.",
          responses: {
            "200": {
              description: "Payment accepted."
            },
            "402": {
              description: "Payment required."
            }
          }
        }
      }
    }
  });
});

// x402 discovery
app.get("/.well-known/x402", (req, res) => {
  res.json({
    name: "My Paid API",
    version: VERSION,
    protocol: "x402",
    resources: [
      {
        url: `${BASE_URL}/paid`,
        method: "GET",
        network: NETWORK,
        scheme: "exact",
        price: "$0.005",
        currency: "USDC"
      }
    ]
  });
});

// Bazaar discovery metadata
const bazaarMetadata = declareDiscoveryExtension({
  input: {},
  inputSchema: {
    type: "object",
    properties: {},
    additionalProperties: false
  },
  output: {
    example: {
      success: true,
      message: "Payment verified",
      service: "My Paid API",
      result: "Premium API access granted"
    },
    schema: {
      type: "object",
      properties: {
        success: { type: "boolean" },
        message: { type: "string" },
        service: { type: "string" },
        result: { type: "string" }
      }
    }
  }
});

// Compatibility: return the 402 challenge in JSON as well
// as in the standard PAYMENT-REQUIRED header.
app.use((req, res, next) => {
  const originalEnd = res.end;

  res.end = function (chunk, encoding, callback) {
    if (res.statusCode === 402) {
      const header = res.getHeader("PAYMENT-REQUIRED");

      if (header) {
        try {
          let challenge;

          try {
            challenge = JSON.parse(String(header));
          } catch {
            challenge = JSON.parse(
              Buffer.from(String(header), "base64").toString("utf8")
            );
          }

          const body = JSON.stringify(challenge);

          res.setHeader(
            "Content-Type",
            "application/json; charset=utf-8"
          );

          res.setHeader(
            "Content-Length",
            Buffer.byteLength(body)
          );

          if (typeof encoding === "function") {
            callback = encoding;
          }

          return originalEnd.call(
            this,
            body,
            "utf8",
            callback
          );
        } catch (error) {
          console.error("402 JSON conversion failed:", error);
        }
      }
    }

    return originalEnd.call(this, chunk, encoding, callback);
  };

  next();
});

// Protect paid endpoint
app.use(
  paymentMiddleware(
    {
      "GET /paid": {
        accepts: [
          {
            scheme: "exact",
            price: "$0.005",
            network: NETWORK,
            payTo: PAY_TO
          }
        ],

        description:
          "Access premium API data for $0.005 USDC on Base mainnet.",

        mimeType: "application/json",

        resource: {
          url: `${BASE_URL}/paid`,
          description: "My Paid API premium endpoint",
          mimeType: "application/json",
          serviceName: "My Paid API",
          tags: ["USDC", "API", "Web3", "AI-agents"]
        },

        extensions: {
          ...bazaarMetadata
        }
      }
    },
    resourceServer
  )
);

// Paid response
app.get("/paid", (req, res) => {
  res.json({
    success: true,
    message: "Payment verified",
    service: "My Paid API",
    result: "Premium API access granted"
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found"
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error("API error:", err);

  res.status(500).json({
    success: false,
    error: "Internal server error"
  });
});

// Start
app.listen(PORT, () => {
  console.log(`My Paid API ${VERSION} running on port ${PORT}`);
  console.log(`Network: ${NETWORK}`);
});
