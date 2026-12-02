import type { ComponentType, ReactNode } from 'react';

type ConditionalProps = {
  renderIf?: ReactNode;
};

export function withRenderIf<P extends object>(Component: ComponentType<P>) {
  function ConditionalComponent({
    renderIf = true,
    ...props
  }: P & ConditionalProps) {
    if (!renderIf) {
      return null;
    }

    return <Component {...(props as P)} />;
  }

  ConditionalComponent.displayName =
    Component.displayName ?? Component.name ?? 'Component';

  return ConditionalComponent;
}
