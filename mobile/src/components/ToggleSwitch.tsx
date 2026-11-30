import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';

interface ToggleSwitchProps {
  value: boolean;
  onValueChange: () => void;
  disabled?: boolean;
  activeColor?: string;
}

export function ToggleSwitch({
  value,
  onValueChange,
  disabled = false,
  activeColor = Colors.success,
}: ToggleSwitchProps) {
  return (
    <Pressable
      onPress={onValueChange}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={[
        styles.track,
        { backgroundColor: value ? activeColor : Colors.toggleOff },
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 42,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    position: 'relative',
  },
  disabled: {
    opacity: 0.6,
  },
  knob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    position: 'absolute',
    top: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  knobOn: {
    left: 21,
  },
  knobOff: {
    left: 3,
  },
});
