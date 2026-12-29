import { useEffect, useMemo } from 'react';
import type { Part } from './instancing.ts';
import { mergeParts, partsKey } from './merge.ts';

/** Draws a list of parts as merged meshes. */
export function Merged({ parts }: { parts: readonly Part[] }) {
  const key = partsKey(parts);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const groups = useMemo(() => mergeParts(parts), [key]);
  useEffect(
    () => () => {
      groups.forEach((g) => {
        g.geometry.dispose();
      });
    },
    [groups],
  );
  return (
    <>
      {groups.map((g) => (
        <mesh key={g.material.uuid + String(g.castShadow)} geometry={g.geometry} material={g.material} castShadow={g.castShadow} receiveShadow />
      ))}
    </>
  );
}
