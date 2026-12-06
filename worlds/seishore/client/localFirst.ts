// The world's shared state, with your own changes first: a door you click
// opens at once, here, and the change goes to the room too. Waiting for the
// room to say it back made the doors (and the light switches, and a
// request for a song) do nothing at all when the connection was slow or
// down. Once the room says anything new for a key (your change come back,
// or someone else's since), the room's value is the one shown.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WorldStateValue } from "../../../src/multiplayer/types";

type State = Record<string, WorldStateValue>;

export function useLocalFirst(worldState: State, setWorldState?: (key: string, value: WorldStateValue) => void) {
  const [mine, setMine] = useState<State>({});
  const seen = useRef<State>(worldState);
  // Whatever the room has changed since we last looked: the room's now.
  useEffect(() => {
    const before = seen.current;
    seen.current = worldState;
    setMine((m) => {
      let next: State | null = null;
      for (const k of Object.keys(m)) {
        if (worldState[k] !== before[k] || worldState[k] === m[k]) {
          next ??= { ...m };
          delete next[k];
        }
      }
      return next ?? m;
    });
  }, [worldState]);
  const state = useMemo(() => ({ ...worldState, ...mine }), [worldState, mine]);
  const set = useCallback(
    (key: string, value: WorldStateValue) => {
      setMine((m) => ({ ...m, [key]: value }));
      setWorldState?.(key, value);
    },
    [setWorldState]
  );
  return [state, set] as const;
}
