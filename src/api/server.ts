import { createCorpFileApp } from './app.ts';
import { resolveServerConfig } from './config.ts';

function main(): void {
  const { host, port, allowedOrigins } = resolveServerConfig(process.env);
  const { server } = createCorpFileApp({ allowedOrigins });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down CorpFile API server cleanly...`);
    server.close((err) => {
      if (err) {
        console.error('Error while closing HTTP server:', err);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  server.listen(port, host, () => {
    console.log(`CorpFile Company Intelligence API listening at http://${host}:${port}`);
    console.log(`API docs: http://${host}:${port}/api/docs`);
    console.log(`OpenAPI JSON: http://${host}:${port}/api/docs/openapi.json`);
  });
}

try {
  main();
} catch (error) {
  console.error(
    `CorpFile API failed to start: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}
