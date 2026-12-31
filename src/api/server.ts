import { createCorpFileApp } from './app.ts';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '127.0.0.1';
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : undefined;

const { server } = createCorpFileApp({ allowedOrigins: ALLOWED_ORIGINS });

server.listen(PORT, HOST, () => {
  console.log(`CorpFile Company Intelligence API listening at http://${HOST}:${PORT}`);
  console.log(`API docs: http://${HOST}:${PORT}/api/docs`);
  console.log(`OpenAPI JSON: http://${HOST}:${PORT}/api/docs/openapi.json`);
});
