import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

const PreviewContext = createContext<{
  projectId: string | null;
  show: (id: string) => void;
  keep: () => void;
  leave: () => void;
  close: () => void;
} | null>(null);

export function ProjectPreviewProvider({ children }: { children: ReactNode }) {
  const [projectId, setProjectId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function keep() {
    clearTimeout(timer.current);
  }

  function close() {
    keep();
    setProjectId(null);
  }

  function leave() {
    keep();
    timer.current = setTimeout(() => setProjectId(null), 150);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <PreviewContext
      value={{
        projectId,
        keep,
        close,
        leave,
        show: (id) => {
          keep();
          setProjectId(id);
        },
      }}
    >
      {children}
    </PreviewContext>
  );
}

export function useProjectPreview() {
  const context = useContext(PreviewContext);

  if (!context) {
    throw new Error('Project preview requires its provider.');
  }

  return context;
}
