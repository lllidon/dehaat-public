import { CallHandler, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom, of } from 'rxjs';
import { CoreMediaUrlInterceptor } from './core-media-url.interceptor';

describe('CoreMediaUrlInterceptor', () => {
  const baseUrl = 'https://api.dehaat.example';

  it('resolves relative and legacy Core media paths in nested API responses', async () => {
    const config = { get: jest.fn().mockReturnValue(baseUrl) } as unknown as ConfigService;
    const interceptor = new CoreMediaUrlInterceptor(config);
    const payload = {
      imageUrl: '/upload/product/item.jpg',
      thumbnailUrl: 'http://localhost:6030/upload/product/thumb.jpg',
      gallery: ['/upload/product/one.jpg', 'http://localhost:6030/upload/product/two.jpg?size=large'],
      category: { imageUrl: '/upload/category/fruit.png' },
    };
    const next = { handle: () => of(payload) } as unknown as CallHandler;

    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, next));

    expect(result).toEqual({
      imageUrl: baseUrl + '/upload/product/item.jpg',
      thumbnailUrl: baseUrl + '/upload/product/thumb.jpg',
      gallery: [baseUrl + '/upload/product/one.jpg', baseUrl + '/upload/product/two.jpg?size=large'],
      category: { imageUrl: baseUrl + '/upload/category/fruit.png' },
    });
  });

  it('does not rewrite external images or private customer media', async () => {
    const config = { get: jest.fn().mockReturnValue(baseUrl) } as unknown as ConfigService;
    const interceptor = new CoreMediaUrlInterceptor(config);
    const payload = {
      external: 'https://cdn.example.com/image.jpg',
      private: '/upload/customer/private.jpg',
    };
    const next = { handle: () => of(payload) } as unknown as CallHandler;

    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, next));

    expect(result).toEqual(payload);
  });
});
