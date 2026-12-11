import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

@Injectable()
export class HealthService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  getLiveness(): { status: string; service: string } {
    return { status: 'ok', service: 'dehaat-core' };
  }

  getReadiness(): { status: string; database: string } {
    if (this.connection.readyState !== 1) {
      throw new ServiceUnavailableException('Database connection is not ready.');
    }
    return { status: 'ok', database: 'connected' };
  }
}
