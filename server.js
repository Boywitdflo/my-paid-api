import express from "express";

import {
  paymentMiddleware
} from "@x402/express";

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
const VERSION = "5.0.0";

const NETWORK = "eip155:8453";

const BASE_URL =
  "https://my-paid-api-production.up.railway.app";

const PAY_TO = process.env.PAY_TO_ADDRESS;

if (!PAY_TO || !/^0x[a-fA-F0-9]{40}$/.test(PAY_TO)) {
  throw new Error("A valid PAY_TO_ADDRESS is required");
}

// CORS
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
    "PAYMENT-REQUIRED, PAYMENT-RESPONSE, EXTENSION-RESPONSES"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// PayAI facilitator
const facilitator = new HTTPFacilitatorClient({
  url: "https://facilitator.payai.network"
});

// x402 resource server
const resourceServer = new x402ResourceServer(facilitator);

registerExactEvmScheme(resourceServer);

// Main endpoint
app.get("/", (req, res) => {
  res.json({
    name: "My Paid API",
    version: VERSION,
    status: "online",
    network: NETWORK,
    networkName: "Base Mainnet",
    paymentProtocol: "x402",
    facilitator: "PayAI"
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
    paymentProtocol: "x402",
    facilitator: "PayAI"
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
    servers: [
      {
        url: BASE_URL
      }
    ],
    paths: {
      "/paid": {
        get: {
          summary: "Access premium API data",
          description: "Costs $0.005 USDC on Base Mainnet.",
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
    facilitator: "PayAI",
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

// Bazaar metadata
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
        success: {
          type: "boolean"
        },
        message: {
          type: "string"
        },
        service: {
          type: "string"
        },
        result: {
          type: "string"
        }
      }
    }
  }
});

// Convert 402 response into JSON body
// while preserving PAYMENT-REQUIRED header.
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
              Buffer.from(
                String(header),
                "base64"
              ).toString("utf8")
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
          console.error(
            "402 JSON conversion failed:",
            error
          );
        }
      }
    }

    return originalEnd.call(
      this,
      chunk,
      encoding,
      callback
    );
  };

  next();
});

// Payment middleware
app.use(
  paymentMiddleware(
    {
      "GET /paid": {
        accepts: [
          {
            scheme: "exact",
            network: NETWORK,
            amount: "5000",
            asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            payTo: PAY_TO,
            maxTimeoutSeconds: 300,
            extra: {
              name: "USD Coin",
              version: "2"
            }
          }
        ],

        resource: `${BASE_URL}/paid`,

        description:
          "Access premium API data for $0.005 USDC on Base Mainnet.",

        mimeType: "application/json",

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
  console.log(
    `My Paid API ${VERSION} running on port ${PORT}`
  );

  console.log(`Network: ${NETWORK}`);
  console.log("Facilitator: PayAI");
})
