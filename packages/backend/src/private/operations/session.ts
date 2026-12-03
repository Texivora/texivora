import { Auth } from '../../auth/auth';
import { define } from './define';

export const session = {
  get: define
    .anonymous('session.read')
    .run(() => Auth.use((auth) => auth.currentUser)),
};
