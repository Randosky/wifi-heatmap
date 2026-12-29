import type { Fix, Point, Plan, Cell, Layer } from '../domain/model.types';
import type { RefObject } from 'react';
import type { View } from 'react-native';

export type MapProps = {
  plan: Plan;
  cells?: Cell[];
  size?: number;
  layer?: Layer;
  opacity: number;
  route?: Fix[];
  position?: Fix;
  goal?: Point;
  demo?: boolean;
  showLabels?: boolean;
  delta?: boolean;
  selected?: Point;
  onTap?: (point: Point) => void;
  onDraw?: (start: Point, end: Point) => void;
  capture?: RefObject<View | null>;
  pan?: boolean;
  controls?: boolean;
};
export type Transform = { x: number; y: number; scale: number; angle: number };
export type Gesture = {
  start: Point;
  distance: number;
  angle: number;
  transform: Transform;
  multi: boolean;
};
export type SceneProps = MapProps & {
  width: number;
  height: number;
  transform: Transform;
  preview?: [Point, Point];
};
