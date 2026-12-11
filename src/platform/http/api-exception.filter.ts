import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  CustomerAlreadyExistsError,
  CustomerNotFoundError,
  InvalidCustomerDataError,
} from '../../core/customer/domain/customer.errors';
import { InvalidCredentialsError } from '../../core/identity/domain/identity.errors';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const mapped = this.mapException(exception);

    if (mapped.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        'Unhandled request error: ' + request.method + ' ' + request.url,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(mapped.statusCode).json({
      statusCode: mapped.statusCode,
      error: mapped.error,
      message: mapped.message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private mapException(exception: unknown): {
    statusCode: number;
    error: string;
    message: string | string[];
  } {
    if (exception instanceof CustomerNotFoundError) {
      return { statusCode: 404, error: 'Not Found', message: exception.message };
    }
    if (exception instanceof CustomerAlreadyExistsError) {
      return { statusCode: 409, error: 'Conflict', message: exception.message };
    }
    if (exception instanceof InvalidCustomerDataError) {
      return { statusCode: 400, error: 'Bad Request', message: exception.message };
    }
    if (exception instanceof InvalidCredentialsError) {
      return {
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid email or password.',
      };
    }
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string'
          ? body
          : (body as { message?: string | string[] }).message ?? exception.message;
      return {
        statusCode,
        error: HttpStatus[statusCode] ?? 'Http Error',
        message,
      };
    }
    return {
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred.',
    };
  }
}
