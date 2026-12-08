import { useEffect, useMemo, useState } from "react";
import { VRMUtils, type VRM } from "@pixiv/three-vrm";
import { buildDesignerVrm } from "./designer/buildDesignerVrm";
import { decodeAvatarSpec, isDesignerAvatarUrl } from "./designer/avatarSpec";
import { vrmBytes } from "./vrmBytes";
import { borrowSelf, parseVrm, releaseSelf } from "./selfAvatar";
import { remoteTextureCap, textureCap } from "../scene/graphics";

export interface VrmLoadState {
  vrm: VRM | null;
  loading: boolean;
  error: Error | null;
}

/**
 * Resolves an avatar URL to a VRM instance. Two kinds of URL:
 *
 * - `seiza-avatar:v1:…` — a designer spec. Built synchronously in code
 *   (buildDesignerVrm.ts); no network request.
 * - anything else — a .vrm file, fetched and parsed with three-vrm.
 *
 * Either way the VRM is disposed (geometry, materials, textures) when the
 * URL changes or the component unmounts. Before this, switching avatars
 * leaked every previous model's GPU memory.
 */
export function useVrmLoader(url: string | null, self = false, remote = false): VrmLoadState {
  const designerVrm = useMemo(() => {
    if (self || !url || !isDesignerAvatarUrl(url)) return null;
    const spec = decodeAvatarSpec(url);
    return spec ? buildDesignerVrm(spec) : null;
  }, [url]);

  useEffect(() => {
    if (!designerVrm) return;
    return () => VRMUtils.deepDispose(designerVrm.scene);
  }, [designerVrm]);

  // Your own avatar: the one model built once, from the join screen on
  // (selfAvatar.ts), borrowed, never disposed here.
  const [selfState, setSelfState] = useState<VrmLoadState & { url: string | null }>({ vrm: null, loading: false, error: null, url: null });
  useEffect(() => {
    if (!self || !url) return;
    let live = true;
    setSelfState({ vrm: null, loading: true, error: null, url });
    borrowSelf(url).then(
      (vrm) => live && setSelfState({ vrm, loading: false, error: null, url }),
      (err) => live && setSelfState({ vrm: null, loading: false, error: err instanceof Error ? err : new Error(String(err)), url })
    );
    return () => {
      live = false;
      releaseSelf(url);
    };
  }, [self, url]);

  const [fileState, setFileState] = useState<VrmLoadState>({ vrm: null, loading: false, error: null });

  useEffect(() => {
    if (self || !url || isDesignerAvatarUrl(url)) {
      setFileState({ vrm: null, loading: false, error: null });
      return;
    }

    let cancelled = false;
    let loaded: VRM | null = null;
    setFileState({ vrm: null, loading: true, error: null });

    const fail = (err: unknown) => {
      if (cancelled) return;
      setFileState({ vrm: null, loading: false, error: err instanceof Error ? err : new Error(String(err)) });
    };
    // One download, shared (vrmBytes.ts); the same clean-up as your own (selfAvatar.ts).
    vrmBytes(url, false)
      // Someone else's: lighter in a crowd (graphics.ts's remoteTextureCap).
      .then((bytes) => parseVrm(bytes, url, remote ? remoteTextureCap() : textureCap()))
      .then((vrm) => {
        if (cancelled) {
          VRMUtils.deepDispose(vrm.scene);
          return;
        }
        loaded = vrm;
        setFileState({ vrm, loading: false, error: null });
      }, fail);

    return () => {
      cancelled = true;
      if (loaded) VRMUtils.deepDispose(loaded.scene);
    };
  }, [url, self, remote]);

  if (self) return selfState.url === url ? selfState : { vrm: null, loading: !!url, error: null };
  if (designerVrm) return { vrm: designerVrm, loading: false, error: null };
  if (url && isDesignerAvatarUrl(url)) return { vrm: null, loading: false, error: new Error("Invalid designer avatar") };
  return fileState;
}
