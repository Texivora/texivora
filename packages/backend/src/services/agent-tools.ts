import { createHash } from 'node:crypto';
import {
  type AgentTool,
  agentTool,
  chosenFrom as chosenFromSchema,
  core,
  type ToolParts,
  type ToolStep,
  type ToolValue,
  toolFileTypes,
  toolNameOf,
  toolSteps,
  type WaitingCall,
} from '@texivora/core-plugin';
import { decidesAccess, givesTools } from '@texivora/core-plugin/features';
import {
  auditEvents,
  applications as projects,
  user,
  waitingToolCalls,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError, PluginRefusedError } from '@texivora/kernel';
import { contributionsTo, file } from '@texivora/plugin-sdk';
import { signJWT, verifyJWT } from 'better-auth/crypto';
import { and, asc, desc, eq, gt, lte, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Cause, Context, Effect, Exit, Layer, Result } from 'effect';
import { z } from 'zod';
import { findApprovedAgent } from '../agents/approved';
import { findConnected, findConnection } from '../agents/connections';
import { Config } from '../config/config';
import { DatabaseError } from '../errors';
import { allowsToolFile } from '../media/tool-files';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import { holdCommits } from './held-commits';
import { type IncludedServer, IncludedServers } from './included-servers';
import { isInProject } from './ownership';
import { shownInput, wordsOf } from './plugin-input';
import {
  describeSchema,
  type JsonSchema,
  listOffers,
  offeredBy,
} from './plugin-offers';
import { askPlugin, installedIn } from './plugin-questions';
import { PluginServers } from './plugin-servers';
import { Storage } from './storage';

/** How long an agent can upload files with one pass, in seconds. */
const passLifetime = 15 * 60;
/** The name of the tool that lets agents upload files. */
export const uploadToolName = 'prepare_upload';

/** How long something waits for someone, and how much can in one project. */
const waitsFor = 7 * 24 * 60 * 60 * 1000;
const maximumWaiting = 50;
/** The longest that an agent can give a tool which waits, as JSON. */
const maximumInput = 100_000;
const outdated =
  'This tool was changed or turned off since. Discard this, and ask the agent again.';

const uploadSelection = z.object({
  toolId: z.string(),
  value: z.string(),
  allowedFiles: z.array(z.string()),
});
type UploadSelection = z.infer<typeof uploadSelection>;

/** What an upload pass is for: one connection's files for one tool input. */
const passClaims = z.object({
  projectId: z.string(),
  plugin: z.string(),
  action: z.string(),
  userId: z.string(),
  connection: z.string(),
  selection: uploadSelection.optional(),
});

const objectSchema = z.object({
  properties: z.record(z.string(), z.record(z.string(), z.unknown())),
  required: z.array(z.string()).default([]),
});
const fileSchema = JSON.stringify(describeSchema(file(), 'input'));
const givenSchema = z.record(z.string(), z.unknown());
const rowsSchema = z.array(givenSchema);

function isFileSchema(schema: JsonSchema | undefined) {
  return JSON.stringify(schema) === fileSchema;
}

/** The ID of a file that an agent gave, which could be anything. */
function fileIn(value: unknown) {
  return file().safeParse(value).data;
}

type Part = ToolParts['plugins'][number]['parts'][number];
type OfferedPart = Part & { pluginId: string };
type DescribedStep = ToolStep & {
  label: string;
  takesInput: boolean;
  /** The JSON Schema of each value that it can take. */
  schema: Record<string, JsonSchema>;
};
type FileInput = Pick<ToolStep, 'pluginId' | 'name'> & {
  allowedFiles: string[];
};
type DescribedTool = {
  id: string;
  /** What agents call it. */
  name: string;
  title: string;
  description: string;
  input: JsonSchema;
  /** The values that are files, with the action that each is for. */
  files: Record<string, FileInput>;
  isReadOnly: boolean;
  /** Whether someone has to accept what it does. */
  waits: boolean;
  /** Where in the project someone does that. */
  screen: string;
  steps: readonly DescribedStep[];
  /** Tells whether it still does the same. */
  digest: string;
};
type ListedTool = AgentTool & Pick<DescribedTool, 'screen'>;

/**
 * Whether tools can use a plugin. Agents never decide who can do what, or which
 * tools they have.
 */
function isForTools({ plugin }: IncludedServer) {
  return !decidesAccess(plugin) && !givesTools(plugin);
}

/** What a step can fill in, or nothing if its schema has no fields to fill. */
function fieldsOf({ input }: Part) {
  if (!input) {
    return { properties: {}, required: [] };
  }

  // One that refers to a part of itself makes no sense inside of another.
  return JSON.stringify(input).includes('"$ref"')
    ? undefined
    : objectSchema.safeParse(input).data;
}

/** Without what only Studio reads. */
function shownToAgents(
  { chosenFrom: _, ...schema }: JsonSchema,
  description: string | undefined,
) {
  return { ...schema, ...(description && { description }) };
}

/** A tool as agents see it, or nothing if this person can't do all of it. */
function describeTool(
  { id, title, description, steps, waits, screen }: ListedTool,
  parts: readonly OfferedPart[],
): Omit<DescribedTool, 'name'> | undefined {
  const properties = new Map<string, JsonSchema>();
  const kinds = new Map<string, string>();
  const required = new Set<string>();
  const files = new Map<string, FileInput>();
  const described: DescribedStep[] = [];

  // Only this one can't be used until someone changes it.
  if (!toolSteps.safeParse(steps).success) {
    return undefined;
  }

  for (const step of steps) {
    const part = parts.find(
      ({ pluginId, kind, name }) =>
        pluginId === step.pluginId && kind === step.kind && name === step.name,
    );
    const fields = part && fieldsOf(part);

    if (
      !part ||
      !fields ||
      fields.required.some((field) => !step.values[field])
    ) {
      return undefined;
    }

    for (const [field, value] of Object.entries(step.values)) {
      const schema = fields.properties[field];

      if (
        !schema ||
        (value.from === 'step' &&
          !described.some(({ id }) => id === value.step))
      ) {
        return undefined;
      }

      if (value.from !== 'agent') {
        continue;
      }

      // The same value can't be a text in one place and a file in another.
      const { title: _, description: __, ...rest } = schema;
      const kind = JSON.stringify(rest);

      if ((kinds.get(value.name) ?? kind) !== kind) {
        return undefined;
      }

      if (!kinds.has(value.name)) {
        const allowedFiles = toolFileTypes(value.allowedFiles);
        const isFile = isFileSchema(schema);

        if (!isFile && allowedFiles.length > 0) {
          return undefined;
        }

        kinds.set(value.name, kind);
        const description = allowedFiles.length
          ? `${value.description ?? ''} Allowed files: ${allowedFiles.join(', ')}. Upload through prepare_upload for this input.`.trim()
          : value.description;
        properties.set(value.name, shownToAgents(schema, description));

        if (isFile) {
          files.set(value.name, {
            pluginId: step.pluginId,
            name: step.name,
            allowedFiles,
          });
        }
      }

      if (fields.required.includes(field)) {
        required.add(value.name);
      }
    }

    described.push({
      ...step,
      label: part.label,
      takesInput: part.input !== undefined,
      schema: fields.properties,
    });
  }

  const isReadOnly = steps.every(({ kind }) => kind === 'query');

  return {
    id,
    title,
    description,
    input: {
      type: 'object',
      properties: Object.fromEntries(properties),
      required: [...required],
      additionalProperties: false,
    },
    files: Object.fromEntries(files),
    isReadOnly,
    waits: waits && !isReadOnly,
    screen,
    steps: described,
    digest: digestOf(steps),
  };
}

/** What agents call a tool, which has no plain letters in some languages. */
function toolName({ id, title }: AgentTool, taken: ReadonlySet<string>) {
  const plain = toolNameOf(title) || `tool_${toolNameOf(id).slice(0, 8)}`;

  for (let count = 1; ; count += 1) {
    const name = count === 1 ? plain : `${plain}_${count}`;

    if (!taken.has(name)) {
      return name;
    }
  }
}

function refuse(reason: string) {
  return Effect.fail(new PluginRefusedError({ reason }));
}

/** What an agent gave for a value, which can be nothing. */
function givenFor(input: Record<string, unknown>, name: string) {
  return Object.hasOwn(input, name) ? input[name] : undefined;
}

/** What steps gave, by their IDs. */
type Outputs = ReadonlyMap<string, unknown>;

/** What a step gets for one of its values, which can be nothing. */
function valueOf(
  value: ToolValue,
  input: Record<string, unknown>,
  outputs: Outputs,
) {
  switch (value.from) {
    case 'fixed':
      return value.value;
    case 'agent':
      return givenFor(input, value.name);

    case 'step': {
      const output = outputs.get(value.step);

      return value.field === undefined
        ? output
        : givenSchema.safeParse(output).data?.[value.field];
    }
  }
}

/** What a step gets, as far as that is known. */
function knownValues(
  { values }: Pick<ToolStep, 'values'>,
  input: Record<string, unknown>,
  outputs: Outputs = new Map(),
) {
  return Object.entries(values).flatMap(([field, value]) => {
    const known = valueOf(value, input, outputs);

    return known === undefined ? [] : [[field, known] as const];
  });
}

/** What a step asks its plugin for. */
function requestOf(
  step: DescribedStep,
  input: Record<string, unknown>,
  outputs: Outputs,
) {
  return {
    kind: step.kind,
    name: step.name,
    input: step.takesInput
      ? Object.fromEntries(knownValues(step, input, outputs))
      : undefined,
  };
}

function digestOf(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** Upload evidence expires with the temporary upload it came from. */
function toolFileKey(
  projectId: string,
  selection: UploadSelection,
  file: string,
) {
  const scope = digestOf([
    selection.toolId,
    selection.value,
    selection.allowedFiles,
  ]);

  return `uploads/tool-files/${projectId}/${scope}/${file}`;
}

/** Why a step was not done, for the agent and whoever it works for. */
function reasonOf(error: unknown) {
  if (error instanceof AccessDeniedError) {
    return 'you are not allowed to do this.';
  }

  return error instanceof PluginRefusedError
    ? error.message
    : 'it did not work with these values.';
}

/**
 * The tools that a project gives agents. Plugins say which there are, and each
 * uses queries and actions of others the way people do, with the permissions
 * of the person whose agent it is.
 */
const makeAgentTools = Effect.gen(function* () {
  const applications = yield* Applications;
  const checkpoint = yield* Checkpoint;
  const database = yield* Database;
  const execution = yield* Execution;
  const pluginServers = yield* PluginServers;
  const storage = yield* Storage;
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = yield* Config;
  const all = yield* IncludedServers;
  const giving = all.filter(({ plugin }) => givesTools(plugin));
  const servers = all.filter(isForTools);
  // Not the secret itself, so that nothing else it signs passes for a pass.
  const passSecret = `agent-uploads:${BETTER_AUTH_SECRET}`;
  const { origin } = new URL(BETTER_AUTH_URL);
  const { db } = database;

  /** What tools can be made of, for this person. */
  const listParts = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'workspace.viewProject');
    const offers = yield* listOffers(
      { database, checkpoint, servers },
      projectId,
    );

    return {
      address: `${origin}/tools/${projectId}`,
      plugins: offers
        .map(({ server, offers: parts }) => ({
          id: server.id,
          name: server.plugin.name,
          parts: parts.filter((part) => fieldsOf(part)),
        }))
        .filter(({ parts }) => parts.length > 0),
    } satisfies ToolParts;
  });

  /** The tools as their plugins have them. */
  const ask = Effect.fnUntraced(function* (projectId: string) {
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'workspace.viewProject',
    );
    const actor = yield* Actor;
    const installed = yield* installedIn(database, giving, projectId);
    const answers = yield* Effect.tryPromise({
      try: () =>
        Promise.all(
          installed.flatMap(({ server, installationId }) =>
            contributionsTo(server.plugin, core, 'agentTools').map(
              async ({ value }) => {
                const tools = agentTool.array().parse(
                  await askPlugin(database, server, {
                    answeredBy: value.lists,
                    input: undefined,
                    scope: {
                      workspaceId,
                      applicationId: projectId,
                      installationId,
                    },
                    actorId: actor.id,
                    executionId: execution.id,
                  }),
                );

                return tools.map(
                  (tool): ListedTool => ({
                    ...tool,
                    screen: value.screen,
                  }),
                );
              },
            ),
          ),
        ),
      catch: (cause) => new DatabaseError(undefined, { cause }),
    });

    return answers.flat();
  });

  /** The tools that this person's agents can use in a project. */
  const list = Effect.fnUntraced(function* (projectId: string) {
    const tools = yield* ask(projectId);

    if (tools.length === 0) {
      return [];
    }

    const { plugins } = yield* listParts(projectId);
    const parts = plugins.flatMap(({ id: pluginId, parts: own }) =>
      own.map((part): OfferedPart => ({ ...part, pluginId })),
    );
    const taken = new Set([uploadToolName]);

    return tools.flatMap((tool): DescribedTool[] => {
      // Named first, so that a name does not depend on who asks.
      const name = toolName(tool, taken);
      taken.add(name);
      const described = describeTool(tool, parts);

      return described ? [{ name, ...described }] : [];
    });
  });

  const find = Effect.fnUntraced(function* (projectId: string, name: string) {
    const tool = (yield* list(projectId)).find((item) => item.name === name);

    return tool ?? (yield* refuse('The project has no such tool.'));
  });

  /** A restricted input takes only uploads checked for its current rules. */
  const requireAllowedFiles = Effect.fnUntraced(function* (
    projectId: string,
    tool: DescribedTool,
    input: Record<string, unknown>,
  ) {
    for (const [value, { allowedFiles }] of Object.entries(tool.files)) {
      const given = givenFor(input, value);

      if (allowedFiles.length === 0 || given === undefined) {
        continue;
      }

      const file = fileIn(given);
      const selection = { toolId: tool.id, value, allowedFiles };

      if (
        !file ||
        !(yield* storage.exists(toolFileKey(projectId, selection, file)))
      ) {
        return yield* refuse(
          `Upload “${value}” again with prepare_upload for this tool. Allowed files: ${allowedFiles.join(', ')}.`,
        );
      }
    }
  });

  /**
   * What the steps that look something up give now. They come before all that
   * change something.
   */
  const lookUp = Effect.fnUntraced(function* (
    projectId: string,
    { steps }: Pick<DescribedTool, 'steps'>,
    input: Record<string, unknown>,
  ) {
    const outputs = new Map<string, unknown>();

    for (const step of steps.filter(({ kind }) => kind === 'query')) {
      outputs.set(
        step.id,
        yield* pluginServers
          .run(projectId, step.pluginId, requestOf(step, input, outputs))
          .pipe(
            Effect.catch((error) =>
              refuse(`“${step.label}” fails now: ${reasonOf(error)}`),
            ),
          ),
      );
    }

    return {
      outputs,
      /** Tells whether the other steps would still get the same. */
      seen: digestOf(
        steps.map(({ values }) =>
          Object.values(values).map((value) =>
            value.from === 'step' && outputs.has(value.step)
              ? (valueOf(value, input, outputs) ?? null)
              : null,
          ),
        ),
      ),
    };
  });

  /**
   * A file belongs to one plugin. The one of this step gets those that the agent
   * uploaded for another, or that an earlier step of another gives.
   */
  const passFiles = Effect.fnUntraced(function* (
    projectId: string,
    { files, steps }: Pick<DescribedTool, 'files' | 'steps'>,
    step: DescribedStep,
    input: Record<string, unknown>,
    outputs: Outputs = new Map(),
  ) {
    for (const [field, value] of Object.entries(step.values)) {
      const from =
        value.from === 'agent'
          ? files[value.name]?.pluginId
          : steps.find(({ id }) => value.from === 'step' && id === value.step)
              ?.pluginId;
      const id = isFileSchema(step.schema[field])
        ? fileIn(valueOf(value, input, outputs))
        : undefined;

      if (id && from && from !== step.pluginId) {
        yield* pluginServers.passFile(projectId, {
          from,
          to: step.pluginId,
          id,
        });
      }
    }
  });

  /**
   * Does each step of a tool, one after the other. What they change is saved
   * together at the end, so a step that fails leaves everything as it was.
   */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    tool: Pick<DescribedTool, 'files' | 'steps'>,
    input: Record<string, unknown>,
    accepted?: {
      /** What was looked up for whoever accepted it. It is not looked up again. */
      outputs: Outputs;
      /** What else is saved with it, if that is still true. */
      also: { authorized: SQL; after: readonly BatchItem<'sqlite'>[] };
    },
  ) {
    const { steps } = tool;
    const actor = yield* Actor;
    const holding = holdCommits(database);
    const started: {
      step: DescribedStep;
      running: Promise<Exit.Exit<unknown, unknown>>;
      exit?: Exit.Exit<unknown, unknown>;
    }[] = [];
    const outputs = new Map(accepted?.outputs);

    const stop = Effect.fnUntraced(function* (
      { label }: DescribedStep,
      why: string,
    ) {
      holding.drop(new AccessDeniedError(undefined));
      yield* Effect.promise(() =>
        Promise.all(started.map(({ running }) => running)),
      );

      return yield* refuse(`“${label}” failed: ${why} Nothing was changed.`);
    });

    for (const step of steps.filter(({ id }) => !outputs.has(id))) {
      const early = Object.values(step.values).some(
        (value) => value.from === 'step' && !outputs.has(value.step),
      );

      if (early) {
        return yield* stop(
          step,
          'it uses what an earlier step only gives once everything is saved.',
        );
      }

      const passed = yield* Effect.exit(
        passFiles(projectId, tool, step, input, outputs),
      );

      if (Exit.isFailure(passed)) {
        return yield* stop(step, reasonOf(Cause.squash(passed.cause)));
      }

      const isHeld = holding.nextHeld();
      const running = Effect.runPromiseExit(
        pluginServers
          .run(
            projectId,
            step.pluginId,
            requestOf(step, input, outputs),
            holding,
          )
          .pipe(Effect.provideService(Actor, actor)),
      );
      const current: (typeof started)[number] = { step, running };
      started.push(current);
      yield* Effect.promise(() =>
        Promise.race([
          running.then((exit) => {
            current.exit = exit;

            if (Exit.isSuccess(exit)) {
              outputs.set(step.id, exit.value);
            }
          }),
          isHeld,
        ]),
      );

      if (current.exit && Exit.isFailure(current.exit)) {
        return yield* stop(step, reasonOf(Cause.squash(current.exit.cause)));
      }
    }

    const saved = yield* Effect.exit(holding.save(accepted?.also));
    const exits = yield* Effect.promise(() =>
      Promise.all(started.map(({ running }) => running)),
    );

    if (Exit.isFailure(saved)) {
      const error = Cause.squash(saved.cause);

      return yield* refuse(
        error instanceof PluginRefusedError
          ? `${error.message} Nothing was changed.`
          : 'This could not be saved, as something it uses changed meanwhile. Nothing was changed.',
      );
    }

    const failed = exits.findIndex(Exit.isFailure);

    if (failed >= 0) {
      return yield* refuse(
        `“${started[failed]!.step.label}” was not finished after it was saved. Look at what is there before you try again.`,
      );
    }

    const last = exits.at(-1);

    return {
      done: steps
        .filter(({ kind }) => kind === 'action')
        .map(({ label }) => label),
      result: last && Exit.isSuccess(last) ? last.value : undefined,
      steps: steps.map(({ pluginId, kind }) => ({ pluginId, kind })),
    };
  });

  /** Says what does not fit already now, as nobody could accept that later. */
  const requireFitting = Effect.fnUntraced(function* (
    { steps }: DescribedTool,
    input: Record<string, unknown>,
  ) {
    for (const step of steps) {
      const server = servers.find(({ id }) => id === step.pluginId);
      const offered =
        server &&
        offeredBy(server, step.kind).find(([key]) => key === step.name)?.[1];
      const isKnown = Object.values(step.values).every(
        ({ from }) => from !== 'step',
      );

      if (!offered?.input || !isKnown) {
        continue;
      }

      const { input: schema } = offered;
      const checked = yield* Effect.promise(async () =>
        schema['~standard'].validate(
          Object.fromEntries(knownValues(step, input)),
        ),
      );

      if (checked.issues) {
        return yield* refuse(
          `“${step.label}” can’t be done with these values: ${checked.issues[0]?.message}`,
        );
      }
    }
  });

  const audit = Effect.fnUntraced(function* (
    projectId: string,
    operation: `agent_tool.${'asked' | 'accepted' | 'discarded'}`,
  ) {
    const actor = yield* Actor;
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'workspace.viewProject',
    );

    return db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId: actor.id,
      workspaceId,
      applicationId: projectId,
      operation,
      executionId: execution.id,
      agentId: execution.agent?.id,
    });
  });

  const inTime = () =>
    gt(waitingToolCalls.createdAt, new Date(Date.now() - waitsFor));

  /** Keeps what an agent wants to do until someone accepts it. */
  const hold = Effect.fnUntraced(function* (
    projectId: string,
    tool: DescribedTool,
    input: Record<string, unknown>,
  ) {
    const actor = yield* Actor;
    const { agent } = execution;

    if (!agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    yield* requireFitting(tool, input);
    const given = JSON.stringify(input);

    if (given.length > maximumInput) {
      return yield* refuse('This is too long to wait for someone.');
    }

    // Whoever decides can only open the files of some plugins.
    for (const step of tool.steps) {
      yield* passFiles(projectId, tool, step, input);
    }

    const waiting = yield* database.query(() =>
      db.$count(
        waitingToolCalls,
        and(eq(waitingToolCalls.applicationId, projectId), inTime()),
      ),
    );

    if (waiting >= maximumWaiting) {
      return yield* refuse(
        'Too much waits for someone in this project already. Ask them to look at it first.',
      );
    }

    yield* database.commit(isInProject(actor.id, projectId), [
      db.insert(waitingToolCalls).values({
        id: crypto.randomUUID(),
        applicationId: projectId,
        ownerId: actor.id,
        agentId: agent.id,
        toolId: tool.id,
        title: tool.title,
        steps: tool.digest,
        input: given,
        screen: tool.screen,
        createdAt: new Date(),
      }),
      yield* audit(projectId, 'agent_tool.asked'),
    ]);

    return {
      waits: `Nothing is changed yet. It waits until someone accepts it at ${origin}/projects/${projectId}/${tool.screen}. Tell your person that, and give them the link.`,
      steps: [],
    };
  });

  /** Uses a tool for an agent, or asks its person first. */
  const call = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
    input: Record<string, unknown>,
  ) {
    const tool = yield* find(projectId, name);

    yield* requireAllowedFiles(projectId, tool, input);

    return yield* tool.waits
      ? hold(projectId, tool, input)
      : run(projectId, tool, input);
  });

  /**
   * What waits in a project, with its tool, for those who can use that. Without
   * the tool it is only for the person whose agent asked, to discard it.
   */
  const readWaiting = Effect.fnUntraced(function* (
    projectId: string,
    id?: string,
  ) {
    const actor = yield* Actor;
    const tools = yield* list(projectId);
    const rows = yield* database.query(() =>
      db
        .select({ call: waitingToolCalls, person: user.name })
        .from(waitingToolCalls)
        .innerJoin(user, eq(user.id, waitingToolCalls.ownerId))
        .where(
          and(
            eq(waitingToolCalls.applicationId, projectId),
            inTime(),
            id === undefined ? undefined : eq(waitingToolCalls.id, id),
          ),
        )
        .orderBy(asc(waitingToolCalls.createdAt), asc(waitingToolCalls.id)),
    );

    return rows.flatMap(({ call: { input, ...row }, person }) => {
      const tool = tools.find((item) => item.id === row.toolId);

      return tool || row.ownerId === actor.id
        ? [
            {
              ...row,
              person,
              // One that does something else now is not what the agent used.
              tool: tool?.digest === row.steps ? tool : undefined,
              input: givenSchema.parse(JSON.parse(input)),
            },
          ]
        : [];
    });
  });

  /** The names of what steps use, such as files, by their IDs. */
  const readNames = Effect.fnUntraced(function* (
    projectId: string,
    steps: readonly DescribedStep[],
  ) {
    const names = new Map<string, Map<string, string>>();

    for (const { pluginId, schema } of steps) {
      for (const { chosenFrom } of Object.values(schema)) {
        const from = chosenFromSchema.safeParse(chosenFrom).data;
        const key = JSON.stringify([pluginId, from]);

        if (!from || names.has(key)) {
          continue;
        }

        const found = yield* pluginServers
          .run(projectId, pluginId, { kind: 'query', name: from.query })
          // Its ID says less, and is still right.
          .pipe(Effect.orElseSucceed(() => []));
        names.set(
          key,
          new Map(
            (rowsSchema.safeParse(found).data ?? []).map((row) => [
              String(row[from.value]),
              String(row[from.label]),
            ]),
          ),
        );
      }
    }

    return new Map([...names.values()].flatMap((found) => [...found]));
  });

  /** What waits in a project, in words for the person who decides. */
  const listWaiting = Effect.fnUntraced(function* (projectId: string) {
    const waiting = yield* Effect.forEach(
      yield* readWaiting(projectId),
      ({ tool, input, ...row }) =>
        Effect.gen(function* () {
          const found = tool
            ? yield* Effect.result(lookUp(projectId, tool, input))
            : Result.fail(new PluginRefusedError({ reason: outdated }));

          return { ...row, input, steps: tool?.steps ?? [], found };
        }),
    );
    const names = yield* readNames(
      projectId,
      waiting.flatMap(({ steps }) => steps),
    );

    return waiting.map(
      ({
        id,
        title,
        agentId,
        person,
        createdAt,
        steps,
        input,
        found,
      }): WaitingCall => ({
        id,
        title,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        person,
        askedAt: createdAt.getTime(),
        ...(Result.isSuccess(found)
          ? { seen: found.success.seen }
          : { problem: found.failure.message }),
        steps: steps.map(({ label, pluginId, schema, values }) => {
          const outputs = Result.isSuccess(found)
            ? found.success.outputs
            : new Map<string, unknown>();
          const known = knownValues({ values }, input, outputs);
          // The file it replaces says what kind of file the new one is.
          const fileName = known
            .map(([, value]) => names.get(String(value)))
            .find((name) => name?.includes('.'));

          return {
            label,
            values: [
              ...known.flatMap(([field, value]) =>
                isFileSchema(schema[field]) && typeof value === 'string'
                  ? [
                      {
                        label: wordsOf(field),
                        value: fileName ?? 'file',
                        ...(servers.find(({ id }) => id === pluginId)
                          ?.filesNeed && {
                          address: `/api/projects/${projectId}/plugin-files/${pluginId}/${value}`,
                        }),
                      },
                    ]
                  : // All of it, as someone decides about what they see here.
                    shownInput(
                      value,
                      schema[field],
                      names,
                      wordsOf(field),
                      Number.POSITIVE_INFINITY,
                    ),
              ),
              // What a step makes of all this is only there once it is done.
              ...Object.entries(values).flatMap(([field, value]) =>
                value.from === 'step' &&
                valueOf(value, input, outputs) === undefined
                  ? [
                      {
                        label: wordsOf(field),
                        value: outputs.has(value.step)
                          ? 'None'
                          : `From step ${steps.findIndex(({ id }) => id === value.step) + 1}`,
                      },
                    ]
                  : [],
              ),
            ],
          };
        }),
      }),
    );
  });

  /** What waits, for a person who decides about it. An agent never does. */
  const requireWaiting = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    if (execution.agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [waiting] = yield* readWaiting(projectId, id);

    return (
      waiting ?? (yield* refuse('Someone else has decided about this already.'))
    );
  });

  /** What takes it off the list, once and for all. */
  function decided(id: string, event: BatchItem<'sqlite'>) {
    return {
      authorized: sql`EXISTS (SELECT 1 FROM ${waitingToolCalls} WHERE id = ${id})`,
      after: [
        db.delete(waitingToolCalls).where(eq(waitingToolCalls.id, id)),
        event,
      ] as const,
    };
  }

  /**
   * Does what an agent asked for, as the person who accepts it, with exactly
   * what they saw. If something else is looked up by now, they look again.
   */
  const accept = Effect.fnUntraced(function* (
    projectId: string,
    { id, seen }: { id: string; seen: string },
  ) {
    const { tool, input } = yield* requireWaiting(projectId, id);

    if (!tool) {
      return yield* refuse(outdated);
    }

    yield* requireAllowedFiles(projectId, tool, input);
    const found = yield* lookUp(projectId, tool, input);

    if (found.seen !== seen) {
      return yield* refuse(
        'What this would do changed since you looked. Look at it again.',
      );
    }

    return yield* run(projectId, tool, input, {
      outputs: found.outputs,
      also: decided(id, yield* audit(projectId, 'agent_tool.accepted')),
    });
  });

  const discard = Effect.fnUntraced(function* (projectId: string, id: string) {
    const actor = yield* Actor;
    yield* requireWaiting(projectId, id);
    const { authorized, after } = decided(
      id,
      yield* audit(projectId, 'agent_tool.discarded'),
    );
    yield* database.commit(
      sql`${isInProject(actor.id, projectId)} AND ${authorized}`,
      after,
    );
  });

  /** What this person's own agents wait for, in all projects. */
  const listOwnWaiting = Effect.fnUntraced(function* () {
    const actor = yield* Actor;
    const access = yield* checkpoint.listAccess();
    const rows = yield* database.query(() =>
      db
        .select({
          id: waitingToolCalls.id,
          name: waitingToolCalls.title,
          agentId: waitingToolCalls.agentId,
          screen: waitingToolCalls.screen,
          projectId: projects.id,
          project: projects.name,
          workspaceId: workspaces.id,
          workspace: workspaces.name,
          createdAt: waitingToolCalls.createdAt,
        })
        .from(waitingToolCalls)
        .innerJoin(projects, eq(projects.id, waitingToolCalls.applicationId))
        .innerJoin(workspaces, eq(workspaces.id, projects.workspaceId))
        .where(and(eq(waitingToolCalls.ownerId, actor.id), inTime()))
        .orderBy(desc(waitingToolCalls.createdAt)),
    );

    return rows
      .filter(({ projectId }) => access.has(projectId))
      .map(({ agentId, createdAt, ...row }) => ({
        ...row,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        createdAt: createdAt.getTime(),
      }));
  });

  /**
   * Lets an agent upload a file for a tool from where it runs. A model can't
   * send one through a tool, so its shell does, and never sees the access that
   * the agent itself has.
   */
  const prepareUpload = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
    input: string,
  ) {
    const actor = yield* Actor;
    const { id: toolId, files } = yield* find(projectId, name);
    const target = Object.hasOwn(files, input) ? files[input] : undefined;

    if (!target) {
      return yield* refuse('This tool takes no file with this name.');
    }

    const { agent } = execution;
    const connection =
      agent &&
      (yield* database.query(() =>
        findConnection(database.db, actor.id, agent.id),
      ));

    if (!connection?.id) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const claims: z.infer<typeof passClaims> = {
      projectId,
      plugin: target.pluginId,
      action: target.name,
      userId: actor.id,
      connection: connection.id,
      selection: { toolId, value: input, allowedFiles: target.allowedFiles },
    };
    const pass = yield* Effect.promise(() =>
      signJWT(claims, passSecret, passLifetime),
    );

    return {
      address: `${origin}/api/projects/${projectId}/plugin-files/${target.pluginId}?for=${target.name}`,
      pass,
      expiresAt: new Date(Date.now() + passLifetime * 1000).toISOString(),
      ...(target.allowedFiles.length > 0 && {
        allowedFiles: target.allowedFiles,
      }),
    };
  });

  /** The agent an upload pass is for, while it is connected and in time. */
  const readPass = Effect.fnUntraced(function* (
    wanted: Pick<z.infer<typeof passClaims>, 'projectId' | 'plugin' | 'action'>,
    pass: string,
  ) {
    const claims = passClaims.safeParse(
      yield* Effect.promise(() => verifyJWT(pass, passSecret)),
    ).data;

    if (
      claims?.projectId !== wanted.projectId ||
      claims.plugin !== wanted.plugin ||
      claims.action !== wanted.action
    ) {
      return undefined;
    }

    const found = yield* database.query(() =>
      findConnected(database.db, claims.userId, claims.connection),
    );

    if (!found) {
      return undefined;
    }

    const { agentId: _, ...user } = found;
    const { selection } = claims;

    if (selection) {
      const tools = yield* list(wanted.projectId).pipe(
        Effect.provideService(Actor, user),
      );
      const tool = tools.find(({ id }) => id === selection.toolId);
      const file =
        tool && Object.hasOwn(tool.files, selection.value)
          ? tool.files[selection.value]
          : undefined;

      if (
        !file ||
        file.pluginId !== wanted.plugin ||
        file.name !== wanted.action ||
        file.allowedFiles.join(',') !== selection.allowedFiles.join(',')
      ) {
        return undefined;
      }
    }

    return { user, selection };
  });

  const upload = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    action: string,
    bytes: Uint8Array<ArrayBuffer>,
    name: string | null,
    selection: UploadSelection | undefined,
  ) {
    const restricted = selection && selection.allowedFiles.length > 0;

    if (restricted && !allowsToolFile(selection.allowedFiles, bytes, name)) {
      return yield* refuse(
        `This input accepts ${selection.allowedFiles.join(', ')}. For an extension, include the filename in the name query parameter.`,
      );
    }

    const file = yield* pluginServers.uploadFile(projectId, pluginId, {
      action,
      bytes,
    });

    if (restricted) {
      yield* storage.put(
        toolFileKey(projectId, selection, file.id),
        new Uint8Array(),
        'application/octet-stream',
      );
    }

    return file;
  });

  /** Deletes what waited for too long, which nobody sees any more. */
  const clearWaiting = () =>
    database.query(() =>
      db
        .delete(waitingToolCalls)
        .where(
          lte(waitingToolCalls.createdAt, new Date(Date.now() - waitsFor)),
        ),
    );

  return {
    accept,
    call,
    clearWaiting,
    discard,
    list,
    listOwnWaiting,
    listParts,
    listWaiting,
    prepareUpload,
    readPass,
    upload,
  };
});

export class AgentTools extends Context.Service<AgentTools>()(
  '@texivora/backend/AgentTools',
  { make: makeAgentTools },
) {
  static layer = Layer.effect(AgentTools, AgentTools.make).pipe(
    Layer.provide(PluginServers.layer),
  );
}
