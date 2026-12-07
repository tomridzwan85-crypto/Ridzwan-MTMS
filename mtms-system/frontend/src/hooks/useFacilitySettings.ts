import { useContext } from 'react';
import { FacilityContext } from '../context/FacilityContext';

export function useFacilitySettings() {
  const ctx = useContext(FacilityContext);
  if (!ctx) {
    throw new Error('useFacilitySettings mesti digunakan dalam FacilityProvider.');
  }
  return ctx;
}
