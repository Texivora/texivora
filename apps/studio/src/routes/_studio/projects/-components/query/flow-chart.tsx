import dagre from '@dagrejs/dagre';
import {
  type Flow,
  type FlowStep,
  type FlowStepKind,
  flowStepId,
  flowSteps,
  nextSteps,
  type QueryCollection,
  resultWords,
  stepTitle,
  stepWords,
} from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getStraightPath,
  Handle,
  type Node,
  type NodeProps,
  NodeToolbar,
  Position,
  ReactFlow,
  useNodesStore,
  useReactFlow,
  useViewportStore,
} from '@xyflow/react';
import { Plus } from 'lucide-react';
import { type ComponentProps, useEffect, useMemo } from 'react';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { AddStepMenu, InsertStepButton, useAddStep } from './add-step';
import { useQueryEditor } from './editor';
import { StepPanel } from './step-panel';

type StepNode = Node<{ step: FlowStep }, 'step'>;
type SuggestionNode = Node<
  { after: FlowStep; kind: FlowStepKind },
  'suggestion'
>;
type ResultNode = Node<Record<string, never>, 'result'>;
type ChartNode = StepNode | SuggestionNode | ResultNode;
type InsertEdge = Edge<{ after: FlowStep }, 'insert'>;

const sizes = {
  step: { width: 256, height: 84 },
  suggestion: { width: 112, height: 36 },
  result: { width: 256, height: 56 },
};

const fitOptions = { minZoom: 0.1, maxZoom: 1, padding: 0.2 };
const rowFormat = new Intl.NumberFormat('en-US');

function rowsWords(count: number) {
  return `${rowFormat.format(count)} ${count === 1 ? 'row' : 'rows'}`;
}

/** Edges hidden behind the nodes they join. */
function Anchors() {
  return (
    <>
      <Handle
        type='target'
        position={Position.Top}
        isConnectable={false}
        className='!opacity-0'
      />
      <Handle
        type='source'
        position={Position.Bottom}
        isConnectable={false}
        className='!opacity-0'
      />
    </>
  );
}

/** A step: what it does in plain words and the rows that reach it. */
function StepNodeView({ data, selected }: NodeProps<StepNode>) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const id = flowStepId(data.step);
  const problem = editor.problems.find(
    (candidate) => flowStepId(candidate.step) === id,
  );
  const count = editor.counts.get(id);

  if (!editor.flow) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex h-[84px] w-64 cursor-pointer flex-col gap-1 rounded-lg border bg-card px-3 py-2 text-left shadow-xs',
        selected && 'ring-2 ring-ring',
        problem && 'border-destructive bg-destructive/5',
      )}
      title={problem?.message}
    >
      <Anchors />
      <div className='flex items-center gap-2 text-xs'>
        <span className='font-medium text-muted-foreground'>
          {stepTitle(data.step)}
        </span>
        {count !== undefined && count !== null && (
          <span className='ml-auto text-muted-foreground tabular-nums'>
            {rowsWords(count)}
          </span>
        )}
      </div>
      <p className='line-clamp-2 text-sm'>
        {stepWords(editor.flow, collections, data.step)}
      </p>
      {problem && (
        <p className='truncate text-xs text-destructive'>{problem.message}</p>
      )}
    </div>
  );
}

/** A step that can come next, drawn dashed until it is chosen. */
function SuggestionButton({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant='outline'
      size='sm'
      className={cn(
        'h-9 w-28 cursor-pointer gap-1 border-dashed text-xs text-muted-foreground hover:border-solid',
        className,
      )}
      {...props}
    />
  );
}

function SuggestionNodeView({ data }: NodeProps<SuggestionNode>) {
  const { add } = useAddStep(data.after);
  const { kind } = data;

  if (kind === 'source') {
    return null;
  }

  if (kind === 'join') {
    return (
      <AddStepMenu after={data.after} kinds={['join']}>
        <SuggestionButton>
          <Anchors />
          <Plus className='size-3' />
          Join
        </SuggestionButton>
      </AddStepMenu>
    );
  }

  return (
    <SuggestionButton onClick={() => add(kind)}>
      <Anchors />
      <Plus className='size-3' />
      {stepTitle({ kind })}
    </SuggestionButton>
  );
}

/** The query's result: its type, such as "List of Posts, 5 columns". */
function ResultNodeView({ selected }: NodeProps<ResultNode>) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const { step } = useQueryView();
  const rows = step === undefined ? editor.result?.rows.length : undefined;

  if (!editor.flow) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex h-14 w-64 cursor-pointer flex-col justify-center rounded-lg border border-primary/40 bg-primary/5 px-3 text-left',
        selected && 'ring-2 ring-ring',
      )}
    >
      <Anchors />
      <span className='text-xs font-medium text-muted-foreground'>Result</span>
      <span className='truncate text-sm font-medium'>
        {resultWords(editor.flow, collections)}
        {rows !== undefined &&
          ` · ${editor.result?.truncated ? 'over ' : ''}${rowsWords(rows)}`}
      </span>
    </div>
  );
}

/** A connection between steps, with a + that adds a step there. */
function InsertEdgeView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<InsertEdge>) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const [path, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });
  const kinds =
    editor.flow && data ? nextSteps(editor.flow, collections, data.after) : [];

  return (
    <>
      <BaseEdge id={id} path={path} />
      {data && kinds.length > 0 && (
        <EdgeLabelRenderer>
          <div
            className='nodrag nopan pointer-events-auto absolute'
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <AddStepMenu after={data.after} kinds={kinds}>
              <InsertStepButton />
            </AddStepMenu>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = {
  step: StepNodeView,
  suggestion: SuggestionNodeView,
  result: ResultNodeView,
};
const edgeTypes = { insert: InsertEdgeView };

/** The flow's nodes and edges, laid out top to bottom like a diagram. */
function chartOf(
  flow: Flow,
  collections: readonly QueryCollection[],
  selected: string | undefined,
) {
  const steps = flowSteps(flow);
  const last = steps.at(-1) ?? { kind: 'source' };
  const suggestions = nextSteps(flow, collections, last);
  const nodes: ChartNode[] = [
    ...steps.map(
      (step): StepNode => ({
        id: flowStepId(step),
        type: 'step',
        position: { x: 0, y: 0 },
        data: { step },
        selected: selected === flowStepId(step),
      }),
    ),
    {
      id: 'result',
      type: 'result',
      position: { x: 0, y: 0 },
      data: {},
      selected: selected === undefined,
    },
    ...suggestions.map(
      (kind): SuggestionNode => ({
        id: `suggest-${kind}`,
        type: 'suggestion',
        position: { x: 0, y: 0 },
        data: { after: last, kind },
        selectable: false,
      }),
    ),
  ];
  const edges: Edge[] = [
    ...steps.slice(1).map(
      (step, index): InsertEdge => ({
        id: `edge-${flowStepId(step)}`,
        type: 'insert',
        source: flowStepId(steps[index] ?? last),
        target: flowStepId(step),
        data: { after: steps[index] ?? last },
      }),
    ),
    { id: 'edge-result', source: flowStepId(last), target: 'result' },
    ...suggestions.map((kind) => ({
      id: `edge-suggest-${kind}`,
      source: flowStepId(last),
      target: `suggest-${kind}`,
      style: { strokeDasharray: '4 4' },
    })),
  ];
  const graph = new dagre.graphlib.Graph();

  graph.setGraph({ rankdir: 'TB', nodesep: 16, ranksep: 40 });
  graph.setDefaultEdgeLabel(() => ({}));

  // Layout writes each node's place on its label, so each gets its own.
  for (const node of nodes) {
    graph.setNode(node.id, { ...sizes[node.type] });
  }

  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }

  dagre.layout(graph);

  return {
    nodes: nodes.map((node) => {
      const { x, y } = graph.node(node.id);
      const { width, height } = sizes[node.type];

      // Sizes are fixed, so nodes need no measuring before they show.
      return {
        ...node,
        width,
        height,
        position: { x: x - width / 2, y: y - height / 2 },
      };
    }),
    edges,
  };
}

/**
 * Fits the chart to its view again when its steps change or the view is
 * resized, so every step stays in sight.
 */
function FitToView() {
  const { fitView } = useReactFlow();
  const shape = useNodesStore((state) =>
    state.nodes.map((node) => node.id).join(),
  );
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new set of steps is fitted again.
  useEffect(() => {
    if (width > 0 && height > 0) {
      void fitView(fitOptions);
    }
  }, [fitView, shape, width, height]);

  return null;
}

/**
 * The query as a flow chart: its steps top to bottom, the steps that can
 * come next hanging dashed below the last, and the result. Selecting a
 * step shows the rows at that point.
 */
export function FlowChart() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const view = useQueryView();
  const { step } = view;
  const chart = useMemo(
    () => (editor.flow ? chartOf(editor.flow, collections, step) : null),
    [editor.flow, collections, step],
  );

  if (!chart) {
    return null;
  }

  return (
    <ReactFlow
      proOptions={{ hideAttribution: true }}
      nodes={chart.nodes}
      edges={chart.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      fitView
      minZoom={0.1}
      fitViewOptions={fitOptions}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      onNodeClick={(_event, node) => {
        if (node.type === 'step' || node.type === 'result') {
          view.change({ step: node.type === 'step' ? node.id : undefined });
        }
      }}
      className='bg-transparent'
      aria-label='Query flow'
    >
      <FitToView />
      <NodeToolbar
        nodeId={step ?? 'result'}
        isVisible
        position={Position.Bottom}
        align='center'
      >
        <StepPanel />
      </NodeToolbar>
    </ReactFlow>
  );
}
