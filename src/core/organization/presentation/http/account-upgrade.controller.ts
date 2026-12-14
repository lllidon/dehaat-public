import {
  Body, Controller, Get, Header, Param, Post, Req, Res, UnauthorizedException,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { AccountUpgradeService } from '../../application/account-upgrade.service';
import { CreateAccountUpgradeDto, UploadAccountUpgradeDocumentDto } from './dto/account-upgrade.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined;
}

@ApiTags('Customer / Account Upgrade')
@Controller('customer/account-upgrade')
export class CustomerAccountUpgradeController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly upgrades: AccountUpgradeService,
  ) {}

  private async customerContext(request: Request) {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    if (!member.customerId) throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست.');
    return { member, customerId: member.customerId };
  }

  @Get('categories')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List active product categories for producer and business qualification forms.' })
  async categories(@Req() request: Request) {
    await this.customerContext(request);
    return this.upgrades.getAvailableProductCategories();
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get role-specific account qualification requests and approved access.' })
  async get(@Req() request: Request) {
    const { member, customerId } = await this.customerContext(request);
    return this.upgrades.getForCustomer(member.id, customerId);
  }

  @Post('documents')
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Upload a private evidence document for a customer service qualification request.' })
  async uploadDocument(
    @Req() request: Request,
    @Body() input: UploadAccountUpgradeDocumentDto,
    @UploadedFile() file: any,
  ) {
    const { member } = await this.customerContext(request);
    return this.upgrades.uploadEvidence(member.id, input.roleCode, input.documentType, file);
  }

  @Get('documents/:id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'View an evidence document belonging to the authenticated customer.' })
  async getDocument(@Req() request: Request, @Param('id') id: string, @Res() response: Response) {
    const { member } = await this.customerContext(request);
    const result = await this.upgrades.getEvidence(id, member.id);
    response.setHeader('Content-Type', result.file.metadata?.mimeType || 'application/octet-stream');
    response.setHeader('Content-Disposition', "inline; filename*=UTF-8''" + encodeURIComponent(String(result.file.metadata?.originalName ?? result.file.filename)));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    result.stream.on('error', () => { if (!response.headersSent) response.status(404).end(); });
    result.stream.pipe(response);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Submit a role-specific service qualification application or amendment.' })
  async submit(@Req() request: Request, @Body() input: CreateAccountUpgradeDto) {
    const { member, customerId } = await this.customerContext(request);
    return this.upgrades.submit(member, customerId, input);
  }
}
