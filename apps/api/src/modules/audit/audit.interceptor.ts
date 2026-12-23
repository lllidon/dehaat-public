import { CallHandler, ExecutionContext, Injectable, NestInterceptor, ServiceUnavailableException } from '@nestjs/common';
import { Observable, defer, from, throwError } from 'rxjs';
import { catchError, mergeMap, switchMap } from 'rxjs/operators';
import { Types } from 'mongoose';
import { TenantRequest } from '../../common/tenant-request';

// Persist intent before a mutation. A pending event after a crash requires reconciliation.
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(context:ExecutionContext,next:CallHandler):Observable<unknown>{
    if(context.getType()!=='http')return next.handle();
    const r=context.switchToHttp().getRequest<TenantRequest & {method:string;route?:{path:string}}>();
    if(!['POST','PUT','PATCH','DELETE'].includes(r.method)||!r.tenantConnection||!r.actor)return next.handle();
    const db=r.tenantConnection.db;
    if(!db)throw new ServiceUnavailableException('ثبت سابقه تغییر در دسترس نیست.');
    const events=db.collection<any>('audit_events'),id=new Types.ObjectId();
    const route=String(r.route?.path||context.getClass().name).slice(0,250);
    const fields=Object.keys((r.body&&typeof r.body==='object'?r.body:{}) as object)
      .filter(k=>/^[a-zA-Z][a-zA-Z0-9_]{0,60}$/.test(k)&&!/password|token|secret|authorization|key/i.test(k)).slice(0,100);
    const ids=Object.values(r.params||{}).filter(v=>/^[a-f0-9]{24}$/i.test(String(v))).map(String);
    const finish=(status:string,result?:unknown)=>{
      const record=result&&typeof result==='object'?result as Record<string,unknown>:{};
      const resultId=String(record._id??record.id??'');
      const resourceIds=[...new Set([...ids,...(/^[a-f0-9]{24}$/i.test(resultId)?[resultId]:[])])];
      return events.updateOne({_id:id,status:'pending'},{$set:{status,resourceIds,finishedAt:new Date()}});
    };
    return defer(()=>from(events.insertOne({_id:id,actorId:r.actor.id,method:r.method,route,resourceIds:ids,
      fields,status:'pending',createdAt:new Date()}))).pipe(
      catchError(()=>throwError(()=>new ServiceUnavailableException('ثبت سابقه تغییر ممکن نشد.'))),
      switchMap(()=>next.handle().pipe(
        catchError(error=>from(finish('failed')).pipe(mergeMap(()=>throwError(()=>error)))),
        mergeMap(value=>from(finish('succeeded',value)).pipe(mergeMap(()=>[value])))
      ))
    );
  }
}
