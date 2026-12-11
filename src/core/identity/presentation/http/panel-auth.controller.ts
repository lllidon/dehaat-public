import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { LoginPanelUseCase } from '../../application/use-cases/login-panel.use-case';
import { LoginPanelDto } from './dto/login-panel.dto';

@ApiTags('Panel / Authentication')
@Controller('panel/auth')
export class PanelAuthController {
  constructor(private readonly loginPanel: LoginPanelUseCase) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in to the platform administration panel.' })
  @ApiOkResponse({ description: 'Panel access token and authenticated principal.' })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials.' })
  login(@Body() input: LoginPanelDto) {
    return this.loginPanel.execute(input);
  }
}
