import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, Param, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as Excel from 'exceljs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TenantRequest } from '../../common/tenant-request';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CustomersService } from '../customers/customers.service';
import { CustomerDto } from '../customers/customers.dto';
import { CatalogService } from '../catalog/catalog.service';
import { BrandDto, CategoryDto, ProductDto } from '../catalog/catalog.dto';
import { UnitsService } from '../units/units.service';
import { UnitDto } from '../units/units.dto';
import { CoreIntegrationService } from '../core-integration/core-integration.service';

const specs = {
  customers:{collection:'customers',read:'customers.read',write:'customers.write',fields:['id','type','firstName','lastName','companyName','phone','mobile','email','nationalId','economicCode','registrationNo','province','city','address','postalCode','creditLimitMinor','notes'],dto:CustomerDto},
  categories:{collection:'business_categories',read:'catalog.read',write:'catalog.write',fields:['id','name','slug','parentId','description'],dto:CategoryDto},
  brands:{collection:'business_brands',read:'catalog.read',write:'catalog.write',fields:['id','name','slug','description'],dto:BrandDto},
  products:{collection:'business_products',read:'catalog.read',write:'catalog.write',fields:['id','name','categoryId','brandId','baseUnitCode','secondaryUnitCode','secondaryToBaseNumerator','secondaryToBaseDenominator','barcode','description','purchasePriceMinor','prices','attributes'],dto:ProductDto},
  units:{collection:'units',read:'catalog.read',write:'catalog.write',fields:['code','name','dimension','symbol'],dto:UnitDto},
  invoices:{collection:'invoices',read:'invoices.read',write:'',fields:['number','status','customerId','warehouseId','currencyCode','totalMinor','paidMinor','dueMinor','createdAt','items'],dto:null},
} as const;
type Resource=keyof typeof specs;
const numeric=new Set(['creditLimitMinor','secondaryToBaseNumerator','secondaryToBaseDenominator','purchasePriceMinor']);
const jsonFields=new Set(['prices','attributes','items']);
const labels:Record<string,string>={id:'شناسه (تغییر ندهید)',type:'نوع',firstName:'نام',lastName:'نام خانوادگی',companyName:'نام شرکت',phone:'تلفن',mobile:'موبایل',email:'ایمیل',nationalId:'شناسه ملی',economicCode:'کد اقتصادی',registrationNo:'شماره ثبت',province:'استان',city:'شهر',address:'نشانی',postalCode:'کد پستی',creditLimitMinor:'سقف اعتبار ریال',notes:'یادداشت',name:'نام',slug:'نامک',parentId:'شناسه والد',description:'توضیحات',categoryId:'شناسه دسته',brandId:'شناسه برند',baseUnitCode:'واحد پایه',secondaryUnitCode:'واحد دوم',secondaryToBaseNumerator:'صورت تبدیل',secondaryToBaseDenominator:'مخرج تبدیل',barcode:'بارکد',code:'کد',symbol:'نماد',number:'شماره',status:'وضعیت',warehouseId:'شناسه انبار',currencyCode:'ارز',totalMinor:'مبلغ کل',paidMinor:'پرداخت',dueMinor:'مانده',createdAt:'تاریخ'};

@Injectable()
export class DataExchangeService {
  constructor(private customers:CustomersService,private catalog:CatalogService,private units:UnitsService,private core:CoreIntegrationService){}
  private spec(r:TenantRequest,key:string,write=false){
    if(!Object.prototype.hasOwnProperty.call(specs,key)) throw new BadRequestException('بخش معتبر نیست.');
    const s=specs[key as Resource], permission=write?s.write:s.read;
    if(!permission) throw new ForbiddenException('ورود اطلاعات این بخش مجاز نیست.');
    const p=r.actor.permissions;
    if(!p.includes('*')&&!p.includes(permission))throw new ForbiddenException('مجوز کافی ندارید.');
    if(key==='products'&&!p.includes('*')&&!p.includes(write?'pricing.manage':'pricing.read'))
      throw new ForbiddenException('مجوز قیمت‌گذاری برای تبادل محصولات لازم است.');
    return s;
  }
  private db(r:TenantRequest){const db=r.tenantConnection.db;if(!db)throw Error('Tenant database unavailable');return db;}
  async export(r:TenantRequest,key:string,template:boolean){
    const s=this.spec(r,key), book=new Excel.Workbook(), sheet=book.addWorksheet('داده‌ها',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
    sheet.addRow([...s.fields]);
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF287354'}};
    sheet.columns.forEach(c=>{c.width=24;c.numFmt='@';});
    if(!template){
      const filter=key==='invoices'?{}:{archivedAt:null};
      const rows=await this.db(r).collection<any>(s.collection).find(filter).limit(5001).toArray();
      if(rows.length>5000)throw new BadRequestException('تعداد رکوردها بیش از ۵۰۰۰ است.');
      for(const row of rows)sheet.addRow(s.fields.map(f=>f==='id'?String(row._id):jsonFields.has(f)?JSON.stringify((row[f]??[]).map((v:any)=>{const {_id,...rest}=v;return rest;})):row[f] instanceof Date?row[f].toISOString():row[f]==null?'':String(row[f])));
    }
    const guide=book.addWorksheet('راهنما',{views:[{rightToLeft:true}]});
    guide.columns=[{width:28},{width:65}];
    guide.addRow(['ستون','راهنما']);
    for(const f of s.fields)guide.addRow([f,labels[f]||f]);
    guide.addRow(['ورود','نام ستون‌ها را تغییر ندهید. شناسه رکورد موجود را حفظ کنید. برای رکورد جدید شناسه را خالی بگذارید.']);
    guide.addRow(['محدودیت','داده‌های مالی و قیمت‌های پیچیده محصول از این فایل تغییر نمی‌کنند.']);
    const buffer=await book.xlsx.writeBuffer();
    return {name:key+(template?'-template':'-export')+'.xlsx',content:Buffer.from(buffer).toString('base64')};
  }
  private async parse(r:TenantRequest,key:string,buffer:Buffer){
    const s=this.spec(r,key,true);
    if(!buffer||buffer.length>5*1024*1024)throw new BadRequestException('فایل اکسل حداکثر ۵ مگابایت است.');
    // Bound expanded ZIP size before ExcelJS parses the workbook.
    const zip=await import('jszip');
    let archive:Awaited<ReturnType<typeof zip.loadAsync>>;
    try {archive=await zip.loadAsync(buffer);}catch{throw new BadRequestException('فایل xlsx معتبر نیست.');}
    let expanded=0;
    for(const entry of Object.values(archive.files)){
      expanded+=Number((entry as any)._data?.uncompressedSize||0);
      if(expanded>40*1024*1024)throw new BadRequestException('حجم بازشده فایل بیش از حد مجاز است.');
    }
    const book=new Excel.Workbook();
    try {await book.xlsx.load(buffer as any);}catch{throw new BadRequestException('خواندن اکسل ناموفق بود.');}
    const sheet=book.getWorksheet('داده‌ها');
    if(!sheet||sheet.rowCount>5001)throw new BadRequestException('برگه داده‌ها یافت نشد یا بیش از ۵۰۰۰ ردیف دارد.');
    const header=sheet.getRow(1);
    if(s.fields.some((f,i)=>header.getCell(i+1).text!==f)||header.cellCount!==s.fields.length)
      throw new BadRequestException('ستون‌ها باید مطابق الگو باشند.');
    const rows:{row:number;id:string;data:any}[]=[],errors:{row:number;message:string}[]=[],seen=new Set<string>();
    for(let n=2;n<=sheet.rowCount;n++){
      const row=sheet.getRow(n),data:any={};let invalid=false;
      s.fields.forEach((f,i)=>{
        const cell=row.getCell(i+1);
        if(cell.value!==null&&typeof cell.value==='object'){invalid=true;return;}
        const value=cell.text.trim();
        if(value!==''){
          if(jsonFields.has(f)){try{data[f]=JSON.parse(value);}catch{invalid=true;}}
          else data[f]=numeric.has(f)?Number(value):value;
        }
      });
      if(invalid){errors.push({row:n,message:'فرمول و سلول پیچیده مجاز نیست.'});continue;}
      if(!Object.keys(data).length)continue;
      const id=String(data.id||data.code||'');delete data.id;
      if(id&&seen.has(id)){errors.push({row:n,message:'شناسه تکراری است.'});continue;}
      if(id)seen.add(id);
      if(key!=='units'&&id&&!/^[a-f0-9]{24}$/i.test(id)){errors.push({row:n,message:'شناسه معتبر نیست.'});continue;}
      if(key!=='units'&&id){
        const existing=await this.db(r).collection<any>(s.collection).findOne({_id:new (await import('mongoose')).Types.ObjectId(id),archivedAt:null});
        if(!existing){errors.push({row:n,message:'شناسه در این کسب‌وکار پیدا نشد.'});continue;}
        if(existing.source==='core'&&(key==='categories'||key==='brands')){
          const unchanged=Object.entries(data).every(([f,v])=>String(existing[f]??'')===String(v??''));
          if(!unchanged)errors.push({row:n,message:'اطلاعات مرکزی از این مسیر تغییر نمی‌کند.'});
          else rows.push({row:n,id,data:{},readonly:true} as any);
          continue;
        }
      }
      if(!s.dto)throw new ForbiddenException();
      const issues=await validate(plainToInstance(s.dto as any,data),{whitelist:true,forbidNonWhitelisted:true});
      if(issues.length){errors.push({row:n,message:issues.flatMap(x=>Object.values(x.constraints||{})).join('، ')||'اطلاعات معتبر نیست.'});continue;}
      rows.push({row:n,id,data});
    }
    return {rows,errors};
  }
  private async missing(r:TenantRequest,key:string,rows:{id:string}[]){
    const s=this.spec(r,key,true), ids=new Set(rows.map(x=>x.id).filter(Boolean));
    const docs=await this.db(r).collection<any>(s.collection).find(key==='units'?{isActive:true,isSystem:false}:{archivedAt:null,source:{$ne:'core'}}).sort({level:-1}).toArray();
    return docs.filter(d=>!ids.has(key==='units'?String(d.code):String(d._id)));
  }
  async preview(r:TenantRequest,key:string,buffer:Buffer){
    const p=await this.parse(r,key,buffer);
    return {count:p.rows.length,errors:p.errors,missing:p.errors.length?0:(await this.missing(r,key,p.rows)).length};
  }
  async apply(r:TenantRequest,key:string,buffer:Buffer,replace:boolean){
    const {rows,errors}=await this.parse(r,key,buffer);
    if(errors.length||!rows.length)throw new BadRequestException('فایل خطا دارد یا خالی است؛ پیش‌نمایش را بررسی کنید.');
    const completed:number[]=[],failed:{row:number;message:string}[]=[];
    const missing=replace?await this.missing(r,key,rows):[];
    for(const x of rows){
      try{
        if((x as any).readonly){completed.push(x.row);continue;}
        if(key==='customers') x.id?await this.customers.update(r,x.id,x.data):await this.customers.create(r,x.data);
        else if(key==='categories') x.id?await this.catalog.updateCategory(r,x.id,x.data):await this.catalog.createCategory(r,x.data);
        else if(key==='brands') x.id?await this.catalog.updateBrand(r,x.id,x.data):await this.catalog.createBrand(r,x.data);
        else if(key==='products'){
          if(!x.id&&r.actor.authMethod==='sso'){
            if(!r.actor.coreMemberId||!r.actor.coreOrganizationId)throw new ForbiddenException('هویت مرکزی مشخص نیست.');
            await this.core.assertCapability(r.actor.coreMemberId,r.actor.coreOrganizationId,'catalog.product.create');
          }
          x.id?await this.catalog.updateProduct(r,x.id,x.data):await this.catalog.createProduct(r,x.data);
        }else if(key==='units'){
          const exists=await this.db(r).collection('units').findOne({code:x.id});
          exists?await this.units.update(r,x.id,x.data):await this.units.create(r,x.data);
        }
        completed.push(x.row);
      }catch(e:any){failed.push({row:x.row,message:String(e?.message||'ثبت ناموفق بود.')});}
    }
    let archived=0;
    if(!failed.length)for(const d of missing){
      try{
        if(key==='customers')await this.customers.archive(r,String(d._id));
        else if(key==='categories')await this.catalog.archiveCategory(r,String(d._id));
        else if(key==='brands')await this.catalog.archiveBrand(r,String(d._id));
        else if(key==='products')await this.catalog.archiveProduct(r,String(d._id));
        else if(key==='units')await this.units.deactivate(r,String(d.code));
        archived++;
      }catch(e:any){failed.push({row:0,message:'بایگانی '+String(d.name||d.displayName||d.code)+': '+String(e.message)});}
    }
    return {completed,failed,archived};
  }
}

@ApiTags('data-exchange')
@ApiBearerAuth()
@Controller('data-exchange')
@UseGuards(TenantAccessGuard)
export class DataExchangeController {
  constructor(private readonly service:DataExchangeService){}
  @Get(':resource/export')
  export(@Req() r:TenantRequest,@Param('resource') key:string,@Query('template') template?:string){return this.service.export(r,key,template==='true');}
  @Post(':resource/preview')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}}))
  preview(@Req() r:TenantRequest,@Param('resource') key:string,@UploadedFile() file:any){return this.service.preview(r,key,file?.buffer);}
  @Post(':resource/apply')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}}))
  apply(@Req() r:TenantRequest,@Param('resource') key:string,@UploadedFile() file:any,@Body('replace') replace?:string){return this.service.apply(r,key,file?.buffer,replace==='true');}
}
