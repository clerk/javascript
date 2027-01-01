import type { CreateEmailOptions, SendUserEmailParams } from '../endpoints/EmailApi';
import type { Email } from './Email';
import type { User } from './User';

type UserEmailSender = (params: SendUserEmailParams, options?: CreateEmailOptions) => Promise<Email>;

const senders = new WeakMap<User, UserEmailSender>();

export function setUserEmailSender(user: User, send: UserEmailSender): void {
  senders.set(user, send);
}

export function getUserEmailSender(user: User): UserEmailSender | undefined {
  return senders.get(user);
}
