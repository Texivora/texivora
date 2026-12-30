import { createError } from '@jfdevelops/create-error';
import type {
  AccessDeniedError,
  AgentAccessError,
  AppDraftError,
  AssetInUseError,
  AssetLimitError,
  AuthenticationRequiredError,
  CollectionConflictError,
  CollectionInUseError,
  CollectionLimitError,
  CollectionSlugTakenError,
  ComponentsConflictError,
  ComponentUnavailableError,
  DraftImageError,
  ElementLimitedError,
  FieldCollectionMissingError,
  HiddenContentError,
  IconMissingError,
  ImageMissingError,
  InvalidPageLinkError,
  ItemIncompleteError,
  ItemReferenceMissingError,
  ItemSlugTakenError,
  PageDataBrokenError,
  PageDataLimitError,
  PageEditError,
  PayloadTooLargeError,
  PluginActionMissingError,
  PluginInUseError,
  PluginRefusedError,
  PublishedDataError,
  ReleaseCollectionMissingError,
  RevisionConflictError,
  SampleGenerationError,
  ScreenshotError,
  SiteDomainError,
  SiteImageInUseError,
  SiteRedirectError,
  ThemeConflictError,
  ThemeProposalError,
  ThemeTokenInUseError,
  ThemeTokenMissingError,
  VariableQueryError,
  VariablesConflictError,
  WebsiteThemeError,
  WorkspacePluginError,
} from '@texivora/kernel';
import { z } from 'zod';

// Not PlatformError: callers only ever see a generic message for these.
const createBackendError = createError({
  definition: z.object({ tag: z.string() }),
  data: { property: 'details', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  // Effect.catchTag finds an error by its _tag.
  properties: ({ definition }) => ({ _tag: definition.tag }),
});

export class ConfigurationError extends createBackendError({
  tag: 'ConfigurationError',
})
  .defineContext(z.undefined())
  .implement(() => 'The configuration is invalid.') {}

export class DatabaseError extends createBackendError({
  tag: 'DatabaseError',
})
  .defineContext(z.undefined())
  .implement(() => 'The database request failed.') {}

export class StorageError extends createBackendError({
  tag: 'StorageError',
})
  .defineContext(z.undefined())
  .implement(() => 'The storage request failed.') {}

export class EmailDeliveryError extends createBackendError({
  tag: 'EmailDeliveryError',
})
  .defineContext(z.undefined())
  .implement(() => 'The email could not be sent.') {}

export class GitHubError extends createBackendError({
  tag: 'GitHubError',
})
  .defineContext(z.undefined())
  .implement(() => 'The GitHub request failed.') {}

export class HostnameError extends createBackendError({
  tag: 'HostnameError',
})
  .defineContext(z.undefined())
  .implement(() => 'The custom hostname request failed.') {}

export class AuthProviderError extends createBackendError({
  tag: 'AuthProviderError',
})
  .defineContext(z.undefined())
  .implement(() => 'The authentication provider failed.') {}

export class InvalidInputError extends createBackendError({
  tag: 'InvalidInputError',
})
  .defineContext(z.undefined())
  .implement(() => 'The input is invalid.') {}

/** The operation name is not registered: a mistake in the code, not in a request. */
export class InvalidOperatorError extends createBackendError({
  tag: 'InvalidOperatorError',
})
  .defineContext(z.object({ operator: z.unknown() }))
  .implement(
    ({ operator }) => `"${String(operator)}" is not a registered operation.`,
  ) {}

export type BackendError =
  | AccessDeniedError
  | AppDraftError
  | AssetInUseError
  | SiteImageInUseError
  | AssetLimitError
  | AuthenticationRequiredError
  | AuthProviderError
  | CollectionConflictError
  | CollectionInUseError
  | SampleGenerationError
  | CollectionLimitError
  | CollectionSlugTakenError
  | ConfigurationError
  | DatabaseError
  | EmailDeliveryError
  | FieldCollectionMissingError
  | GitHubError
  | IconMissingError
  | PluginActionMissingError
  | ImageMissingError
  | InvalidInputError
  | InvalidPageLinkError
  | ItemIncompleteError
  | ItemReferenceMissingError
  | ItemSlugTakenError
  | PageEditError
  | PayloadTooLargeError
  | PluginInUseError
  | ElementLimitedError
  | HiddenContentError
  | PluginRefusedError
  | RevisionConflictError
  | ScreenshotError
  | SiteDomainError
  | SiteRedirectError
  | ThemeConflictError
  | ThemeProposalError
  | ThemeTokenInUseError
  | ThemeTokenMissingError
  | VariableQueryError
  | VariablesConflictError
  | WebsiteThemeError
  | AgentAccessError
  | WorkspacePluginError
  | ComponentsConflictError
  | ComponentUnavailableError
  | DraftImageError
  | StorageError;
