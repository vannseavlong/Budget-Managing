'use client';

import { useContext } from 'react';
import {
  PeriodContext,
  type PeriodContextValue,
} from '@/components/providers/period-provider';

/** The period shared by Tracker, Dashboard, Summary and Budget (see PeriodProvider). */
export function usePeriod(): PeriodContextValue {
  const context = useContext(PeriodContext);
  if (!context) {
    throw new Error('usePeriod must be used within a PeriodProvider');
  }
  return context;
}
