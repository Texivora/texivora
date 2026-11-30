import { createFileRoute } from '@tanstack/react-router';

import { SignupPage } from './signup/-components/page';

export const Route = createFileRoute('/_auth/signup')({
  component: SignupPage,
});
