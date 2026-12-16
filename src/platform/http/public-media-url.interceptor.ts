import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { map } from 'rxjs';
import { getPublicMediaPath } from '../media/media-reference';

@Injectable()
export class PublicMediaUrlInterceptor implements NestInterceptor {
  private readonly publicMediaBaseUrl: string;

  constructor(config: ConfigService) {
    this.publicMediaBaseUrl = (config.get<string>('PUBLIC_MEDIA_BASE_URL') ?? '').trim().replace(/\/+$/, '');
  }

  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map(value => this.serialize(value)));
  }

  private serialize(value: unknown, seen = new WeakMap<object, unknown>()): unknown {
    if (typeof value === 'string') {
      const path = getPublicMediaPath(value);
      return path && this.publicMediaBaseUrl ? this.publicMediaBaseUrl + path : value;
    }
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof Date || Buffer.isBuffer(value) || typeof (value as { toHexString?: unknown }).toHexString === 'function') {
      return value;
    }

    const document = value as { toObject?: (options?: Record<string, unknown>) => unknown };
    const source = typeof document.toObject === 'function'
      ? document.toObject({ getters: true, virtuals: false })
      : value;
    if (source === null || typeof source !== 'object') return source;

    const cached = seen.get(source);
    if (cached) return cached;

    if (Array.isArray(source)) {
      const result: unknown[] = [];
      seen.set(source, result);
      for (const item of source) result.push(this.serialize(item, seen));
      return result;
    }

    const prototype = Object.getPrototypeOf(source);
    if (prototype !== Object.prototype && prototype !== null) return source;

    const result: Record<string, unknown> = {};
    seen.set(source, result);
    for (const [key, item] of Object.entries(source as Record<string, unknown>)) {
      result[key] = this.serialize(item, seen);
    }
    return result;
  }
}
