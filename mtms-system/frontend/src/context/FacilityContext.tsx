import React, { createContext, useCallback } from 'react';
import type { AuthSession, FacilitySettings, SopConfig } from '../types';
import {
  updateFacilitySettings,
  updateSopConfig,
} from '../services/settingsService';
import { useAppContext } from './AppContext';

interface FacilityContextValue {
  facility: FacilitySettings;
  sopConfig: SopConfig;
  saveFacility: (
    updates: Omit<FacilitySettings, 'updatedAt'>,
    session: AuthSession | null,
  ) => void;
  saveSopConfig: (
    updates: Omit<SopConfig, 'updatedAt'>,
    session: AuthSession | null,
  ) => void;
}

export const FacilityContext = createContext<FacilityContextValue | null>(null);

export const FacilityProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { db, updateDb } = useAppContext();

  const saveFacility = useCallback(
    (
      updates: Omit<FacilitySettings, 'updatedAt'>,
      session: AuthSession | null,
    ) => {
      updateDb((prev) => updateFacilitySettings(prev, session, updates));
    },
    [updateDb],
  );

  const saveSopConfig = useCallback(
    (updates: Omit<SopConfig, 'updatedAt'>, session: AuthSession | null) => {
      updateDb((prev) => updateSopConfig(prev, session, updates));
    },
    [updateDb],
  );

  return (
    <FacilityContext.Provider
      value={{
        facility: db.facilitySettings,
        sopConfig: db.sopConfig,
        saveFacility,
        saveSopConfig,
      }}
    >
      {children}
    </FacilityContext.Provider>
  );
};
