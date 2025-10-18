import { FastifyPluginAsync } from "fastify";
import db from "../db";
import crypto from "crypto";
import { z } from "zod";
import bcrypt from "bcrypt";
import type { User } from "../types"; // Crie este arquivo se ainda não o fez
import { zodToJsonSchema } from "zod-to-json-schema";

const usersRoutes: FastifyPluginAsync = async (fastify, opts) => {
  // --- Zod Schemas ---
  // Centralizamos todos os schemas para fácil manutenção.

  const createUserSchema = z.object({
    name: z.string().min(4, "Nome precisa de no mínimo 4 caracteres."),
    email: z.string().email("Formato de email inválido."),
    password: z.string().min(4, "Senha precisa de no mínimo 4 caracteres."),
    referral_code_used: z.string().optional().nullable(),
  });

  const loginUserSchema = z.object({
    email: z.string().email(),
    password: z.string(),
  });

  const paramsSchema = z.object({
    id: z.coerce.number().int().positive("ID deve ser um número positivo."),
  });

  // Schema para a resposta (garante que a senha nunca seja enviada)
  const userResponseSchema = z.object({
    id: z.number(),
    name: z.string(),
    email: z.string().email(),
    referral_code: z.string(),
    points: z.number(),
    referred_by: z.string().nullable(),
  });

  // --- Rotas ---

  // Rota de Criação de Usuário
  fastify.post(
    "/users",
    {
      schema: {
        summary: "Cria um novo usuário",
        description: "Registra um novo usuário no sistema.",
        tags: ["Users"],
        body: zodToJsonSchema(createUserSchema),
        response: {
          201: zodToJsonSchema(userResponseSchema),
          409: {
            description: "Email já cadastrado",
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (request, reply) => {
      const { name, email, password, referral_code_used } =
        request.body as z.infer<typeof createUserSchema>;

      const existing = db
        .prepare("SELECT email FROM users WHERE email = ?")
        .get(email);
      if (existing) {
        return reply
          .status(409)
          .send({ error: "Este email já está cadastrado." });
      }

      const saltRounds = 10;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      const createUserAndAwardPoint = db.transaction((userPayload) => {
        let code = generateCode();
        while (
          db.prepare("SELECT 1 FROM users WHERE referral_code = ?").get(code)
        ) {
          code = generateCode();
        }

        const stmt = db.prepare(
          `INSERT INTO users (name, email, password, referral_code, referred_by) VALUES (?, ?, ?, ?, ?)`
        );
        const info = stmt.run(
          userPayload.name,
          userPayload.email,
          hashedPassword,
          code,
          userPayload.referral_code_used ?? null
        );

        const newUser = db
          .prepare(
            "SELECT id, name, email, referral_code, points, referred_by FROM users WHERE id = ?"
          )
          .get(info.lastInsertRowid) as User;

        if (userPayload.referral_code_used) {
          const referrer = db
            .prepare("SELECT id FROM users WHERE referral_code = ?")
            .get(userPayload.referral_code_used) as User | undefined;
          if (referrer) {
            db.prepare("UPDATE users SET points = points + 1 WHERE id = ?").run(
              referrer.id
            );
          }
        }

        return newUser;
      });

      try {
        const user = createUserAndAwardPoint({
          name,
          email,
          password,
          referral_code_used,
        });
        const { password: _, ...userWithoutPassword } = user;
        return reply.status(201).send(userWithoutPassword);
      } catch (err) {
        fastify.log.error(err);
        return reply.status(409).send({ error: "Erro ao criar usuário." });
      }
    }
  );

  // Rota de Login, agora com schema
  fastify.post(
    "/login",
    {
      schema: {
        summary: "Autentica um usuário",
        description:
          "Realiza o login do usuário e retorna seus dados (sem senha).",
        tags: ["Users"],
        body: zodToJsonSchema(loginUserSchema),
        response: {
          200: zodToJsonSchema(userResponseSchema),
          401: {
            description: "Credenciais inválidas",
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (request, reply) => {
      const { email, password } = request.body as z.infer<
        typeof loginUserSchema
      >;

      const user = db
        .prepare("SELECT * FROM users WHERE email = ?")
        .get(email) as User | undefined;

      if (!user) {
        return reply.status(401).send({ error: "Credenciais inválidas." });
      }

      const passwordMatch = await bcrypt.compare(password, user.password);

      if (!passwordMatch) {
        return reply.status(401).send({ error: "Credenciais inválidas." });
      }

      const { password: _, ...userWithoutPassword } = user;
      return reply.send(userWithoutPassword);
    }
  );

  // Rota para Listar todos os Usuários
  fastify.get(
    "/users",
    {
      schema: {
        summary: "Lista todos os usuários",
        tags: ["Users"],
        response: {
          200: {
            type: "array",
            items: zodToJsonSchema(userResponseSchema),
          },
        },
      },
    },
    async (request, reply) => {
      const users = db
        .prepare(
          "SELECT id, name, email, referral_code, points, referred_by FROM users"
        )
        .all() as User[];
      return users;
    }
  );

  // Rota para Buscar um Usuário por ID, agora com schema
  fastify.get(
    "/users/:id",
    {
      schema: {
        summary: "Busca um usuário por ID",
        tags: ["Users"],
        params: zodToJsonSchema(paramsSchema),
        response: {
          200: zodToJsonSchema(userResponseSchema),
          404: {
            description: "Usuário não encontrado",
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;

      const user = db
        .prepare(
          "SELECT id, name, email, referral_code, points, referred_by FROM users WHERE id = ?"
        )
        .get(id) as User | undefined;
      if (!user) {
        return reply.status(404).send({ error: "Usuário não encontrado." });
      }
      return user;
    }
  );

  // Rota para Deletar todos os Usuários
  fastify.delete(
    "/users",
    {
      schema: {
        summary: "Deleta TODOS os usuários",
        description:
          "Atenção: Esta rota apaga todos os registros de usuários do banco de dados.",
        tags: ["Users"],
        response: {
          204: { description: "Usuários deletados com sucesso", type: "null" },
        },
      },
    },
    async (request, reply) => {
      db.prepare("DELETE FROM users").run();
      return reply.status(204).send();
    }
  );
};

function generateCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

export default usersRoutes;
