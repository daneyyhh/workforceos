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
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    res.once('finish', finish);
    res.once('close', finish);
    res.once('error', fail);

    try {
      expressHandler(req, res);
      if (res.writableEnded) {
        finish();
      }
    } catch (err) {
      fail(err);
    }
  });
}
