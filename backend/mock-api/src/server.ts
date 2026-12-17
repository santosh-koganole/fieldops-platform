import { createApp } from './app';
import { config } from './config';

const server = createApp().listen(config.port, config.host, () => {
  console.log(`FieldOps mock API -> http://localhost:${config.port}/api/v1/health`);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. Stop the other process or set PORT in .env`);
  } else {
    console.error(error);
  }
  process.exit(1);
});