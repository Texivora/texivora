import dagre from '@dagrejs/dagre';
import { useDebouncedValue } from '@tanstack/react-pacer';
import {
  type Flow,
  type FlowStep,
  flowStepId,
  flowSteps,
  nextSteps,
  resultWords,
  stepTitle,
  stepWords,
} from '@texivora/queries';
import { cn } from '@texivora/ui/lib/utils';
import {
  BaseEdge,
  Controls,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getStraightPath,
  getViewportForBounds,
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
} from '@xyflow/react';
import { useReducedMotion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import { useAnimatedQueryNodes } from '../../-hooks/animated-query-nodes';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { AddStepMenu, InsertStepButton } from './add-step';
import { CollectionNode } from './collection-node';
import { useQueryEditor } from './editor';
import { QueryNodeFrame } from './node-frame';
import { StepPanel } from './step-panel';

type EditorSize = {
  editorWidth: number;
  editorHeight: number;
  exiting?: boolean;
};
type StepNode = Node<{ step: FlowStep } & EditorSize, 'step'>;
type StartNode = Node<Record<string, never>, 'start'>;
type ResultNode = Node<EditorSize, 'result'>;
type ChartNode = StepNode | StartNode | ResultNode;
type InsertEdge = Edge<{ after: FlowStep }, 'insert'>;

const sizes = {
  step: { width: 256, height: 84 },
  start: { width: 320, height: 180 },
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
function StepNodeView({ data }: NodeProps<StepNode>) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const id = flowStepId(data.step);
  const { step } = useQueryView();
  const selected = step === id;
  const problem = editor.problems.find(
    (candidate) => flowStepId(candidate.step) === id,
  );
  const count = editor.counts.get(id);

  if (!editor.flow) {
    return null;
  }

  return (
    <>
      <Anchors />
      <QueryNodeFrame
        exiting={data.exiting === true}
        className={cn(
          'flex h-full w-full flex-col overflow-auto rounded-lg border bg-card text-left text-foreground shadow-xs',
          selected
            ? 'nodrag nopan nowheel cursor-default ring-2 ring-ring'
            : 'cursor-pointer gap-1 px-3 py-2',
          problem && 'border-destructive bg-destructive/5',
        )}
        title={problem?.message}
      >
        {data.exiting ? (
          <p className='p-3 text-sm font-medium'>{stepTitle(data.step)}</p>
        ) : selected ? (
          <StepPanel />
        ) : (
          <>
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
              <p className='truncate text-xs text-destructive'>
                {problem.message}
              </p>
            )}
          </>
        )}
      </QueryNodeFrame>
    </>
  );
}

/** The query's result: its type, such as "List of Posts, 5 columns". */
function ResultNodeView({ data }: NodeProps<ResultNode>) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const { step } = useQueryView();
  const selected = step === 'result';
  const rows =
    step === undefined || step === 'result'
      ? editor.result?.rows.length
      : undefined;

  if (!editor.flow) {
    return null;
  }

  return (
    <>
      <Anchors />
      <QueryNodeFrame
        exiting={data.exiting === true}
        className={cn(
          'flex h-full w-full flex-col overflow-auto rounded-lg border border-primary/40 bg-card text-left text-foreground',
          selected
            ? 'nodrag nopan nowheel cursor-default ring-2 ring-ring'
            : 'cursor-pointer justify-center px-3',
        )}
      >
        {selected ? (
          <StepPanel />
        ) : (
          <>
            <span className='text-xs font-medium text-muted-foreground'>
              Result
            </span>
            <span className='truncate text-sm font-medium'>
              {resultWords(editor.flow, collections)}
              {rows !== undefined &&
                ` · ${editor.result?.truncated ? 'over ' : ''}${rowsWords(rows)}`}
            </span>
          </>
        )}
      </QueryNodeFrame>
    </>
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
      {data && (
        <EdgeLabelRenderer>
          <div
            className='nodrag nopan pointer-events-auto absolute'
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <AddStepMenu after={data.after} kinds={kinds}>
              <InsertStepButton
                aria-label={`Add step after ${stepTitle(data.after)}`}
              />
            </AddStepMenu>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = {
  step: StepNodeView,
  start: CollectionNode,
  result: ResultNodeView,
};
const edgeTypes = { insert: InsertEdgeView };

const startingChart: { nodes: ChartNode[]; edges: Edge[] } = {
  nodes: [
    {
      id: 'source',
      type: 'start',
      data: {},
      position: { x: 0, y: 0 },
      width: 320,
      height: 180,
      style: { width: 320, height: 180 },
      ariaLabel: 'Choose a collection',
      selectable: false,
    },
  ],
  edges: [],
};

/** Join UI identities follow their source keys even when an earlier join is removed. */
function nodeId(flow: Flow, step: FlowStep) {
  return step.kind === 'join'
    ? `join-${flow.joins[step.index]?.key ?? step.index}`
    : flowStepId(step);
}

/** The flow's nodes and edges, laid out top to bottom like a diagram. */
function chartOf(
  flow: Flow,
  selected: string | undefined,
  editorSize: EditorSize,
) {
  const steps = flowSteps(flow);
  const last = steps.at(-1) ?? { kind: 'source' };
  const nodes: ChartNode[] = [
    ...steps.map(
      (step): StepNode => ({
        id: nodeId(flow, step),
        type: 'step',
        position: { x: 0, y: 0 },
        data: { step, ...editorSize },
        selected: selected === flowStepId(step),
        ariaLabel: `${stepTitle(step)} query node`,
      }),
    ),
    {
      id: 'result',
      type: 'result',
      position: { x: 0, y: 0 },
      data: editorSize,
      selected: selected === 'result',
      ariaLabel: 'Result query node',
    },
  ];
  const edges: Edge[] = [
    ...steps.slice(1).map(
      (step, index): InsertEdge => ({
        id: `edge-${nodeId(flow, step)}`,
        type: 'insert',
        source: nodeId(flow, steps[index] ?? last),
        target: nodeId(flow, step),
        data: { after: steps[index] ?? last },
      }),
    ),
    {
      id: 'edge-result',
      type: 'insert',
      source: nodeId(flow, last),
      target: 'result',
      data: { after: last },
    },
  ];
  const graph = new dagre.graphlib.Graph();

  graph.setGraph({ rankdir: 'TB', nodesep: 16, ranksep: 80 });
  graph.setDefaultEdgeLabel(() => ({}));

  // Layout writes each node's place on its label, so each gets its own.
  for (const node of nodes) {
    graph.setNode(
      node.id,
      node.selected
        ? { width: editorSize.editorWidth, height: editorSize.editorHeight }
        : { ...sizes[node.type] },
    );
  }

  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }

  dagre.layout(graph);

  return {
    nodes: nodes.map((node) => {
      const { x, y } = graph.node(node.id);
      const { width, height } = node.selected
        ? { width: editorSize.editorWidth, height: editorSize.editorHeight }
        : sizes[node.type];

      // Final bounds stay stable throughout the node and viewport animation.
      return {
        ...node,
        width,
        height,
        style: { width, height },
        position: { x: x - width / 2, y: y - height / 2 },
      };
    }),
    edges,
  };
}

/**
 * Fits collapsed steps together and centers an expanded editor at a
 * readable scale, including after the workspace is resized.
 */
function FitToView({
  nodes,
  width,
  height,
}: {
  nodes: ChartNode[];
  width: number;
  height: number;
}) {
  const { setViewport, setCenter } = useReactFlow();
  const { step } = useQueryView();
  const reducedMotion = useReducedMotion();
  const focused = nodes.find((node) => node.selected);
  const geometry = JSON.stringify(
    nodes.map((node) => [
      node.id,
      node.position.x,
      node.position.y,
      node.width,
      node.height,
    ]),
  );

  // Camera targets use the final layout, never in-flight measured DOM bounds.
  useEffect(() => {
    if (width <= 0 || height <= 0 || nodes.length === 0) {
      return;
    }

    const duration = reducedMotion ? 0 : 280;

    if (focused) {
      const nodeWidth = focused.width ?? 256;
      const nodeHeight = focused.height ?? 84;
      void setCenter(
        focused.position.x + nodeWidth / 2,
        focused.position.y + nodeHeight / 2,
        {
          zoom: Math.min(
            1,
            (width - 32) / nodeWidth,
            (height - 32) / nodeHeight,
          ),
          duration,
        },
      );
    } else {
      const x = Math.min(...nodes.map((node) => node.position.x));
      const y = Math.min(...nodes.map((node) => node.position.y));
      const right = Math.max(
        ...nodes.map((node) => node.position.x + (node.width ?? 0)),
      );
      const bottom = Math.max(
        ...nodes.map((node) => node.position.y + (node.height ?? 0)),
      );
      const viewport = getViewportForBounds(
        { x, y, width: right - x, height: bottom - y },
        width,
        height,
        fitOptions.minZoom,
        fitOptions.maxZoom,
        fitOptions.padding,
      );
      void setViewport(viewport, { duration });
    }
  }, [geometry, step, width, height, reducedMotion, setViewport, setCenter]);

  return null;
}

/**
 * The query as a flow chart: its steps top to bottom, the steps that can
 * come next hanging dashed below the last, and the result. Selecting a
 * step shows the rows at that point.
 */
export function FlowChart() {
  return (
    <ReactFlowProvider>
      <FlowGraph />
    </ReactFlowProvider>
  );
}

function FlowGraph() {
  const editor = useQueryEditor();
  const view = useQueryView();
  const { step } = view;
  const measuredWidth = useViewportStore((state) => state.width);
  const measuredHeight = useViewportStore((state) => state.height);
  const [width] = useDebouncedValue(measuredWidth, { wait: 100 });
  const [height] = useDebouncedValue(measuredHeight, { wait: 100 });
  const editorWidth = Math.max(240, Math.min(480, (width || 512) - 32));
  const editorHeight = Math.max(120, Math.min(520, (height || 552) - 32));
  const chart = useMemo(
    () =>
      editor.flow
        ? chartOf(editor.flow, step, { editorWidth, editorHeight })
        : startingChart,
    [editor.flow, step, editorWidth, editorHeight],
  );
  const nodes = useAnimatedQueryNodes(chart.nodes);

  return (
    <ReactFlow
      proOptions={{ hideAttribution: true }}
      nodes={nodes}
      edges={chart.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      minZoom={0.1}
      fitViewOptions={fitOptions}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      onNodeClick={(event, node) => {
        if (
          event.target instanceof Element &&
          event.target.closest(
            'button, input, textarea, select, [role="combobox"], [role="option"], [role="menuitem"]',
          )
        ) {
          return;
        }

        if (node.type === 'step' || node.type === 'result') {
          const id =
            node.type === 'step' ? flowStepId(node.data.step) : 'result';

          if (step !== id) {
            view.change({ step: id });
          }
        }
      }}
      onPaneClick={() => view.change({ step: undefined })}
      className='bg-background text-foreground'
      style={{ backgroundColor: 'var(--background)' }}
      aria-label='Query flow'
    >
      <FitToView nodes={chart.nodes} width={width} height={height} />
      <Controls
        className='overflow-hidden rounded-md border border-border shadow-sm [&>button]:border-border [&>button]:bg-card [&>button]:fill-current [&>button]:text-foreground [&>button:hover]:bg-accent'
        position='top-right'
        showInteractive={false}
        onFitView={() => view.change({ step: undefined })}
      />
    </ReactFlow>
  );
}
