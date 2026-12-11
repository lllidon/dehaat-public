import { CustomerRepository } from '../ports/customer.repository';
import { CustomerStatus } from '../../domain/customer-status';
import { CreateCustomerUseCase } from './create-customer.use-case';

describe('CreateCustomerUseCase', () => {
  it('normalizes input and creates an active customer', async () => {
    const customers = {
      create: jest.fn().mockImplementation(async (input) => ({
        id: 'customer-1',
        ...input,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      })),
    } as unknown as CustomerRepository;

    const useCase = new CreateCustomerUseCase(customers);

    await useCase.execute({
      firstName: ' Sara ',
      lastName: ' Ahmadi ',
      mobile: '+98 (912) 123-4567',
      email: ' SARA@EXAMPLE.COM ',
      actorId: 'admin-1',
    });

    expect(customers.create).toHaveBeenCalledWith({
      firstName: 'Sara',
      lastName: 'Ahmadi',
      mobile: '+989121234567',
      email: 'sara@example.com',
      status: CustomerStatus.ACTIVE,
      createdBy: 'admin-1',
      updatedBy: 'admin-1',
    });
  });
});
