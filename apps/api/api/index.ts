import type { IncomingMessage, ServerResponse } from 'http';
import vercelModule from '../dist/src/vercel';

type HandlerFn = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;

const resolvedHandler: HandlerFn =
  typeof vercelModule === 'function'
    ? vercelModule
    : (vercelModule as unknown as { default: HandlerFn }).default;

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> | void {
  return resolvedHandler(req, res);
}
