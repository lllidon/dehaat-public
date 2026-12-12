export class CustomerNotFoundError extends Error {
  constructor() {
    super('Customer was not found.');
    this.name = 'CustomerNotFoundError';
  }
}

export class CustomerAlreadyExistsError extends Error {
  constructor() {
    super('A customer with this mobile number or national ID already exists.');
    this.name = 'CustomerAlreadyExistsError';
  }
}

export class InvalidCustomerDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCustomerDataError';
  }
}
