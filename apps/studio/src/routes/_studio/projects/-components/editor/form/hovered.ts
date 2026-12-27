import { useState } from 'react';

/**
 * The element whose hover design is edited, for HoverDesignContext.
 * Selecting something else goes back to its normal look.
 */
export function useHovered(selectedId: string, selectedCount: number) {
  const [hovered, setHovered] = useState<string | null>(null);

  if (hovered && (hovered !== selectedId || selectedCount > 1)) {
    setHovered(null);
  }

  return { hovered, setHovered };
}
