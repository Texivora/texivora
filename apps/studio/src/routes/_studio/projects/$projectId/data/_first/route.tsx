import { createFileRoute } from '@tanstack/react-router';
import { renderData } from '../route';

const renderCollection = renderData.forResource('detail');

/**
 * The first collection, for the addresses that name none: `data` itself, and
 * the queries docked below it. They share this route, so opening or closing a
 * query keeps the item being edited.
 */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/_first',
)({ ...renderCollection({ component: '*' }) });
