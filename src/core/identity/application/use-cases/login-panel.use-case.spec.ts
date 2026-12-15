import { AccessTokenIssuer } from '../ports/access-token-issuer';
import { PasswordHasher } from '../ports/password-hasher';
import { PlatformUserRepository } from '../ports/platform-user.repository';
import { InvalidCredentialsError } from '../../domain/identity.errors';
import { PlatformRole } from '../../domain/platform-role';
import { LoginPanelUseCase } from './login-panel.use-case';

describe('LoginPanelUseCase', () => {
  it('normalizes email and issues a panel token for a valid user', async () => {
    const users = {
      findByEmail: jest.fn().mockResolvedValue({
        id: 'admin-1',
        email: 'admin@example.com',
        passwordHash: 'stored-hash',
        roles: [PlatformRole.PLATFORM_ADMIN],
        isActive: true,
        createdAt: new Date(),
      }),
    } as unknown as PlatformUserRepository;
    const passwordHasher = {
      verify: jest.fn().mockResolvedValue(true),
    } as unknown as PasswordHasher;
    const tokenIssuer = {
      issue: jest.fn().mockResolvedValue('signed-token'),
    } as unknown as AccessTokenIssuer;

    const assignments = { find: jest.fn().mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }) };
    const useCase = new LoginPanelUseCase(users, passwordHasher, tokenIssuer, assignments as any);
    const result = await useCase.execute({
      email: ' ADMIN@EXAMPLE.COM ',
      password: 'a-long-password',
    });

    expect(users.findByEmail).toHaveBeenCalledWith('admin@example.com');
    expect(passwordHasher.verify).toHaveBeenCalledWith('a-long-password', 'stored-hash');
    expect(tokenIssuer.issue).toHaveBeenCalledWith({
      userId: 'admin-1',
      roles: [PlatformRole.PLATFORM_ADMIN],
      access: [],
    });
    expect(result.accessToken).toBe('signed-token');
    expect(result.expiresIn).toBe(604800);
  });

  it('rejects invalid credentials', async () => {
    const users = {
      findByEmail: jest.fn().mockResolvedValue(null),
    } as unknown as PlatformUserRepository;
    const passwordHasher = {
      verify: jest.fn(),
    } as unknown as PasswordHasher;
    const tokenIssuer = {
      issue: jest.fn(),
    } as unknown as AccessTokenIssuer;

    const assignments = { find: jest.fn().mockReturnValue({ lean: () => ({ exec: jest.fn().mockResolvedValue([]) }) }) };
    const useCase = new LoginPanelUseCase(users, passwordHasher, tokenIssuer, assignments as any);

    await expect(
      useCase.execute({
        email: 'missing@example.com',
        password: 'a-long-password',
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(passwordHasher.verify).not.toHaveBeenCalled();
    expect(tokenIssuer.issue).not.toHaveBeenCalled();
  });
});
