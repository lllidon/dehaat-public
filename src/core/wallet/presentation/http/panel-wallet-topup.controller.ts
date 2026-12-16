import { Body, Controller, Get, Query, Post, Param, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { CustomerRecord } from '../../../customer/infrastructure/persistence/customer.schema';
import { WalletTopUpService } from '../../wallet-topup.service';
import { ReviewWalletCardTransferDto } from './dto/wallet.dto';

@ApiTags('Panel / Wallet Funding')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@Controller('panel/wallets/deposit-requests')
export class PanelWalletTopUpController {
  constructor(
    private readonly topUps: WalletTopUpService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  @Get()
  @RequireAccess('wallet.read')
  @ApiOperation({ summary: 'List card-to-card wallet funding requests for finance review.' })
  async list(@Query('status') status = 'pending', @Query('limit') limit = '100') {
    const requests = await this.topUps.listPanelCardTransfers(status || undefined, Number(limit));
    const customerIds = [...new Set(requests.map((item: any) => String(item.customerId)).filter(Types.ObjectId.isValid))].map(id => new Types.ObjectId(id));
    const customers = customerIds.length
      ? await this.customers.find({ _id: { $in: customerIds } }).select('firstName lastName mobile').lean().exec()
      : [];
    const customerById = new Map(customers.map((item: any) => [String(item._id), item]));
    return {
      items: requests.map((item: any) => {
        const customer: any = customerById.get(String(item.customerId));
        const { requestFingerprint: _fingerprint, requestKey: _key, walletDepositAttemptKey: _depositKey, walletOperationId: _operationId, submittedBy: _submittedBy, reviewLockId: _lock, reviewLockAt: _lockAt, ...safe } = item;
        return {
          ...safe,
          customer: customer ? { id: String(customer._id), name: [customer.firstName, customer.lastName].filter(Boolean).join(' '), mobile: customer.mobile } : null,
        };
      }),
    };
  }

  @Post(':id/review')
  @RequireAccess('wallet.deposit.review')
  @ApiOperation({ summary: 'Approve or reject card-to-card wallet top-up evidence. Approval posts an immutable balanced wallet document.' })
  review(@Param('id') id: string, @Body() input: ReviewWalletCardTransferDto, @Req() request: PanelRequest) {
    return this.topUps.reviewCardTransfer(id, input.decision, input.reviewNote, { actorType: 'user', actorId: request.user.userId });
  }
}
