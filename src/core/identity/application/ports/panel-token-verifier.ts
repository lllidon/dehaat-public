import { PlatformRole } from '../../domain/platform-role';

export const PANEL_TOKEN_VERIFIER = Symbol('PANEL_TOKEN_VERIFIER');

export interface PanelTokenPayload {
  sub: string;
  roles: PlatformRole[];
}

export interface PanelTokenVerifier {
  verify(token: string): Promise<PanelTokenPayload>;
}
