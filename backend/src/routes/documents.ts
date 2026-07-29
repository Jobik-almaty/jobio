import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Хранилище документов — метаданные. Реальная загрузка файлов в S3/R2 — отдельный шаг
// (нужны креденшелы хранилища); сейчас fileUrl принимается как ссылка.
// Потолок на содержимое: z.url() пропускает data:-URI любой длины, а файл приезжает
// именно так. 11 млн символов base64 ≈ 8 МБ файла — с запасом под bodyLimit в 15 МБ.
const MAX_FILE_URL_CHARS = 11_000_000;

const docSchema = z.object({
  category: z.enum(['PASSPORT', 'DIPLOMA', 'EMPLOYMENT_RECORD', 'REFERENCE_LETTER', 'CERTIFICATE', 'OTHER']),
  fileName: z.string().min(1).max(200),
  fileUrl: z.string().url().max(MAX_FILE_URL_CHARS, 'Файл слишком большой — до 8 МБ'),
  mimeType: z.string().default('application/octet-stream'),
  sizeBytes: z.number().int().min(0).default(0),
  expiresAt: z.string().datetime().nullable().optional(),
});

export async function documentsRoutes(app: FastifyInstance): Promise<void> {
  // Список — только метаданные. С fileUrl ответ тянул бы за собой все файлы
  // пользователя целиком (мегабайты base64) на каждое открытие экрана.
  app.get('/documents', { preHandler: [app.authenticate] }, async (req) => {
    const documents = await app.prisma.document.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        category: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return { documents };
  });

  // Содержимое одного документа — когда пользователь действительно его открывает.
  app.get('/documents/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const document = await app.prisma.document.findFirst({ where: { id, userId: req.user.sub } });
    if (!document) return reply.code(404).send({ error: 'NotFound' });
    return { document };
  });

  app.post('/documents', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = docSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const { expiresAt, ...rest } = parsed.data;
    const document = await app.prisma.document.create({
      data: { userId: req.user.sub, ...rest, expiresAt: expiresAt ? new Date(expiresAt) : null },
    });
    return reply.code(201).send({ document });
  });

  app.delete('/documents/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.document.deleteMany({ where: { id, userId: req.user.sub } });
    return reply.code(204).send();
  });
}
