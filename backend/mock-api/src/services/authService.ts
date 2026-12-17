import type { LoginRequest, LoginResponse } from '@fieldops/shared-types';
import { issueToken } from '../auth/token';
import { AppError } from '../errors';
import { toPublicUser, type UserRepository } from '../store/repositories';

export class AuthService {
  constructor(private readonly users: UserRepository) {}

  async login({ email, password }: LoginRequest): Promise<LoginResponse> {
    const user = await this.users.findByEmail(email);
    // The same message for an unknown email and a wrong password: don't reveal which accounts exist.
    if (!user || user.password !== password) {
      throw new AppError('UNAUTHORIZED', 'Invalid email or password');
    }
    const { token, expiresAt } = issueToken(user.id, user.role);
    return { token, expiresAt: expiresAt.toISOString(), user: toPublicUser(user) };
  }
}