import {
  Body, Controller, Get, Header, Post, Req, Res, UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { AUTH_SESSION_TTL_MILLISECONDS } from '../../../identity/session-policy';
import { CreateCustomerUseCase } from '../../application/use-cases/create-customer.use-case';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import {
  CustomerOtpLoginDto, CustomerPasswordLoginDto, RegisterCustomerAccountDto, RequestCustomerOtpDto,
} from './dto/customer-auth.dto';

const COOKIE_NAME = 'dehaat_customer_session';
const COOKIE_PATH = '/api/customer';
const MEMBER_COOKIE_NAME = 'dehaat_member_session';
const MEMBER_COOKIE_PATH = '/api/identity/member';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined;
}

@ApiTags('Customer Authentication')
@Controller('customer/auth')
export class CustomerAuthController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly createCustomer: CreateCustomerUseCase,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions() {
    const sameSite = this.config.get<'lax' | 'strict' | 'none'>('MEMBER_COOKIE_SAME_SITE', 'lax');
    return {
      httpOnly: true,
      secure: this.config.get<string>('NODE_ENV') === 'production' || sameSite === 'none',
      sameSite,
      path: COOKIE_PATH,
      maxAge: AUTH_SESSION_TTL_MILLISECONDS,
    } as const;
  }

  private setSessionCookie(response: Response, sessionToken: string) {
    response.cookie(COOKIE_NAME, sessionToken, this.cookieOptions());
    response.cookie(MEMBER_COOKIE_NAME, sessionToken, { ...this.cookieOptions(), path: MEMBER_COOKIE_PATH });
  }

  private async resolveCustomerProfile(member: { id: string; customerId?: string | null; phone?: string }) {
    let customer = member.customerId
      ? await this.customers.findById(member.customerId).exec()
      : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer) throw new UnauthorizedException('برای این حساب، پروفایل مشتری ثبت نشده است.');
    return customer;
  }

  @Post('otp/request')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Request a short-lived phone OTP for customer registration or login.' })
  requestOtp(@Body() input: RequestCustomerOtpDto) {
    return this.identity.requestPhoneOtp(input.phone, input.purpose);
  }

  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a public customer account after phone OTP verification.' })
  async register(@Body() input: RegisterCustomerAccountDto, @Res({ passthrough: true }) response: Response) {
    const phone = await this.identity.verifyPhoneOtp(input.phone, input.code, 'register');
    const member = await this.identity.createCustomerMemberAccount({
      name: input.firstName.trim() + ' ' + input.lastName.trim(),
      phone, email: input.email, password: input.password,
    });

    let customerId: string;
    try {
      let customer = await this.customers.findOne({ mobile: phone }).exec();
      if (!customer) {
        try {
          const created = await this.createCustomer.execute({
            firstName: input.firstName, lastName: input.lastName, mobile: phone,
            email: input.email, actorId: member.id,
          });
          customerId = created.id;
        } catch (error) {
          customer = await this.customers.findOne({ mobile: phone }).exec();
          if (!customer) throw error;
          customerId = String(customer._id);
        }
      } else {
        customerId = String(customer._id);
      }
      await this.identity.linkCustomerProfile(member.id, customerId);
    } catch (error) {
      await this.identity.deleteUnlinkedMemberAccount(member.id);
      throw error;
    }

    const session = await this.identity.createBrowserSessionForMember(member.id);
    this.setSessionCookie(response, session.sessionToken);
    const customer = await this.customers.findById(customerId).lean().exec();
    return {
      success: true,
      member: session.member,
      customer: customer ? {
        id: String(customer._id), firstName: customer.firstName, lastName: customer.lastName,
        mobile: customer.mobile, email: customer.email ?? null, status: customer.status,
      } : null,
    };
  }

  @Post('login/password')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Customer login using phone number and password.' })
  async loginWithPassword(@Body() input: CustomerPasswordLoginDto, @Res({ passthrough: true }) response: Response) {
    const session = await this.identity.createBrowserSession(input.phone, input.password);
    const customer = await this.resolveCustomerProfile(session.member);
    this.setSessionCookie(response, session.sessionToken);
    return {
      success: true, member: session.member,
      customer: {
        id: String(customer._id), firstName: customer.firstName, lastName: customer.lastName,
        mobile: customer.mobile, email: customer.email ?? null, status: customer.status,
      },
    };
  }

  @Post('login/otp')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Customer login using a verified phone OTP.' })
  async loginWithOtp(@Body() input: CustomerOtpLoginDto, @Res({ passthrough: true }) response: Response) {
    const phone = await this.identity.verifyPhoneOtp(input.phone, input.code, 'login');
    const session = await this.identity.createBrowserSessionByPhone(phone);
    const customer = await this.resolveCustomerProfile(session.member);
    this.setSessionCookie(response, session.sessionToken);
    return {
      success: true, member: session.member,
      customer: {
        id: String(customer._id), firstName: customer.firstName, lastName: customer.lastName,
        mobile: customer.mobile, email: customer.email ?? null, status: customer.status,
      },
    };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get the authenticated customer profile.' })
  async me(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readCookie(request, COOKIE_NAME);
    if (!token) throw new UnauthorizedException('ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    const customer = await this.resolveCustomerProfile(member);
    this.setSessionCookie(response, token);
    return {
      member: { id: member.id, name: member.name, email: member.email, phone: member.phone },
      customer: {
        id: String(customer._id), firstName: customer.firstName, lastName: customer.lastName,
        mobile: customer.mobile, email: customer.email ?? null, status: customer.status,
        createdAt: customer.createdAt,
      },
    };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
    const { maxAge: _maxAge, ...clearOptions } = this.cookieOptions();
    response.clearCookie(COOKIE_NAME, clearOptions);
    response.clearCookie(COOKIE_NAME, { ...clearOptions, path: '/api/customer/auth' });
    response.clearCookie(MEMBER_COOKIE_NAME, { ...clearOptions, path: MEMBER_COOKIE_PATH });
    return { success: true };
  }
}
