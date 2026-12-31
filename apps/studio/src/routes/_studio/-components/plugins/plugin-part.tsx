import type { FeaturePlugin } from '@texivora/plugin-sdk';
import { PluginView, type UsedComponents } from '@texivora/plugin-sdk-react';
import { type ComponentProps, type ReactNode, useMemo } from 'react';
import { useIsPluginOn } from '../../../../lib/plugins-off';

/**
 * A component of a plugin that Studio itself has a place for. It fails like
 * what plugins put somewhere: alone, and Studio goes on without it.
 */
export function PluginPart<
  P extends FeaturePlugin,
  Name extends keyof UsedComponents<P> & string,
>({
  plugin,
  name,
  props,
  otherwise,
}: {
  plugin: P;
  name: Name;
  props?: ComponentProps<UsedComponents<P>[Name]>;
  /** What is there without it. */
  otherwise?: ReactNode;
}) {
  const isOn = useIsPluginOn(plugin);
  const view = useMemo(
    () => ({ type: 'component' as const, component: { name } }),
    [name],
  );

  return isOn ? (
    <PluginView plugin={plugin} view={view} props={props} failed={otherwise} />
  ) : (
    otherwise
  );
}
