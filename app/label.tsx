import { useEffect, useMemo } from "react";
import * as T from "three";

export default function Label({
  text,
  offset,
  active,
  select,
}: {
  text: string;
  offset: number;
  active?: boolean;
  select?: () => void;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 88;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = active ? "#e2d6ff" : "#13122bdd";
    ctx.font = "500 34px Manrope, sans-serif";
    const width = Math.min(512, ctx.measureText(text).width + 44);
    ctx.roundRect((512 - width) / 2, 6, width, 76, 20);
    ctx.fill();
    ctx.fillStyle = active ? "#0d0924" : "#eeeaff";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 56, 480);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }, [text, active]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={[0, offset, 0]}
      scale={[0.28, 0.048, 1]}
      onClick={select}
      renderOrder={5}
    >
      <spriteMaterial
        map={texture}
        sizeAttenuation={false}
        depthTest={false}
        transparent
      />
    </sprite>
  );
}
