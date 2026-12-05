import { useEffect, useState } from 'react';

export interface ViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type LayoutMode = 'single' | 'dual-horizontal' | 'dual-vertical';

export interface ViewportLayout {
  mode: LayoutMode;
  primaryRect: ViewportRect;
  secondaryRect: ViewportRect | null;
  viewportWidth: number;
  viewportHeight: number;
}

interface ViewportSegmentLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface WindowWithViewport extends Window {
  viewport?: {
    segments?: ViewportSegmentLike[];
  };
}

function measureViewportLayout(): ViewportLayout {
  if (typeof window === 'undefined') {
    return {
      mode: 'single',
      primaryRect: { left: 0, top: 0, width: 360, height: 640 },
      secondaryRect: null,
      viewportWidth: 360,
      viewportHeight: 640,
    };
  }

  const vv = window.visualViewport;
  const vw = Math.round(vv ? vv.width : window.innerWidth);
  const vh = Math.round(vv ? vv.height : window.innerHeight);

  // 1. Viewport Segments API（折りたたみ・デュアルスクリーン端末）
  const winViewport = (window as unknown as WindowWithViewport).viewport;
  const segments = winViewport?.segments;
  if (Array.isArray(segments) && segments.length >= 2) {
    const s0 = segments[0];
    const s1 = segments[1];
    const isHorizontal = Math.abs(s1.left - s0.left) > Math.abs(s1.top - s0.top);
    return {
      mode: isHorizontal ? 'dual-horizontal' : 'dual-vertical',
      primaryRect: {
        left: Math.round(s0.left),
        top: Math.round(s0.top),
        width: Math.round(s0.width),
        height: Math.round(s0.height),
      },
      secondaryRect: {
        left: Math.round(s1.left),
        top: Math.round(s1.top),
        width: Math.round(s1.width),
        height: Math.round(s1.height),
      },
      viewportWidth: vw,
      viewportHeight: vh,
    };
  }

  // 2. CSS メディアクエリによるフォールバック検知
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(horizontal-viewport-segments: 2)').matches) {
      const halfW = Math.floor(vw / 2);
      return {
        mode: 'dual-horizontal',
        primaryRect: { left: 0, top: 0, width: halfW, height: vh },
        secondaryRect: { left: vw - halfW, top: 0, width: halfW, height: vh },
        viewportWidth: vw,
        viewportHeight: vh,
      };
    }
    if (window.matchMedia('(vertical-viewport-segments: 2)').matches) {
      const halfH = Math.floor(vh / 2);
      return {
        mode: 'dual-vertical',
        primaryRect: { left: 0, top: 0, width: vw, height: halfH },
        secondaryRect: { left: 0, top: vh - halfH, width: vw, height: halfH },
        viewportWidth: vw,
        viewportHeight: vh,
      };
    }
  }

  // 3. 単一画面モード
  return {
    mode: 'single',
    primaryRect: { left: 0, top: 0, width: vw, height: vh },
    secondaryRect: null,
    viewportWidth: vw,
    viewportHeight: vh,
  };
}

/**
 * 単一画面から折りたたみ・デュアルスクリーン端末まで対応するレイアウト監視フック
 */
export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => measureViewportLayout());

  useEffect(() => {
    const update = () => {
      setLayout(measureViewportLayout());
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);

    const hMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(horizontal-viewport-segments: 2)')
        : null;
    const vMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(vertical-viewport-segments: 2)')
        : null;

    hMq?.addEventListener?.('change', update);
    vMq?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      hMq?.removeEventListener?.('change', update);
      vMq?.removeEventListener?.('change', update);
    };
  }, []);

  return layout;
}
