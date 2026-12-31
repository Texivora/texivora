import {
  type AgentTool,
  agentTool,
  core,
  type ToolParts,
  type ToolStep,
  type ToolValue,
} from '@texivora/core-plugin';
import { decidesAccess } from '@texivora/core-plugin/features';
import { AccessDeniedError, PluginRefusedError } from '@texivora/kernel';
import { contributionsTo, file } from '@texivora/plugin-sdk';
import { signJWT, verifyJWT } from 'better-auth/crypto';
import { Cause, Context, Effect, Exit, Layer } from 'effect';
import { z } from 'zod';
import { findConnected, findConnection } from '../agents/connections';
import type { ConnectedAgent } from '../auth/agent-auth';
import { Config } from '../config/config';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import { holdCommits } from './held-commits';
import { type IncludedServer, IncludedServers } from './included-servers';
import { describeSchema, type JsonSchema, listOffers } from './plugin-offers';
import { askPlugin, installedIn } from './plugin-questions';
import { PluginServers } from './plugin-servers';

/** How long an agent can upload files with one pass, in seconds. */
const passLifetime = 15 * 60;
/** The name of the tool that lets agents upload files. */
export const uploadToolName = 'prepare_upload';

/** What an upload pass is for: one connection's files for one action. */
const passClaims = z.object({
  projectId: z.string(),
  plugin: z.string(),
  action: z.string(),
  userId: z.string(),
  connection: z.string(),
});

const objectSchema = z.object({
  properties: z.record(z.string(), z.record(z.string(), z.unknown())),
  required: z.array(z.string()).default([]),
});
const fileSchema = JSON.stringify(describeSchema(file(), 'input'));

type Part = ToolParts['plugins'][number]['parts'][number];
type OfferedPart = Part & { pluginId: string };
type DescribedStep = ToolStep & { label: string; takesInput: boolean };
type FileInput = Pick<ToolStep, 'pluginId' | 'name'>;
type DescribedTool = {
  /** What agents call it. */
  name: string;
  title: string;
  description: string;
  input: JsonSchema;
  /** The values that are files, with the action that each is for. */
  files: Record<string, FileInput>;
  isReadOnly: boolean;
  steps: readonly DescribedStep[];
};

function givesTools({ plugin }: IncludedServer) {
  return contributionsTo(plugin, core, 'agentTools').length > 0;
}

/**
 * Whether tools can use a plugin. Agents never decide who can do what, or which
 * tools they have.
 */
function isForTools(server: IncludedServer) {
  return !decidesAccess(server.plugin) && !givesTools(server);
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
  { title, description, steps }: AgentTool,
  parts: readonly OfferedPart[],
): Omit<DescribedTool, 'name'> | undefined {
  const properties = new Map<string, JsonSchema>();
  const kinds = new Map<string, string>();
  const required = new Set<string>();
  const files = new Map<string, FileInput>();
  const described: DescribedStep[] = [];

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
        kinds.set(value.name, kind);
        properties.set(value.name, shownToAgents(schema, value.description));

        if (JSON.stringify(schema) === fileSchema) {
          files.set(value.name, { pluginId: step.pluginId, name: step.name });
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
    });
  }

  return {
    title,
    description,
    input: {
      type: 'object',
      properties: Object.fromEntries(properties),
      required: [...required],
      additionalProperties: false,
    },
    files: Object.fromEntries(files),
    isReadOnly: steps.every(({ kind }) => kind === 'query'),
    steps: described,
  };
}

/** What agents call a tool, which takes only plain letters. */
function toolName(title: string, taken: ReadonlySet<string>) {
  const plain =
    title
      .normalize('NFKD')
      .toLowerCase()
      .replaceAll(/\p{M}/gu, '')
      .replaceAll(/[^a-z\d]+/g, '_')
      .replaceAll(/^_+|_+$/g, '')
      .slice(0, 50) || 'tool';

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
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = yield* Config;
  const all = yield* IncludedServers;
  const giving = all.filter(givesTools);
  const servers = all.filter(isForTools);
  // Not the secret itself, so that nothing else it signs passes for a pass.
  const passSecret = `agent-uploads:${BETTER_AUTH_SECRET}`;
  const { origin } = new URL(BETTER_AUTH_URL);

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
              async ({ value }) =>
                agentTool.array().parse(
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
                ),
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
      const name = toolName(tool.title, taken);
      taken.add(name);
      const described = describeTool(tool, parts);

      return described ? [{ name, ...described }] : [];
    });
  });

  const find = Effect.fnUntraced(function* (projectId: string, name: string) {
    const tool = (yield* list(projectId)).find((item) => item.name === name);

    return tool ?? (yield* refuse('The project has no such tool.'));
  });

  /**
   * Does each step of a tool, one after the other. What they change is saved
   * together at the end, so a step that fails leaves everything as it was.
   */
  const call = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
    input: Record<string, unknown>,
  ) {
    const actor = yield* Actor;
    const { steps } = yield* find(projectId, name);
    const holding = holdCommits(database);
    const started: {
      step: DescribedStep;
      running: Promise<Exit.Exit<unknown, unknown>>;
      exit?: Exit.Exit<unknown, unknown>;
    }[] = [];

    /** What a step gets for one of its values. */
    function valueOf(value: ToolValue) {
      switch (value.from) {
        case 'fixed':
          return value.value;
        case 'agent':
          return Object.hasOwn(input, value.name)
            ? input[value.name]
            : undefined;

        case 'step': {
          const exit = started.find(({ step }) => step.id === value.step)?.exit;
          const output = exit && Exit.isSuccess(exit) ? exit.value : undefined;

          return value.field === undefined
            ? output
            : z.record(z.string(), z.unknown()).safeParse(output).data?.[
                value.field
              ];
        }
      }
    }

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

    for (const step of steps) {
      const early = Object.values(step.values).some(
        (value) =>
          value.from === 'step' &&
          !started.find((other) => other.step.id === value.step)?.exit,
      );

      if (early) {
        return yield* stop(
          step,
          'it uses what an earlier step only gives once everything is saved.',
        );
      }

      const values = Object.entries(step.values)
        .map(([field, value]) => [field, valueOf(value)] as const)
        .filter(([, value]) => value !== undefined);
      const isHeld = holding.nextHeld();
      const running = Effect.runPromiseExit(
        pluginServers
          .run(
            projectId,
            step.pluginId,
            {
              kind: step.kind,
              name: step.name,
              input: step.takesInput ? Object.fromEntries(values) : undefined,
            },
            holding.commitSteps,
          )
          .pipe(Effect.provideService(Actor, actor)),
      );
      const current: (typeof started)[number] = { step, running };
      started.push(current);
      yield* Effect.promise(() =>
        Promise.race([
          running.then((exit) => {
            current.exit = exit;
          }),
          isHeld,
        ]),
      );

      if (current.exit && Exit.isFailure(current.exit)) {
        return yield* stop(step, reasonOf(Cause.squash(current.exit.cause)));
      }
    }

    const isSaved = yield* holding.save.pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false),
    );
    const exits = yield* Effect.promise(() =>
      Promise.all(started.map(({ running }) => running)),
    );

    if (!isSaved) {
      return yield* refuse(
        'This could not be saved, as something it uses changed meanwhile. Nothing was changed.',
      );
    }

    const failed = exits.findIndex(Exit.isFailure);

    if (failed >= 0) {
      return yield* refuse(
        `“${steps[failed]!.label}” was not finished after it was saved. Look at what is there before you try again.`,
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
    const { files } = yield* find(projectId, name);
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
    };
    const pass = yield* Effect.promise(() =>
      signJWT(claims, passSecret, passLifetime),
    );

    return {
      address: `${origin}/api/projects/${projectId}/plugin-files/${target.pluginId}?for=${target.name}`,
      pass,
      expiresAt: new Date(Date.now() + passLifetime * 1000).toISOString(),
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

    const { agentId, ...person } = found;

    return {
      id: agentId,
      user: person,
      permissions: ['tools:use'],
    } satisfies ConnectedAgent;
  });

  return { call, list, listParts, prepareUpload, readPass };
});

export class AgentTools extends Context.Service<AgentTools>()(
  '@texivora/backend/AgentTools',
  { make: makeAgentTools },
) {
  static layer = Layer.effect(AgentTools, AgentTools.make).pipe(
    Layer.provide(PluginServers.layer),
  );
}
