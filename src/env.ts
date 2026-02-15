import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  CRM_USERNAME: z.string(),
  CRM_PASSWORD: z.string(),
  CRM_LOGIN_URL: z.string().url().default("https://controle.vip/login"),
  PORT: z.coerce.number().default(3000),
  CHROME_PATH: z.string().optional(),
});

export const env = envSchema.parse(process.env);
