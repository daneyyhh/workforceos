import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, map } from 'rxjs';

export const SKIP_WRAPPER_KEY = 'skipResponseWrapper';
export const SkipResponseWrapper = () => SetMetadata(SKIP_WRAPPER_KEY, true);

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_WRAPPER_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skip) {
      return next.handle();
    }

    return next.handle().pipe(
      map((res) => {
        if (res instanceof StreamableFile) {
          return res;
        }
        if (res && typeof res === 'object' && 'data' in res && 'meta' in res) {
          const typed = res as { data: unknown; meta: unknown; message?: string };
          return {
            success: true,
            data: typed.data,
            meta: typed.meta,
            ...(typed.message ? { message: typed.message } : {}),
            timestamp: new Date().toISOString(),
          };
        }
        return {
          success: true,
          data: res,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
