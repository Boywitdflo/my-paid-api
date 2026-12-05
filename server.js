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
  declareDiscoveryExtension,
  bazaarResourceServerExtension
} from "@x402/extensions/bazaar";

const app = express();

const PORT = process.env.PORT || 3000;
const VERSION = "3.0.0";

const NETWORK = "eip155:8453";
const PAY_TO = process.env.PAY_TO_ADDRESS;

const BASE_URL =
  "https://my-paid-api-production.up.railway.app";

if (!PAY_TO || !/^0x[a-fA-F0-9]{40}$/.test(PAY_TO)) {
  throw new Error(
    "A valid PAY_TO_ADDRESS environment variable is required"
  );
}

// Browser CORS support
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, OPTIONS"
  );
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

// Production facilitator for Base mainnet
const facilitator = new HTTPFacilitatorClient({
  url: "https://api.cdp.coinbase.com/platform/v2/x402"
});

// Configure x402 resource server
const resourceServer = new x402ResourceServer(facilitator);

registerExactEvmScheme(resourceServer);

resourceServer.registerExtension(
  bazaarResourceServerExtension
);

// Main API information
app.get("/", (req, res) => {
  res.json({
    name: "My Paid API",
    version: VERSION,
    status: "online",
    network: NETWORK,
    paymentProtocol: "x402"
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "My Paid API"
  });
});

// Version information
app.get("/version", (req, res) => {
  res.json({
    version: VERSION,
    network: NETWORK,
    networkName: "Base Mainnet",
    paymentProtocol: "x402"
  });
});

// OpenAPI document
app.get("/openapi.json", (req, res) => {
  res.json({
    openapi: "3.1.0",
    info: {
      title: "My Paid API",
      version: VERSION,
      description:
        "USDC-paid API access using x402 on Base mainnet."
    },
    servers: [
      {
        url: BASE_URL
      }
    ],
    paths: {
      "/paid": {
        get: {
          summary: "Access premium API data",
          description:
            "Requires a $0.005 USDC payment on Base mainnet.",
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

// x402 discovery information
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

// Declare Bazaar discovery metadata
const paidDiscovery = declareDiscoveryExtension({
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
    }
  }
});

// Protect the premium endpoint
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
          "Premium API access for $0.005 USDC on Base mainnet.",
        mimeType: "application/json",
        extensions: {
          ...paidDiscovery
        }
      }
    },
    resourceServer
  )
);

// Premium API response
app.get("/paid", (req, res) => {
  res.json({
    success: true,
    message: "Payment verified",
    service: "My Paid API",
    result: "Premium API access granted"
  });
});

// Unknown routes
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

app.listen(PORT, () => {
  console.log(`My Paid API ${VERSION} running on port ${PORT}`);
  console.log(`Payment network: ${NETWORK}`);
});
