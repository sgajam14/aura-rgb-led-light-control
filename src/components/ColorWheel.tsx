import React, { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { RGB } from '../ble/protocol';
import { HSV, hsvToRgb } from '../color/convert';

const WEDGES = 90; // 4° each — past this the seams stop being visible anyway

type Props = {
  size: number;
  hsv: HSV;
  onChange: (rgb: RGB, hsv: HSV) => void;
};

function wedgePath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const rad = (a: number) => ((a - 90) * Math.PI) / 180;
  const x0 = cx + r * Math.cos(rad(a0));
  const y0 = cy + r * Math.sin(rad(a0));
  const x1 = cx + r * Math.cos(rad(a1));
  const y1 = cy + r * Math.sin(rad(a1));
  return `M${cx} ${cy} L${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1} Z`;
}

/**
 * Angle is hue, distance from center is saturation. Value comes from the
 * brightness slider on the Home screen — putting a third axis on the wheel
 * would mean a second control, and brightness is already always accessible.
 */
export function ColorWheel({ size, hsv, onChange }: Props) {
  const r = size / 2;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const vRef = useRef(hsv.v);
  vRef.current = hsv.v;

  const wedges = useMemo(
    () =>
      Array.from({ length: WEDGES }, (_, i) => {
        const a0 = (i * 360) / WEDGES;
        // Overlap by a hair — exact edges leave hairline gaps when antialiased.
        const a1 = ((i + 1) * 360) / WEDGES + 0.6;
        const { r: rr, g, b } = hsvToRgb({ h: a0, s: 1, v: 1 });
        return {
          d: wedgePath(r, r, r, a0, a1),
          fill: `rgb(${Math.round(rr)},${Math.round(g)},${Math.round(b)})`,
        };
      }),
    [r]
  );

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => handle(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderMove: (e) => handle(e.nativeEvent.locationX, e.nativeEvent.locationY),
    })
  ).current;

  function handle(x: number, y: number) {
    const dx = x - r;
    const dy = y - r;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Clamp to the rim instead of ignoring — dragging past the edge should
    // still track hue, not freeze.
    const s = Math.min(1, dist / r);
    let h = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (h < 0) h += 360;

    const next: HSV = { h, s, v: vRef.current };
    onChangeRef.current(hsvToRgb(next), next);
  }

  const rad = ((hsv.h - 90) * Math.PI) / 180;
  const knobX = r + Math.cos(rad) * hsv.s * r;
  const knobY = r + Math.sin(rad) * hsv.s * r;
  const { r: kr, g: kg, b: kb } = hsvToRgb({ ...hsv, v: 1 });

  return (
    <View style={{ width: size, height: size }} {...responder.panHandlers}>
      <Svg width={size} height={size} pointerEvents="none">
        <Defs>
          <RadialGradient id="sat" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <G>
          {wedges.map((w, i) => (
            <Path key={i} d={w.d} fill={w.fill} />
          ))}
        </G>

        {/* White at the center fading out to the rim = saturation. */}
        <Circle cx={r} cy={r} r={r} fill="url(#sat)" />
        <Circle cx={r} cy={r} r={r - 0.5} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={1} />

        <Circle
          cx={knobX}
          cy={knobY}
          r={16}
          fill={`rgb(${Math.round(kr)},${Math.round(kg)},${Math.round(kb)})`}
          stroke="#FFFFFF"
          strokeWidth={3}
        />
      </Svg>
    </View>
  );
}
