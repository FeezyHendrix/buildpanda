import type { FastifyPluginAsync } from "fastify";
import multipart from "@fastify/multipart";
import { config } from "../../config/index.ts";
import { fileAccessRepository } from "./access-repository.ts";
import { requireFileRead, requireFileStaging } from "./access.ts";
import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { filesRepository } from "./repository.ts";
import { filesService } from "./service.ts";

const fileIdParams = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: { id: { type: "string", minLength: 1 } },
} as const;

const fileRoutes: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, {
    limits: {
      fileSize: config.uploads.maxFileBytes,
      files: 5,
    },
  });

  const service = filesService(filesRepository(fastify.db));
  const access = fileAccessRepository(fastify.db);

  fastify.post("/files", async (request, reply) => {
    const user = request.requireAuth();
    const part = await request.file();
    if (!part) throw new BadRequestError("Missing file upload");

    const projectField = part.fields.projectId;
    const projectId =
      projectField && !Array.isArray(projectField) && projectField.type === "field"
        ? String(projectField.value) || null
        : null;
    if (projectId) await requireFileStaging(request, projectId);

    const uploaded = await service.upload(user.id, {
      fileName: part.filename,
      mimeType: part.mimetype,
      projectId,
      data: part.file,
    });
    return reply.status(201).send(uploaded);
  });

  fastify.get<{ Params: { id: string } }>(
    "/files/:id/url",
    { schema: { params: fileIdParams } },
    async (request) => {
      request.requireAuth();
      const row = await service.findRow(request.params.id);
      if (!row) throw new NotFoundError("File");
      await requireFileRead(request, row, access);
      const url = await service.presignViewUrl(row);
      return { url };
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/files/:id",
    { schema: { params: fileIdParams } },
    async (request) => {
      request.requireAuth();
      const row = await service.findRow(request.params.id);
      if (!row) throw new NotFoundError("File");
      await requireFileRead(request, row, access);
      return { id: row.id, fileName: row.file_name, mimeType: row.mime_type, sizeBytes: Number(row.size_bytes) };
    },
  );

  // Redirects to a short-lived presigned URL so object storage serves Range requests; a <video> cannot seek a piped 200.
  fastify.get<{ Params: { id: string } }>(
    "/files/:id/view",
    { schema: { params: fileIdParams } },
    async (request, reply) => {
      request.requireAuth();
      const row = await service.findRow(request.params.id);
      if (!row) throw new NotFoundError("File");
      await requireFileRead(request, row, access);
      return reply.redirect(await service.presignViewUrl(row, "inline"), 302);
    },
  );

  fastify.get<{ Params: { id: string } }>(
    "/files/:id/download",
    { schema: { params: fileIdParams } },
    async (request, reply) => {
      request.requireAuth();
      const row = await service.findRow(request.params.id);
      if (!row) throw new NotFoundError("File");
      await requireFileRead(request, row, access);
      const handle = await service.open(row);
      reply.header("Content-Type", handle.mimeType);
      reply.header("Content-Length", handle.sizeBytes);
      reply.header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(handle.fileName)}"`,
      );
      return reply.send(handle.stream);
    },
  );
};

export default fileRoutes;
