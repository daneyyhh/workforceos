import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'http';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

type ExpressHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandlerPromise: Promise<ExpressHandler> | null = null;

async function getExpressHandler(): Promise<ExpressHandler> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = (async () => {
      const app = await NestFactory.create(AppModule, {
        bufferLogs: true,
      });
      configureApp(app);
      await app.init();
      return app.getHttpAdapter().getInstance() as ExpressHandler;
    })().catch((err) => {
      cachedHandlerPromise = null;
      throw err;
    });
  }
  return cachedHandlerPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const expressHandler = await getExpressHandler();
  expressHandler(req, res);
}
