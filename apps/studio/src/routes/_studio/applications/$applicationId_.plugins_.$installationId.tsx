import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowLeft } from 'lucide-react';
import { z } from 'zod';
import { ApplicationsLayout } from '../-layout';
import { NoteForm } from './-plugins/note-form';
import { notesQueryOptions, pluginQueryOptions } from './-plugins/queries';
import { PluginUnavailable } from './-plugins/unavailable';

const searchSchema = z.object({
  cursor: z.string().max(1000).optional().catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/applications/$applicationId_/plugins_/$installationId',
)({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ cursor: search.cursor }),
  loader: async ({ context, params, deps }) => {
    const plugins = await context.queryClient.query(
      pluginQueryOptions(params.applicationId),
    );
    const installation = plugins.installed.find(
      (item) => item.id === params.installationId,
    );

    if (!installation?.canRead) {
      throw new Error('Plugin unavailable.');
    }

    const notes = await context.queryClient.query(
      notesQueryOptions(
        params.applicationId,
        params.installationId,
        deps.cursor,
      ),
    );

    return { plugins, notes };
  },
  staleTime: 0,
  errorComponent: PluginUnavailable,
  component: NotesPage,
});

function NotesPage() {
  const { applicationId, installationId } = Route.useParams();
  const { cursor } = Route.useSearch();
  const initial = Route.useLoaderData();
  const plugins = useQuery({
    ...pluginQueryOptions(applicationId),
    initialData: initial.plugins,
  });
  const notes = useQuery({
    ...notesQueryOptions(applicationId, installationId, cursor),
    initialData: initial.notes,
  });
  const installation = plugins.data.installed.find(
    (item) => item.id === installationId,
  );

  if (plugins.isError || notes.isError || !installation?.canRead) {
    return <PluginUnavailable />;
  }

  return (
    <ApplicationsLayout.Detail
      title='Notes'
      description={plugins.data.application.name}
      actions={
        <Button variant='outline' asChild>
          <Link
            to='/applications/$applicationId/plugins'
            params={{ applicationId }}
            aria-label='Back to plugins'
          >
            <ArrowLeft />
            <span className='hidden sm:inline'>Back to plugins</span>
          </Link>
        </Button>
      }
    >
      <div className='max-w-3xl space-y-6'>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='secondary'>
            Installed · Version {installation.version}
          </Badge>
          {!installation.canWrite && <Badge variant='outline'>Read only</Badge>}
        </div>
        {installation.canWrite && (
          <Card>
            <CardHeader>
              <CardTitle>New note</CardTitle>
            </CardHeader>
            <CardContent>
              <NoteForm
                applicationId={applicationId}
                installationId={installationId}
              />
            </CardContent>
          </Card>
        )}
        <section aria-labelledby='saved-notes' className='space-y-4'>
          <h2 id='saved-notes' className='text-lg font-semibold'>
            Saved notes
          </h2>
          {notes.data.items.length === 0 && (
            <p className='text-muted-foreground'>No notes yet.</p>
          )}
          {notes.data.items.map((note) => (
            <Card key={note.id}>
              <CardHeader>
                <CardTitle className='break-words'>{note.title}</CardTitle>
                <p className='text-xs text-muted-foreground'>
                  Revision {note.revision}
                </p>
              </CardHeader>
              <CardContent>
                {installation.canWrite ? (
                  <NoteForm
                    applicationId={applicationId}
                    installationId={installationId}
                    note={note}
                  />
                ) : (
                  <p className='whitespace-pre-wrap break-words'>
                    {note.body || 'Empty note'}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
        <nav aria-label='Notes pagination' className='flex gap-2'>
          {cursor && (
            <Button variant='outline' asChild>
              <Link
                to='/applications/$applicationId/plugins/$installationId'
                params={{ applicationId, installationId }}
                search={{}}
              >
                First page
              </Link>
            </Button>
          )}
          {notes.data.nextCursor && (
            <Button variant='outline' asChild>
              <Link
                to='/applications/$applicationId/plugins/$installationId'
                params={{ applicationId, installationId }}
                search={{ cursor: notes.data.nextCursor }}
              >
                Next page
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </ApplicationsLayout.Detail>
  );
}
