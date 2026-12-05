// 宇宙船内部コンソール用のドット絵ピクセルSVGアイコン群（image-rendering: pixelated / crispEdges）

interface IconProps {
  size?: number;
}

/** 設定タブ用：白単色スパナ & ドライバー（16x16 論理px） */
export function IconTools({ size = 18 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-canvas"
      fill="#FFFFFF"
    >
      <rect x="3" y="2" width="1" height="3" />
      <rect x="5" y="2" width="1" height="3" />
      <rect x="3" y="4" width="3" height="2" />
      <rect x="4" y="6" width="1" height="6" />
      <rect x="3" y="12" width="3" height="2" />
      <rect x="10" y="2" width="2" height="5" />
      <rect x="9" y="7" width="4" height="2" />
      <rect x="10" y="9" width="2" height="5" />
    </svg>
  );
}

/** 星図タブ用：白単色パラボラレーダー（16x16 論理px） */
export function IconRadar({ size = 18 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-canvas"
      fill="#FFFFFF"
    >
      <rect x="10" y="2" width="2" height="2" />
      <rect x="8" y="4" width="2" height="2" />
      <rect x="4" y="5" width="3" height="2" />
      <rect x="5" y="7" width="4" height="2" />
      <rect x="7" y="8" width="4" height="2" />
      <rect x="6" y="10" width="3" height="2" />
      <rect x="5" y="12" width="5" height="2" />
    </svg>
  );
}

/** 重要アイテム（多色ドット）：惑星／レコードディスク（16x16 論理px） */
export function IconRecordPlanet({ size = 24 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-canvas"
    >
      <rect x="4" y="2" width="8" height="12" fill="#1C222B" />
      <rect x="2" y="4" width="12" height="8" fill="#1C222B" />
      <rect x="3" y="3" width="10" height="10" fill="#2B3440" />
      <rect x="4" y="4" width="2" height="2" fill="#6D7A8C" />
      <rect x="10" y="10" width="2" height="2" fill="#6D7A8C" />
      <rect x="6" y="6" width="4" height="4" fill="#E65A38" />
      <rect x="7" y="7" width="2" height="2" fill="#FFE285" />
    </svg>
  );
}

/** 左下緑物理ボタン用：白単色 Uターン戻る矢印（16x16 論理px） */
export function IconBackArrow({ size = 20 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-canvas"
      fill="#FFFFFF"
    >
      <rect x="5" y="4" width="6" height="2" />
      <rect x="3" y="5" width="3" height="1" />
      <rect x="4" y="3" width="2" height="1" />
      <rect x="4" y="7" width="2" height="1" />
      <rect x="10" y="6" width="2" height="4" />
      <rect x="4" y="10" width="7" height="2" />
    </svg>
  );
}
