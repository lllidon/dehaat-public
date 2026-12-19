import { BadRequestException, Body, Controller, Get, Header, Param, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsMongoId, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import type { Request } from 'express';
import { MemberAccessGuard, MemberRequest } from '../../../identity/presentation/http/guards/member-access.guard';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { DispatchService } from '../../dispatch.service';
import { LogisticsTripStatus } from '../../domain/logistics.enums';
import { Point, validPoint } from '../../domain/dispatch-planner';

class AcceptDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(6) @IsMongoId({each:true}) requestIds!:string[];
  @IsOptional() @IsArray() @IsNumber({}, {each:true}) start?:Point;
}
class LoadDto {
  @IsNumber() @Min(0.01) @Max(100000) weightKg!:number;
  @IsNumber() @Min(0.001) @Max(10000) volumeM3!:number;
  @IsInt() @Min(0) @Max(100) pickupIndex!:number;
  @IsBoolean() requiresRefrigeration!:boolean;
}
class TransitionDto { @IsIn(['accepted','loading','in_transit','cancelled']) status!:LogisticsTripStatus; }
class CodeDto { @Matches(/^\d{6}$/) code!:string; }

@ApiTags('Member / Logistics') @ApiBearerAuth() @UseGuards(MemberAccessGuard) @Controller('member/logistics')
export class DispatchController {
  constructor(private readonly dispatch:DispatchService) {}
  @Get('board') @Header('Cache-Control','no-store')
  board(@Req() r:MemberRequest,@Query('lng') lng?:string,@Query('lat') lat?:string) {
    const point:Point|undefined=lng!==undefined||lat!==undefined?[Number(lng),Number(lat)]:undefined;
    if(point&&!validPoint(point)) throw new BadRequestException('موقعیت معتبر نیست.');
    return this.dispatch.board(r.member,point);
  }
  @Get('diagnostic') @Header('Cache-Control','no-store')
  diagnostic(@Req() r:MemberRequest,@Query('orderCode') code?:string) {return this.dispatch.diagnostic(r.member,code);}
  @Post('trips/accept') accept(@Req() r:MemberRequest,@Body() b:AcceptDto) {return this.dispatch.accept(r.member,b.requestIds,b.start);}
  @Post('trips/:id/status') status(@Req() r:MemberRequest,@Param('id') id:string,@Body() b:TransitionDto) {return this.dispatch.transition(r.member,id,b.status);}
  @Post('trips/:id/deliveries/:orderId') confirm(@Req() r:MemberRequest,@Param('id') id:string,@Param('orderId') orderId:string,@Body() b:CodeDto) {
    return this.dispatch.confirm(r.member,id,orderId,b.code);
  }
  @Get('seller-orders/:code') @Header('Cache-Control','no-store')
  seller(@Req() r:MemberRequest,@Param('code') code:string,@Query('organizationId') org:string) {return this.dispatch.seller(r.member,org,code);}
  @Post('seller-orders/:code/pickup/confirm')
  pickup(@Req() r:MemberRequest,@Param('code') code:string,@Query('organizationId') org:string,@Body() b:CodeDto) {
    return this.dispatch.confirmPickup(r.member,org,code,b.code);
  }
  @Post('seller-orders/:code/load')
  load(@Req() r:MemberRequest,@Param('code') code:string,@Query('organizationId') org:string,@Body() b:LoadDto) {return this.dispatch.seller(r.member,org,code,b);}
}
@ApiTags('Customer / Logistics') @Controller('customer/orders')
export class CustomerDeliveryCodeController {
  constructor(private readonly dispatch:DispatchService,private readonly identity:MemberIdentityService) {}
  @Get(':code/delivery-code') @Header('Cache-Control','no-store')
  async code(@Req() r:Request,@Param('code') code:string) {
    const cookie=r.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith('dehaat_customer_session='));
    if(!cookie) throw new UnauthorizedException('وارد حساب مشتری شوید.');
    let token:string;
    try{token=decodeURIComponent(cookie.slice('dehaat_customer_session='.length));}catch{throw new UnauthorizedException('نشست معتبر نیست.');}
    const member=await this.identity.getBrowserSession(token);
    if(!member.customerId) throw new UnauthorizedException('حساب مشتری فعال نیست.');
    return this.dispatch.customerCode(member.customerId,code);
  }
}
