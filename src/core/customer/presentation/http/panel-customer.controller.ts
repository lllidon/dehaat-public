import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ArchiveCustomerUseCase } from '../../application/use-cases/archive-customer.use-case';
import { CreateCustomerUseCase } from '../../application/use-cases/create-customer.use-case';
import { GetCustomerUseCase } from '../../application/use-cases/get-customer.use-case';
import { ListCustomersUseCase } from '../../application/use-cases/list-customers.use-case';
import { UpdateCustomerUseCase } from '../../application/use-cases/update-customer.use-case';
import { PlatformRole } from '../../../identity/domain/platform-role';
import {
  PanelRequest,
  PanelAccessGuard,
} from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers.query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@ApiTags('Panel / Customers')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER)
@Controller('panel/customer')
export class PanelCustomerController {
  constructor(
    private readonly createCustomer: CreateCustomerUseCase,
    private readonly listCustomers: ListCustomersUseCase,
    private readonly getCustomer: GetCustomerUseCase,
    private readonly updateCustomer: UpdateCustomerUseCase,
    private readonly archiveCustomer: ArchiveCustomerUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a platform customer profile.' })
  @ApiCreatedResponse({ description: 'Customer profile created.' })
  create(@Body() input: CreateCustomerDto, @Req() request: PanelRequest) {
    return this.createCustomer.execute({
      ...input,
      actorId: request.user.userId,
    });
  }

  @Get()
  @ApiOperation({ summary: 'List customers with pagination and search.' })
  @ApiOkResponse({ description: 'Paginated customer list.' })
  list(@Query() query: ListCustomersQueryDto) {
    return this.listCustomers.execute(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one customer by identifier.' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.getCustomer.execute(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer profile.' })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() input: UpdateCustomerDto,
    @Req() request: PanelRequest,
  ) {
    return this.updateCustomer.execute({
      id,
      actorId: request.user.userId,
      changes: input,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a customer without physically deleting the record.' })
  archive(@Param('id', ParseObjectIdPipe) id: string, @Req() request: PanelRequest) {
    return this.archiveCustomer.execute({
      id,
      actorId: request.user.userId,
    });
  }
}
