import { CallHandler, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom, of } from 'rxjs';
import { PublicMediaUrlInterceptor } from './public-media-url.interceptor';

describe('PublicMediaUrlInterceptor', () => {
  const baseUrl = 'https://api.dehaat.example';

  function createInterceptor() {
    const config = { get: jest.fn().mockReturnValue(baseUrl) } as unknown as ConfigService;
    return new PublicMediaUrlInterceptor(config);
  }

  it('adds the configured environment origin to nested relative and legacy absolute media URLs', async () => {
    const interceptor = createInterceptor();
    const payload = {
      imageUrl: '/upload/product/item.jpg',
      thumbnailUrl: 'http://localhost:6030/upload/product/thumb.jpg',
      gallery: ['/upload/product/one.jpg', 'http://127.0.0.1:6030/upload/product/two.jpg?size=large'],
      nested: { image: '/upload/category/fruit.png' },
    };
    const next = { handle: () => of(payload) } as unknown as unknown as CallHandler;

    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, next));

    expect(result).toEqual({
      imageUrl: baseUrl + '/upload/product/item.jpg',
      thumbnailUrl: baseUrl + '/upload/product/thumb.jpg',
      gallery: [baseUrl + '/upload/product/one.jpg', baseUrl + '/upload/product/two.jpg?size=large'],
      nested: { image: baseUrl + '/upload/category/fruit.png' },
    });
  });

  it('preserves external images and private customer media paths', async () => {
    const interceptor = createInterceptor();
    const payload = {
      external: 'https://cdn.example.com/images/item.jpg',
      customer: '/upload/customer/private.jpg',
      text: 'product image',
    };
    const next = { handle: () => of(payload) } as unknown as CallHandler;

    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, next));

    expect(result).toEqual(payload);
  });

  it('does not duplicate the origin when a response is serialized more than once', async () => {
    const interceptor = createInterceptor();
    const payload = { imageUrl: baseUrl + '/upload/product/item.jpg' };
    const next = { handle: () => of(payload) } as unknown as CallHandler;

    const result = await lastValueFrom(interceptor.intercept({} as ExecutionContext, next));

    expect(result).toEqual(payload);
  });
});
