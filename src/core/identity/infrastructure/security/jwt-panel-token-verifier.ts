import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  PanelTokenPayload,
  PanelTokenVerifier,
} from '../../application/ports/panel-token-verifier';

@Injectable()
export class JwtPanelTokenVerifier implements PanelTokenVerifier {
  constructor(private readonly jwt: JwtService) {}

  verify(token: string): Promise<PanelTokenPayload> {
    return this.jwt.verifyAsync<PanelTokenPayload>(token, {
      audience: 'panel',
      issuer: 'dehaat-core',
    });
  }
}
