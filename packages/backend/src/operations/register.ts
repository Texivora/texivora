type OperationNames<
  Name extends string,
  Permissions extends readonly string[],
> = {
  [Index in keyof Permissions]: `${Name}.${Permissions[Index]}`;
};

/**
 * `registerOperations('workspace', 'delete', 'save')` returns the tuple
 * `['workspace.delete', 'workspace.save']`.
 */
export function registerOperations<
  const Name extends string,
  const Permissions extends readonly string[],
>(name: Name, ...permissions: Permissions) {
  return permissions.map(
    (permission) => `${name}.${permission}`,
  ) as unknown as OperationNames<Name, Permissions>;
}
