import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';
import { agentAccess } from './agent-access';

const createPlatformError = createError({
  definition: z.object({ code: z.string(), status: z.number() }),
  data: { property: 'details', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({
    code: definition.code,
    status: definition.status,
  }),
});

export const PlatformError = createPlatformError.Error;

export class RevisionConflictError extends createPlatformError({
  code: 'revision_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'This page changed. Reload it before saving again.') {}

export class PayloadTooLargeError extends createPlatformError({
  code: 'payload_too_large',
  status: 413,
})
  .defineContext(z.undefined())
  .implement(() => 'The request payload exceeds the allowed size.') {}

/** A page action points at a page that is deleted or not in this project. */
export class InvalidPageLinkError extends createPlatformError({
  code: 'invalid_page_link',
  status: 422,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'A link goes to a page that no longer exists. Change or remove it, then save.',
  ) {}

/** Pages or components were saved while a release was being built from them. */
export class PublishConflictError extends createPlatformError({
  code: 'publish_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'Pages were saved while publishing. Publish again.') {}

/** Automatic publishing would put edits nobody saved by hand live. */
export class AutosavesPendingError extends createPlatformError({
  code: 'autosaves_pending',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'Autosaved changes are not published yet. Choose Publish to put everything live.',
  ) {}

/** Another project already publishes at the requested subdomain. */
export class SiteSlugTakenError extends createPlatformError({
  code: 'site_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'That site address is already taken. Choose another one.') {}

/** The person invited already has access to the project. */
export class AlreadySharedError extends createPlatformError({
  code: 'already_shared',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'This person already has access. Change their role instead.',
  ) {}

/** Another page of the same project already uses the requested URL slug. */
export class PageSlugTakenError extends createPlatformError({
  code: 'page_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'Another page already uses that URL. Choose a different one.',
  ) {}

/** A part changed or was archived while it was being changed. */
export class PartConflictError extends createPlatformError({
  code: 'part_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'This part changed. Reload the project and try again.') {}

/** A project has one Backend, so data stays shared by all of its apps. */
export class BackendExistsError extends createPlatformError({
  code: 'backend_exists',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'This project already has a Backend.') {}

/** Archiving the last open part would leave the project empty. */
export class LastPartError extends createPlatformError({
  code: 'last_part',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'A project needs at least one part. Add another before archiving this one.',
  ) {}

export class AccessDeniedError extends createPlatformError({
  code: 'access_denied',
  status: 403,
})
  .defineContext(z.undefined())
  .implement(() => 'You do not have access to this resource.') {}

export class AuthenticationRequiredError extends createPlatformError({
  code: 'authentication_required',
  status: 401,
})
  .defineContext(z.undefined())
  .implement(() => 'Sign in to continue.') {}

/** The theme was saved by someone else since it was loaded. */
export class ThemeConflictError extends createPlatformError({
  code: 'theme_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'The theme changed. Reload it before saving again.') {}

/** A theme could not be read from a website address. */
export class WebsiteThemeError extends createPlatformError({
  code: 'website_theme_failed',
  status: 422,
})
  .defineContext(
    z.object({ reason: z.enum(['address', 'unreachable', 'empty', 'limit']) }),
  )
  .implement(
    ({ reason }) =>
      ({
        address: 'Enter the address of a public website, such as acme.com.',
        unreachable:
          'This website could not be read. Check the address, or try another of its pages.',
        empty:
          'This page has no styles to read. Some sites only add them with script.',
        limit: 'Too many websites were read in the last hour. Try again later.',
      })[reason],
  ) {}

/** A theme an agent proposes could not be kept, or not be opened. */
export class ThemeProposalError extends createPlatformError({
  code: 'theme_proposal_failed',
  status: 422,
})
  .defineContext(
    z.object({
      reason: z.enum(['stale', 'same', 'font', 'missing', 'outdated']),
    }),
  )
  .implement(
    ({ reason }) =>
      ({
        stale:
          'The theme changed since you read it. Read it again, and make your changes to that one.',
        same: 'This theme has the same values as the saved one, so there is nothing to propose.',
        font: 'The project does not have all of these fonts. Use only those that read_theme gives you.',
        missing:
          'This proposal is no longer there. Ask your agent to propose the theme again.',
        outdated:
          'The theme changed after this was proposed. Ask your agent to propose it again.',
      })[reason],
  ) {}

/** An app that an agent drafts could not be changed, opened or accepted. */
export class AppDraftError extends createPlatformError({
  code: 'app_draft_failed',
  status: 422,
})
  .defineContext(
    z.object({
      reason: z.enum([
        'missing',
        'page',
        'component',
        'collection',
        'item',
        'variable',
        'image',
        'backend',
        'limit',
        'components',
        'collections',
        'items',
        'variables',
        'images',
        'last',
        'changed',
        'app',
        'busy',
      ]),
    }),
  )
  .implement(
    ({ reason }) =>
      ({
        missing:
          'This draft is no longer there. It was accepted or discarded, or nobody changed it for seven days.',
        page: 'This page is not in the draft.',
        component: 'This component is not in the draft.',
        collection:
          'This collection is not in the draft. A draft can only change its own.',
        item: 'This item is not in the draft.',
        variable: 'This variable is not in the draft.',
        image: 'This image is not in the draft.',
        backend:
          'This project has no Backend, which is what holds collections. Its owner can add one in Studio.',
        limit: 'A draft holds up to 20 pages.',
        components: 'A draft holds up to 30 components.',
        collections: 'A draft holds up to 10 collections.',
        items: 'A draft holds up to 200 items.',
        variables: 'A draft holds up to 20 variables.',
        images: 'A draft holds up to 40 images.',
        last: 'An app needs a page, so the last one stays.',
        changed:
          'The draft changed while you looked at it. Look at it again before you accept it.',
        app: 'The app this draft changes was archived or deleted.',
        busy: 'Another change to this was saved at the same time. Try again.',
      })[reason],
  ) {}

/** An image could not be put in a draft. */
export class DraftImageError extends createPlatformError({
  code: 'draft_image_failed',
  status: 422,
})
  .defineContext(
    z.object({
      reason: z.enum(['address', 'unreachable', 'type', 'limit', 'expired']),
    }),
  )
  .implement(
    ({ reason }) =>
      ({
        address:
          'This is not the address of a public file, such as https://acme.com/team.jpg.',
        unreachable:
          'This image could not be downloaded. Check the address, or upload the file with prepare_image_upload.',
        type: 'This is not a PNG, JPEG, WebP or GIF image of up to 10 MB.',
        limit:
          'Too many images were downloaded in the last hour. Try again later.',
        expired:
          'This upload is no longer allowed. Call prepare_image_upload for a new one.',
      })[reason],
  ) {}

/** An edit to a page cannot be made. The problem is for whoever wrote it. */
export class PageEditError extends createPlatformError({
  code: 'page_edit_failed',
  status: 422,
})
  .defineContext(z.object({ problem: z.string() }))
  .implement(({ problem }) => problem) {}

/** A picture of a page could not be taken. */
export class ScreenshotError extends createPlatformError({
  code: 'screenshot_failed',
  status: 422,
})
  .defineContext(
    z.object({
      reason: z.enum([
        'unavailable',
        'busy',
        'spent',
        'limit',
        'failed',
        'item',
        'missing',
      ]),
    }),
  )
  .implement(
    ({ reason }) =>
      ({
        unavailable: 'Screenshots are not set up here.',
        busy: 'The browser that takes screenshots is busy. Try again in 20 seconds.',
        spent:
          'The browser that takes screenshots has no time left today. Try again tomorrow.',
        limit:
          'Too many screenshots were taken in the last hour. Try again later.',
        failed: 'The screenshot could not be taken. Try again.',
        item: 'This page is made for each item of a collection, and no published item has this address.',
        missing:
          'This page shows an item that is not published, so visitors would not see the page either.',
      })[reason],
  ) {}

/** A domain could not be added or looked up. */
export class SiteDomainError extends createPlatformError({
  code: 'site_domain_failed',
  status: 422,
})
  .defineContext(
    z.object({ reason: z.enum(['invalid', 'ours', 'domains', 'checks']) }),
  )
  .implement(
    ({ reason }) =>
      ({
        invalid: 'Enter a domain you own, such as www.example.com.',
        ours: 'This domain belongs to Texivora. Use one you own.',
        domains:
          'This project has as many domains as it can. Remove one to add another.',
        checks:
          'Domains were checked too often in the last hour. Try again later.',
      })[reason],
  ) {}

/** A redirect could not be saved. */
export class SiteRedirectError extends createPlatformError({
  code: 'site_redirect_failed',
  status: 422,
})
  .defineContext(
    z.union([
      z.object({ reason: z.enum(['limit', 'loop']) }),
      z.object({ reason: z.literal('invalid'), problem: z.string() }),
    ]),
  )
  .implement((context) => {
    switch (context.reason) {
      case 'limit':
        return 'This site has as many redirects as it can. Remove one to add another.';
      case 'loop':
        return 'This would send visitors around in circles. Choose another new address.';
      case 'invalid':
        return context.problem;
    }
  }) {}

/** The project's variables were saved by someone else since they were loaded. */
export class VariablesConflictError extends createPlatformError({
  code: 'variables_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'The project’s variables changed. Reload them before saving again.',
  ) {}

/** The project's components were saved by someone else since they were loaded. */
export class ComponentsConflictError extends createPlatformError({
  code: 'components_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'The project’s components changed. Reload them before saving again.',
  ) {}

/** A page places a component its app does not have. */
export class ComponentUnavailableError extends createPlatformError({
  code: 'component_unavailable',
  status: 422,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'This page uses a component that is not available in its app. Add the app to the component or remove the copy.',
  ) {}

/** A variable's query does not pass the check against the project's collections. */
export class VariableQueryError extends createPlatformError({
  code: 'variable_query',
  status: 422,
})
  .defineContext(z.object({ variable: z.string(), problem: z.string() }))
  .implement(
    ({ variable, problem }) =>
      `The query of ${variable} cannot be saved: ${problem}`,
  ) {}

/** The pages an error is about, by name, to open and change. */
const affectedPages = z.object({ pages: z.array(z.string()).min(1) });

function pageList(pages: string[]) {
  return pages.join(', ');
}

/** A token the save would delete is still used by a page. */
export class ThemeTokenInUseError extends createPlatformError({
  code: 'theme_token_in_use',
  status: 409,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page still uses a token you deleted: ${pageList(pages)}. Change those pages first, then save the theme.`,
  ) {}

/** A page refers to a token the theme no longer has. */
export class ThemeTokenMissingError extends createPlatformError({
  code: 'theme_token_missing',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page uses a theme token that no longer exists: ${pageList(pages)}. Pick another token, then publish.`,
  ) {}

/** Something in the project still uses the image that someone is deleting. */
export class AssetInUseError extends createPlatformError({
  code: 'asset_in_use',
  status: 409,
})
  .defineContext(z.object({ places: z.array(z.string()).min(1) }))
  .implement(
    ({ places }) =>
      `This image is still used: ${places.join(', ')}. Choose another one there first, then delete it.`,
  ) {}

/** A plugin shows the image for a whole site, such as in browser tabs. */
export class SiteImageInUseError extends createPlatformError({
  code: 'site_image_in_use',
  status: 409,
})
  .defineContext(z.object({ plugin: z.string().min(1) }))
  .implement(
    ({ plugin }) =>
      `${plugin} still uses this image for a site. Choose another one there first, then delete the image.`,
  ) {}

/** A page shows an image the project's library no longer has. */
export class ImageMissingError extends createPlatformError({
  code: 'image_missing',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page shows an image that is no longer in the library: ${pageList(pages)}. Pick another image, then publish.`,
  ) {}

/** Pages or components still use the plugin being removed. */
export class PluginInUseError extends createPlatformError({
  code: 'plugin_in_use',
  status: 409,
})
  .defineContext(
    z.object({ pages: z.array(z.string()), components: z.array(z.string()) }),
  )
  .implement(({ pages, components }) => {
    const uses = [
      ...pages,
      ...components.map((name) => `the component ${name}`),
    ];

    return `It is still used: ${uses.join(', ')}. Change them there first, then remove it.`;
  }) {}

/** An agent wants to do by itself what it may only prepare. */
export class AgentAccessError extends createPlatformError({
  code: 'agent_access',
  status: 403,
})
  .defineContext(z.object({ access: agentAccess.exclude(['direct']) }))
  .implement(
    ({ access }) =>
      ({
        draft:
          'You can only make drafts in this project, so ask the person to do this in Texivora. How much agents do by themselves is up to them, in Texivora’s settings.',
        ask: 'The person decides what becomes of this draft, so give them the address in reviewAt. Only if they asked you to save it yourself, call this again with their words in `requested`.',
      })[access],
  ) {}

/** A plugin could not be added to a workspace or taken out of it. */
export class WorkspacePluginError extends createPlatformError({
  code: 'workspace_plugin_failed',
  status: 422,
})
  .defineContext(
    z.discriminatedUnion('reason', [
      z.object({
        reason: z.enum([
          'added',
          'limit',
          'icons',
          'incomplete',
          'changed',
          'owner',
          'size',
          'unreachable',
        ]),
      }),
      z.object({
        /** Whether they have it installed, or use it on their pages. */
        reason: z.enum(['used', 'shown']),
        projects: z.array(z.string()),
      }),
      z.object({
        reason: z.literal('icons_used'),
        icons: z.array(z.string()),
        projects: z.array(z.string()),
      }),
    ]),
  )
  .implement((context) => {
    switch (context.reason) {
      case 'added':
        return 'This workspace already has this plugin.';
      case 'limit':
        return 'A workspace can have up to 50 plugins of its own.';
      case 'icons':
        return 'Some of these icons have more than a drawing in them, or a name that cannot be used.';
      case 'incomplete':
        return 'Some of its icons are missing. Add it again.';
      case 'changed':
        return 'This plugin was changed in the meantime. Reload the page and try again.';
      case 'owner':
        return 'Only the owner of the workspace can add a plugin that it does not have yet.';
      case 'size':
        return 'This icon pack is too large to be added this way. The owner of the workspace can add it under Plugins in Studio.';
      case 'unreachable':
        return 'This plugin could not be copied from where it is published. Try again.';
      case 'icons_used':
        return `Pages or components of ${context.projects.join(', ')} still show icons you removed: ${context.icons.join(', ')}. Change them there first.`;
      case 'used':
        return `Projects still have it: ${context.projects.join(', ')}. Remove it there first.`;
      case 'shown':
        return `Pages or components of ${context.projects.join(', ')} still use it. Change them there first, then remove it.`;
    }
  }) {}

/** A change to an element that the person has to leave as it is. */
export class ElementLimitedError extends createPlatformError({
  code: 'element_limited',
  status: 409,
})
  .defineContext(z.object({ name: z.string() }))
  .implement(
    ({ name }) =>
      `The owner of this workspace locked “${name}”, and this would change it.`,
  ) {}

/** A page can't be saved without what someone can't see of it. */
export class HiddenContentError extends createPlatformError({
  code: 'hidden_content',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'Something that you can’t see is inside what you deleted or replaced, so that has to stay. Undo it to save the page.',
  ) {}

/** A plugin refused something, and says why to who asked for it. */
export class PluginRefusedError extends createPlatformError({
  code: 'plugin_refused',
  status: 422,
})
  .defineContext(z.object({ reason: z.string() }))
  .implement(({ reason }) => reason) {}

/** A page shows an icon that no pack installed in the project has. */
export class IconMissingError extends createPlatformError({
  code: 'icon_missing',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page shows an icon whose pack is not installed: ${pageList(pages)}. Install the pack or pick another icon, then publish.`,
  ) {}

/** A page has an element with an action of a plugin that is not there. */
export class PluginActionMissingError extends createPlatformError({
  code: 'plugin_action_missing',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page has an element with an action of a plugin that is not installed: ${pageList(pages)}. Install the plugin or choose another action, then publish.`,
  ) {}

/**
 * A page has an element that no plugin draws, or not with what it was given,
 * or a value that no plugin gives.
 */
export class PluginElementMissingError extends createPlatformError({
  code: 'plugin_element_missing',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page has an element or a value of a plugin that is missing or not set up: ${pageList(pages)}. Change or remove it, then publish.`,
  ) {}

/**
 * A plugin draws data or gives a value on a page that is made when it is
 * visited. Sites run no plugins, so what they give has to be known before.
 */
export class PluginElementVisitError extends createPlatformError({
  code: 'plugin_element_visit',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `Plugins can’t work with data on a page that depends on its address or on the time: ${pageList(pages)}. Use fixed values instead of what they show or decide there, then publish.`,
  ) {}

/**
 * Nothing can tell whether an element of a page shows, such as when its data
 * is never read. Publishing it could show what should be hidden.
 */
export class VisibilityUnknownError extends createPlatformError({
  code: 'visibility_unknown',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `Nothing can tell whether an element should show: ${pageList(pages)}. Change what decides that, then publish.`,
  ) {}

/** A page shows or checks a value its variable does not return. */
export class PageDataBrokenError extends createPlatformError({
  code: 'page_data_broken',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page uses data it can no longer read: ${pageList(pages)}. Link it to another value, then publish.`,
  ) {}

/** A page's lists draw more elements than a published page may have. */
export class PageDataLimitError extends createPlatformError({
  code: 'page_data_limit',
  status: 422,
})
  .defineContext(affectedPages)
  .implement(
    ({ pages }) =>
      `A page shows too much data at once: ${pageList(pages)}. Limit how many rows its query returns, then publish.`,
  ) {}

/** A variable's query could not give a published page its data. */
export class PublishedDataError extends createPlatformError({
  code: 'published_data',
  status: 422,
})
  .defineContext(z.object({ variable: z.string(), problem: z.string() }))
  .implement(
    ({ variable, problem }) =>
      `The data of ${variable} could not be published: ${problem}`,
  ) {}

/** An earlier release shows collections the project no longer has. */
export class ReleaseCollectionMissingError extends createPlatformError({
  code: 'release_collection_missing',
  status: 409,
})
  .defineContext(z.object({ collections: z.array(z.string()).min(1) }))
  .implement(
    ({ collections }) =>
      `This release shows items of a collection that was deleted: ${collections.join(', ')}. It cannot go live without it.`,
  ) {}

/** A project holds a bounded number of images. */
export class AssetLimitError extends createPlatformError({
  code: 'asset_limit',
  status: 409,
})
  .defineContext(z.object({ limit: z.number() }))
  .implement(
    ({ limit }) =>
      `This project already has ${limit} images. Delete some before uploading more.`,
  ) {}

/** Another collection of the project already uses the requested address. */
export class CollectionSlugTakenError extends createPlatformError({
  code: 'collection_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'Another collection already uses that address. Choose another one.',
  ) {}

/** Another item of the collection already uses the requested address. */
export class ItemSlugTakenError extends createPlatformError({
  code: 'item_slug_taken',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(
    () => 'Another item already uses that address. Choose another one.',
  ) {}

/** A collection changed while it was being changed. */
export class CollectionConflictError extends createPlatformError({
  code: 'collection_conflict',
  status: 409,
})
  .defineContext(z.undefined())
  .implement(() => 'This changed. Reload it before saving again.') {}

/** A project holds a bounded number of collections, and a collection of items. */
export class CollectionLimitError extends createPlatformError({
  code: 'collection_limit',
  status: 409,
})
  .defineContext(
    z.object({ limit: z.number(), of: z.enum(['collections', 'items']) }),
  )
  .implement(({ limit, of }) =>
    of === 'collections'
      ? `This project already has ${limit} collections. Delete one before adding another.`
      : `This collection already has ${limit} items. Delete some before adding more.`,
  ) {}

/** An item cannot be published while required fields are empty. */
export class ItemIncompleteError extends createPlatformError({
  code: 'item_incomplete',
  status: 422,
})
  .defineContext(z.object({ fields: z.array(z.string()) }))
  .implement(
    ({ fields }) => `Fill in ${fields.join(', ')} before publishing this item.`,
  ) {}

/**
 * An item shows an image, links to a page or points at an item the project
 * no longer has.
 */
export class ItemReferenceMissingError extends createPlatformError({
  code: 'item_reference_missing',
  status: 422,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'This item shows an image, links to a page or points at an item that is no longer in the project. Choose another one.',
  ) {}

/** A reference field points at a collection the project no longer has. */
export class FieldCollectionMissingError extends createPlatformError({
  code: 'field_collection_missing',
  status: 422,
})
  .defineContext(z.undefined())
  .implement(
    () =>
      'A reference field points at a collection that is no longer in the project. Choose another one.',
  ) {}

/** Other collections' reference fields point at a collection being deleted. */
export class CollectionInUseError extends createPlatformError({
  code: 'collection_in_use',
  status: 409,
})
  .defineContext(z.object({ collections: z.array(z.string()) }))
  .implement(
    ({ collections }) =>
      `Reference fields of ${collections.join(', ')} point at this collection. Remove or change them first, then delete it.`,
  ) {}

/** AI sample generation never falls back silently or stores an invalid reply. */
export class SampleGenerationError extends createPlatformError({
  code: 'sample_generation_failed',
  status: 503,
})
  .defineContext(z.object({ reason: z.enum(['configuration', 'response']) }))
  .implement(({ reason }) =>
    reason === 'configuration'
      ? 'AI generation is unavailable. You can use basic samples in the meantime.'
      : 'AI generation could not create valid samples. Try again or choose basic samples. No items were added.',
  ) {}
