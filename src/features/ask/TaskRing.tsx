import { StyleSheet, View } from 'react-native';

const DOTS = 20;

/**
 * A ring around the Tasks button that fills as the running tasks get through their steps
 * (fraction 0 to 1): a circle of small dots, lit clockwise from the top. No drawing library.
 * At least one dot is lit once a task has begun, so it is seen to be working.
 */
export function TaskRing({
  fraction,
  size,
  color,
  track,
}: {
  fraction: number;
  size: number;
  color: string;
  track: string;
}) {
  const lit = Math.max(1, Math.round(Math.min(1, Math.max(0, fraction)) * DOTS));
  const r = size / 2 - 2;
  return (
    <View pointerEvents="none" style={[styles.box, { width: size, height: size }]}>
      {Array.from({ length: DOTS }, (_, i) => {
        const a = (i / DOTS) * 2 * Math.PI - Math.PI / 2;
        return (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: i < lit ? color : track,
                left: size / 2 + r * Math.cos(a) - 1.5,
                top: size / 2 + r * Math.sin(a) - 1.5,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute' },
  dot: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5 },
});
