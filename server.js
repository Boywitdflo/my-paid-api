import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";

const app = express();

const payTo = "0x904340Ba0E6D1D89c01cf6f0A49cABE1445Cc7a7";

const facilitator = new HTTPFacilitatorClient({
  url: "https://x402.org/facilitator"
});

const resourceServer = new x402ResourceServer(facilitator)
  .register("eip155:84532", new ExactEvmScheme());

app.get("/", (req, res) => {
  res.json({
    name: "My Paid API",
    status: "online",
    description: "A USDC payment-enabled API using x402"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

app.use(
  paymentMiddleware(
    {
      "GET /paid": {
        accepts: [{
          scheme: "exact",
          price: "$0.005",
          network: "eip155:84532",
          payTo
        }],
        description: "Premium access to My Paid API"
      }
    },
    resourceServer
  )
);

app.get("/paid", (req, res) => {
  res.json({
    message: "Payment verified",
    service: "My Paid API",
    result: "Protected API access granted"
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running on ${PORT}`));
