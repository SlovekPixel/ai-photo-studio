import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { finalize, type Observable } from 'rxjs';
import { StorageActivityService } from '~/core/storage/application/services/storage-activity.service';

@Injectable()
export class StorageMutationInterceptor implements NestInterceptor {
  constructor(private readonly activity: StorageActivityService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { method } = context.switchToHttp().getRequest<Request>();
    if (method === 'GET' || method === 'HEAD') return next.handle();

    const release = this.activity.beginMutation();
    return next.handle().pipe(finalize(release));
  }
}
