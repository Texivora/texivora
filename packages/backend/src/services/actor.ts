import { Context } from 'effect';

// The signed-in user. An operation that needs one cannot run without it.
export class Actor extends Context.Service<
  Actor,
  { id: string; email: string; name: string }
>()('@texivora/backend/Actor') {}
