import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import usersRoutes from "./routes/users";

const app = Fastify({
  logger: true,
  ignoreTrailingSlash: true,
});
app.register(cors, { origin: true });

// 🧩 Swagger config
app.register(swagger, {
  openapi: {
    info: {
      title: "Referral API",
      description: "API documentation for the referral system",
      version: "1.0.0",
    },
  },
});

app.register(swaggerUi, {
  routePrefix: "/docs", // 🔗 Swagger UI disponível em http://localhost:3000/docs
});

// Rotas principais
app.register(usersRoutes, { prefix: "/" });

const start = async () => {
  try {
    await app.listen({ port: 3000, host: "0.0.0.0" });
    app.log.info("🚀 Server running at http://localhost:3000");
    app.log.info("📘 Swagger UI at http://localhost:3000/docs");
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
