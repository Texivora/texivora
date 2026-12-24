import { AccessDeniedError } from '@texivora/kernel';
import { expect, it, vi } from 'vite-plus/test';
import { DatabaseError, InvalidOperatorError } from '../src/errors';
import { createOperationLogger, type LogRecord } from '../src/logging/logger';

const executionId = '00000000-0000-4000-8000-000000000001';
it('correlates structured completion and safe domain failures without payloads', () => {
  const records: LogRecord[] = [];
  const logger = createOperationLogger(executionId, 'workspace.save', {
    sink: (record) => records.push(record),
  });
  logger.complete();
  logger.fail(new AccessDeniedError(undefined));
  logger.fail(
    new Error('private-password token=private-token postgres://private-host'),
  );
  expect(records.map((record) => record.executionId)).toEqual([
    executionId,
    executionId,
    executionId,
  ]);
  expect(records[0]).toMatchObject({
    level: 'info',
    event: 'operation.completed',
    operation: 'workspace.save',
    status: 200,
  });
  expect(records[1]).toMatchObject({
    level: 'warn',
    event: 'operation.failed',
    code: 'access_denied',
    status: 403,
  });
  expect(records[2]).toMatchObject({
    level: 'error',
    code: 'internal_error',
    status: 500,
  });
  expect(
    records.every(
      (record) =>
        record.durationMs >= 0 && !Number.isNaN(Date.parse(record.timestamp)),
    ),
  ).toBe(true);
  expect(JSON.stringify(records)).not.toContain('private-');
  expect(Object.keys(records[2] ?? {}).sort()).toEqual([
    'code',
    'durationMs',
    'errorKinds',
    'event',
    'executionId',
    'level',
    'operation',
    'status',
    'timestamp',
  ]);
});
it('names the kind of an internal error and its causes, and nothing else', () => {
  const records: LogRecord[] = [];
  const logger = createOperationLogger(executionId, 'workspace.save', {
    sink: (record) => records.push(record),
  });
  const named = new Error('private-message');
  named.name = 'private-name';
  const endless = new Error('private-loop');
  endless.cause = endless;

  logger.fail(
    new DatabaseError(undefined, {
      cause: new Error(
        'D1_ERROR: UNIQUE constraint failed: private.column: SQLITE_CONSTRAINT',
        { cause: named },
      ),
    }),
  );
  logger.fail(endless);
  logger.fail(new Error('Failed query, params: SQLITE_TYPED private-value'));
  logger.fail(new Error('D1_ERROR: failed: SQLITE_PRIVATEVALUE'));
  logger.fail('private-text');
  logger.fail(new AccessDeniedError(undefined));

  expect(records.map((record) => record.errorKinds)).toEqual([
    ['DatabaseError', 'SQLITE_CONSTRAINT', 'unknown'],
    ['Error', 'Error', 'Error', 'Error', 'Error'],
    ['Error'],
    ['Error'],
    ['unknown'],
    undefined,
  ]);
  expect(JSON.stringify(records)).not.toMatch(/private/i);
});
it('filters levels and emits a safe validation event', () => {
  const sink = vi.fn();
  const logger = createOperationLogger(executionId, 'workspace.save', {
    minimumLevel: 'warn',
    sink,
  });
  logger.complete();
  logger.invalidInput();
  logger.diagnostic('email.delivery_failed');
  expect(sink).toHaveBeenCalledTimes(2);
  expect(sink.mock.calls[0]?.[0]).toMatchObject({
    status: 400,
    code: 'invalid_input',
    executionId,
  });
});
it('names the settings that custom domains lack', () => {
  const sink = vi.fn();
  createOperationLogger(executionId, 'site_domains.list', {
    sink,
  }).domainsUnavailable(['CUSTOM_HOSTNAMES_API_TOKEN']);
  expect(sink.mock.calls[0]?.[0]).toMatchObject({
    level: 'warn',
    event: 'site_domain.unavailable',
    missingSettings: ['CUSTOM_HOSTNAMES_API_TOKEN'],
  });
});
it('writes JSON to the severity sink and omits arbitrary error properties', () => {
  const output = vi.spyOn(console, 'error').mockImplementation(() => {});

  try {
    createOperationLogger(executionId, 'workspace_image.upload').fail({
      authorization: 'Bearer private-secret',
      message: 'private-payload',
      query: 'private-sql',
    });
    expect(output).toHaveBeenCalledTimes(1);
    const record = JSON.parse(String(output.mock.calls[0]?.[0]));
    expect(record).toMatchObject({
      level: 'error',
      event: 'operation.failed',
      code: 'internal_error',
    });
    expect(JSON.stringify(record)).not.toContain('private-');
  } finally {
    output.mockRestore();
  }
});
it('refuses an unregistered operation', () => {
  expect(() =>
    createOperationLogger(executionId, 'workspace.publish' as never),
  ).toThrow(InvalidOperatorError);
});
