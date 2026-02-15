import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { login, getCachedToken } from "../services/auth.js";

export async function authRoutes(app: FastifyInstance) {
  // GET /token — returns cached token or triggers a new login
  app.get("/token", async (_req, reply) => {
    const cached = getCachedToken();

    if (cached.token && !cached.expired) {
      return reply.send({
        token: cached.token,
        cookies: cached.cookies,
        fromCache: true,
      });
    }

    const result = await login();
    if (!result.success) {
      return reply.status(401).send({ error: result.error });
    }

    return reply.send({
      token: result.token,
      cookies: result.cookies,
      fromCache: false,
    });
  });

  // POST /webhook/login — login with custom credentials
  app.post("/webhook/login", async (req, reply) => {
    const bodySchema = z.object({
      username: z.string().optional(),
      password: z.string().optional(),
    });

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { username, password } = parsed.data;
    const result = await login(username, password);

    if (!result.success) {
      return reply.status(401).send({ error: result.error });
    }

    return reply.send({
      token: result.token,
      cookies: result.cookies,
    });
  });
}
