const express = require("express");

const app = express();
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    name: "My Paid API",
    status: "online",
    description: "A USDC payment-enabled API using x402"
  });
});

app.get("/paid", (req, res) => {
  res.json({
    message: "API endpoint is working",
    result: "Payment integration will be configured next."
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy" });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`API running on port ${PORT}`);
});
