import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Model } from 'mongoose';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { CustomerRecord } from '../../../customer/infrastructure/persistence/customer.schema';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ProductReviewService } from '../../product-review.service';
import { CreateProductReviewDto, EditProductReviewDto, ModerateProductReviewDto } from './dto/product-review.dto';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

@ApiTags('Customer Product Reviews')
@Controller('customer/reviews')
export class CustomerProductReviewController {
  constructor(
    private readonly service: ProductReviewService,
    private readonly identity: MemberIdentityService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  private async resolveCustomer(request: Request) {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('برای ثبت نظر ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    let customer = member.customerId ? await this.customers.findById(member.customerId).exec() : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer || customer.status === 'archived') {
      throw new UnauthorizedException('پروفایل مشتری فعال نیست یا به حساب مرکزی متصل نشده است.');
    }
    return customer;
  }

  @Get('purchases')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List delivered customer order lines that can be reviewed, including the current moderation state of an existing review.' })
  async purchases(@Req() request: Request) {
    const customer = await this.resolveCustomer(request);
    return this.service.listCustomerPurchases(customer);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Submit one review for a delivered order line owned by the authenticated customer.' })
  async create(@Req() request: Request, @Body() input: CreateProductReviewDto) {
    const customer = await this.resolveCustomer(request);
    return this.service.createCustomerReview(customer, input);
  }
}

@ApiTags('Public Product and Seller Reviews')
@Controller('public/reviews')
export class PublicProductReviewController {
  constructor(private readonly service: ProductReviewService) {}

  @Get('products/:productId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List approved reviews and aggregate ratings for the shared catalog product across all sellers.' })
  listProduct(
    @Param('productId', ParseObjectIdPipe) productId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listPublicProductReviews(productId, Number(page) || 1, Number(limit) || 10);
  }

  @Get('sellers/:sellerType/:sellerId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List approved reviews for one exact producer or business seller across all of its products.' })
  listSeller(
    @Param('sellerType') sellerType: string,
    @Param('sellerId', ParseObjectIdPipe) sellerId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listPublicSellerReviews(sellerType, sellerId, Number(page) || 1, Number(limit) || 10);
  }
}

@ApiTags('Panel / Product Reviews')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/product-reviews')
export class PanelProductReviewController {
  constructor(private readonly service: ProductReviewService) {}

  @Get()
  @ApiOperation({ summary: 'List customer product reviews for moderation and administrative editing.' })
  list(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listForAdmin({ status, search, page: Number(page) || 1, limit: Number(limit) || 30 });
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit review content as an administrator; the edit is retained in the review audit history.' })
  edit(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() input: EditProductReviewDto,
    @Req() request: PanelRequest,
  ) {
    return this.service.editByAdmin(id, input, request.user.userId);
  }

  @Post(':id/moderate')
  @ApiOperation({ summary: 'Approve, reject, hide or return a review to the moderation queue.' })
  moderate(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() input: ModerateProductReviewDto,
    @Req() request: PanelRequest,
  ) {
    return this.service.moderateByAdmin(id, input.status, input.note, request.user.userId);
  }
}
