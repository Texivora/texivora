import { z } from 'zod';

export const searchQuery = z.string().trim().max(100).default('');
