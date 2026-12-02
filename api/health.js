// Vercel serverless: GET /api/health
import { healthJson } from "../lib/agent.js";

export default function handler(_req, res) {
  res.status(200).json(healthJson());
}
